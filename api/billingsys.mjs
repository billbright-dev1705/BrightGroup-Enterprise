import {randomUUID,createHash,randomBytes} from 'node:crypto'
import {planRequest,protect,combine} from '../lib/plans.mjs'
import {initial,sampleStore,apply,InputError} from '../lib/retail.mjs'

import {download,notify} from '../lib/delivery.mjs'
import {config,rpc} from '../lib/database.mjs'
import {service,portal} from '../lib/support.mjs'
import {validateBilling,verifySignup} from '../lib/validation.mjs'
import {digest,requireProof,audit,clientIP,fail,hash,limitLogin,throttle,uuidV4 as uuid} from '../lib/security.mjs'
import {beginStep,readStep,finishStep,clearStep,claimsFor,requireOperator} from '../lib/operator.mjs'
export {config}

const unauthorized=()=>fail(403,'You are not authorized.')
const deny=()=>fail(401,'Log in again to continue.')
const conflict=()=>fail(409,'The shop changed. Reload and review the latest records before continuing.')
function shell(res,login,desk){
  const title=desk?'Bright Desk':'Bright Billing'
  const challenge=login?' https://challenges.cloudflare.com':''

  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Robots-Tag','noindex, nofollow')
  res.setHeader('Content-Security-Policy',`default-src 'self'; script-src 'self'${challenge}; connect-src 'self'${challenge}; style-src 'self' 'unsafe-inline'; style-src-elem 'self'; worker-src 'none'; frame-src ${challenge||"'none'"}; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'; upgrade-insecure-requests`)
  res.setHeader('Content-Type','text/html; charset=utf-8')
  res.end(`<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Elloling</title><link rel="icon" type="image/svg+xml" sizes="any" href="/assets/elloling-el.svg"><link rel="stylesheet" href="/merchant.css"><link rel="stylesheet" href="/desk.css"></head>
<body><div id="merchant">Opening ${title}…</div><script src="/merchant.js" type="module"></script></body></html>`)
}
export async function run(body,owner,call,testing=false){
  const {action,version,request,command,before}=body
  if(before!=null&&(!Number.isSafeInteger(before)||before<1))fail(400,'Invalid page.')
  const row=await call('read',{...owner,p_before:action==='read'?before??null:null})
  if(row.conflict)fail(409,'Phone already linked to another account. Contact support.')
  const state=row.state?.settings?row.state:testing?sampleStore():initial()
  if(action==='read')return {...row,state:before?null:state}
  if(action!=='write'||typeof request!=='string'||!uuid.test(request)||!Number.isSafeInteger(version)||typeof command?.action!=='string')fail(400,'Invalid request.')
  const event=id=>call('event',{p_owner:owner.p_owner,p_request:id})
  if(version!==row.version){
    const previous=await event(request)
    if(previous)return {duplicate:true,receipt:previous.receipt}
    conflict()
  }
  let original=null
  if(command.action==='return'){
    if(!uuid.test(command.data?.id))fail(400,'Invalid order.')
    original=(await event(command.data.id))?.receipt
  }
  const next=apply(state,command,request,new Date().toISOString(),original,randomUUID())
  const saved=await call('commit',{...owner,p_request:request,p_version:version,p_command:command.action,
    p_state:next.state,p_receipt:next.receipt})
  if(saved.stale)conflict()
  return saved
}

export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store')
  const c=config(process.env)
  if(req.method==='GET')return shell(res,req.query?.screen==='auth'||/^\/billingsys(?:\/(?:create|email))?(?:\?|$)/.test(req.url||''),req.query?.app==='desk')
  const id=randomUUID(),event={}
  res.setHeader('X-Request-ID',id)
  res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'")
  const log=status=>audit('billing',id,event.staffAction||req.body?.action,status,event.actor,event.target)
  try{
    if(req.method!=='POST'||req.headers.origin!==c.origin||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')||req.headers['content-type']?.split(';')[0]!=='application/json')fail(403,'Invalid origin or method.')
    throttle('billing:'+clientIP(req),900)
    if(!req.body||Array.isArray(req.body)||typeof req.body.action!=='string'||typeof req.body!=='object'||Buffer.byteLength(JSON.stringify(req.body))>(req.body?.command?.action==='settings'||req.body?.data?.op==='branding'?65000:32000))fail(400,'Invalid submission.')
    validateBilling(req.body)
    if(!c.matchesDb)fail(503,'Database integration does not match the configured workspace.')
    if(!c.ready||req.body.channel!=='email')fail(503,'Please reload the merchant sign-in page.')
    const csrf=protect(req,c.db)
    if(['providers','google','exchange','owner','factor','link','signup','login'].includes(req.body.action))
      throttle('auth:'+clientIP(req),80)
    const result=await managed(c,req,res,(method,data)=>rpc(c,method,data),authRequest,event)
    if(req.body.action==='session')result.csrf=csrf
    if(event.merchant){
      const {action,product,data,command,request}=req.body
      if(['login','exchange','session'].includes(action)||(action==='desk'&&data?.op==='profile'))
        notify(c,event.actor,product||'billing')
      if(action==='write'&&command.action==='sale'&&result.receipt&&!result.duplicate)
        notify(c,event.actor,'billing',request)
    }
    if(!['providers','session','read','write','plan'].includes(req.body.action))log(200)
    return res.status(200).json(result)
  }catch(e){
    const known=e instanceof InputError||e.public===true
    log(known?e.status||400:503)
    res.status(known?e.status||400:503).json({error:known?e.message:'Could not verify this action. Please retry.'})
  }
}

const cookieName='__Host-bgmanaged'
const authUrl=c=>new URL('/auth/v1/',c.project)
async function authRequest(c,path,body,token,method){
 const key=c.authKey
 const headers={'Content-Type':'application/json',apikey:key}
 if(token)headers.Authorization='Bearer '+token

 const response=await fetch(new URL(path,authUrl(c)),{headers,redirect:'error',method:method||(body?'POST':'GET'),
   body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)})
 if(response.status===429)fail(429,'Please wait before trying again.')
 if(!response.ok){
   if(path.startsWith('otp'))fail(503,'The sign-in email could not be sent. Check your email provider settings.')
   if(path.startsWith('signup')){
     const {error_code}=await response.json().catch(()=>({}))
     if(error_code==='user_already_exists'||error_code==='email_exists')return {}
     if(error_code==='weak_password')fail(400,'Use a stronger password with letters, numbers and symbols.')
     if(error_code==='email_address_invalid')fail(400,'Email delivery is unavailable for that address. Contact support.')
     fail(503,'Could not send the verification email. Please contact support or try again later.')
   }
   if(path.startsWith('token?grant_type=pkce'))fail(400,'The sign-in link has expired. Try signing in again.')
   if(path.startsWith('factors')&&response.status===400)fail(400,'Authenticator verification failed. Check your code or request a new link.')
   if(token)deny()
   fail(400,'Check your credentials and verify your email before signing in.')
 }
 if(path.startsWith('logout'))return {}
 return response.json()
}
export async function managed(c,req,res,call,auth=authRequest,event={},verify=verifySignup){
 const {action,email,password}=req.body
 const address=typeof email==='string'?email.trim().toLowerCase():''
 const validPassword=typeof password==='string'&&password.length>=12&&Buffer.byteLength(password)<=72
 const validEmail=address.length<=254&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)
 const setCookie=(value,age)=>res.setHeader('Set-Cookie',cookieName+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age)
 const stored=(req.headers.cookie||'').split(/;\s*/).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)
 const lookup=(op,token,extra={})=>call('access',{op,key_hash:hash('access:'+token),...extra})
 const eligible=async (candidate=address)=> (await lookup('allowed','',{address:candidate}))?.allowed===true
 const desk=req.body.product==='desk'
 const callback=c.origin+(desk?'/desk/login':'/billingsys/email')
 const verifierName=['owner','link'].includes(action)?'__Host-bgownerverify':
   (['recover','reset'].includes(action)?'__Host-bgreset':'__Host-bgverify')+(desk?'-desk':'')
 const clearVerifier=verifierName+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0'
 const limit=(scope,account)=>limitLogin(call,c.db,scope,clientIP(req),account)
 const proof=(verifier,until)=>digest(c.db,'privacy-v1:'+c.origin+':'+verifierName+':'+(desk?'desk':'billing')+':'+verifier+':'+until)
 function challenge(){
   const verifier=randomBytes(48).toString('base64url')
   const ttl=action==='google'?600:3600
   const until=Date.now()+ttl*1000
   const stamp=action==='link'?'':'.'+until+'.'+proof(verifier,until)
   res.setHeader('Set-Cookie',verifierName+'='+verifier+stamp+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+ttl)
   return {code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'s256'}
 }
 if(action==='portal')return portal(c,req.body,call,limit)
 if(action==='recover'){
   if(!validEmail)fail(400,'Enter a valid email address.')
   await limit('billing:recover',address)
   await verify(c,req.body)
   const params=challenge()
   if(!await eligible()&&!address.endsWith('@employees.brightgroup.invalid')){
     try{await auth(c,'recover?redirect_to='+encodeURIComponent(c.origin+(desk?'/desk/reset':'/billingsys/reset')),{email:address,...params})}
     catch(e){if(e.status!==400)throw e}
   }
   return {sent:true}
 }
 if(action==='reset'){
   if(!validPassword)fail(400,'Use 12 characters or more and at most 72 bytes.')
   await limit('billing:reset')
   const raw=(req.headers.cookie||'').split(/;\s*/).find(v=>v.startsWith(verifierName+'='))?.slice(verifierName.length+1)||''
   const [verifier,until,signature]=raw.split('.')
   if(!/^\d{13}$/.test(until)||Number(until)<=Date.now())fail(400,'Request a fresh recovery link in this browser.')
   requireProof(signature,proof(verifier,until))
   const session=await auth(c,'token?grant_type=pkce',{auth_code:req.body.code,code_verifier:verifier})
   if(!session.access_token)deny()
   const user=await auth(c,'user',null,session.access_token)
   if(!user.email_confirmed_at||!user.email||await eligible(user.email.toLowerCase()))deny()
   await auth(c,'user',{password},session.access_token,'PUT')
   await auth(c,'logout?scope=global',{},session.access_token)
   res.setHeader('Set-Cookie',[clearVerifier,cookieName+'=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0'])
   return {ok:true}
 }
 if(action==='providers'||action==='google'){
   if(action==='google'){
     await limit('billing:google')
     await verify(c,req.body)
   }
   const settings=await auth(c,'settings')
   const google=settings.external?.google===true
   if(action==='providers')return {google,googleOrigin:google?authUrl(c).origin:null,siteKey:c.captchaSecret?c.siteKey:''}
   if(!google)fail(503,'Google sign-in is unavailable. Please use email.')
   const url=new URL('authorize',authUrl(c))
   url.search=new URLSearchParams({provider:'google',redirect_to:callback,...challenge()}).toString()
   return {url:url.href}
 }
 if(action==='login'||action==='link'||action==='signup'){
   if(action==='link'&&(!validEmail||!await eligible()))unauthorized()
   if(!validEmail)fail(400,'Enter a valid email address.')
   await limit('billing:'+action,address)
   if(action==='login')await verify(c,req.body)
   if(action==='signup'){
     if(!validPassword)
       fail(400,'Use at least 12 characters and at most 72 bytes.')
     await verify(c,req.body)
     if(await eligible()){challenge();return {sent:true}}
     const settings=await auth(c,'settings')
     if(settings.disable_signup||!settings.external?.email||settings.mailer_autoconfirm!==false)
       fail(503,'Verified email signup is unavailable. Please contact support.')
     await auth(c,'signup?redirect_to='+encodeURIComponent(callback),{email:address,password,...(req.body.name&&{data:{full_name:req.body.name.trim()}}),...challenge()})
     return {sent:true}
   }
   if(action==='link'){
     await auth(c,'otp?redirect_to='+encodeURIComponent(c.origin+'/billingsys/owner'),{email:address,create_user:false,...challenge()})
     return {sent:true}
   }
 }
 if(['login','owner','exchange','factor'].includes(action)){
   if(action==='exchange')await limit('billing:callback')
   const owner=action==='owner'||action==='factor'
   const step=action==='factor'?readStep(c,req):null
   let token
   if(step)token=step.token
   else if(action==='exchange'||action==='owner'){
     const code=req.body.code
     const raw=(req.headers.cookie||'').split(/;\s*/).find(s=>s.startsWith(verifierName+'='))?.slice(verifierName.length+1)
     const [verifier,until,signature]=(raw||'').split('.')
     if(!owner){
       if(!/^\d{13}$/.test(until)||Number(until)<=Date.now())fail(400,'Start sign-in again in this browser.')
       requireProof(signature,proof(verifier,until))
     }
     if(typeof code!=='string'||!/^[a-zA-Z0-9_-]{10,256}$/.test(code)||!verifier||!/^[a-zA-Z0-9_-]{64}$/.test(verifier))
       fail(400,'Use the same browser where you started, or log in with your verified email and password.')
     token=(await auth(c,'token?grant_type=pkce',{auth_code:code,code_verifier:verifier})).access_token
   }else{
     if(typeof password!=='string'||!password||password.length>256)fail(400,'Enter your password.')
     token=(await auth(c,'token?grant_type=password',{email:address,password})).access_token
   }
   if(typeof token!=='string'||token.length>3800)deny()
   const user=await auth(c,'user',null,token)
   if(!user.email_confirmed_at||!user.email||!uuid.test(user.id))deny()
   event.actor=user.id
   let claims=claimsFor(user,token)
   if(owner){
     if(!await eligible(user.email.toLowerCase()))unauthorized()
     if(!step){
       const pending=await beginStep(c,user,token,auth)
       res.setHeader('Set-Cookie',[clearVerifier,pending.cookie])
       return pending.data
     }
     await limit('billing:factor',user.id)
     const verified=await finishStep(c,user,step,req.body.code,auth)
     token=verified.token
     claims=verified.claims
   }
   const identity={account_id:user.id,address:user.email.toLowerCase()}
   let member=await lookup(owner?'owner':'login',token,identity)
   if(!owner&&!member){
     // A verified password login may arrive from a different browser than signup.
     if(action==='login'){
       if(req.body.consent!==true)return {needsConsent:true}
     }
     member=await call('join',{...identity,key_hash:hash('access:'+token),notice_version:'privacy-v1'})
   }
   if(member&&(member.uid!==user.id||(owner?member.kind!=='operator':!['merchant','test'].includes(member.kind))))deny()
   if(owner&&!member)unauthorized()
   if(!member)fail(403,'This account does not have access to this workspace.')
   setCookie(token,Math.min(3600,Math.max(0,claims.exp-Math.floor(Date.now()/1000))))
   if(action==='exchange'||owner)res.setHeader('Set-Cookie',[res.getHeader('Set-Cookie'),owner?clearStep:clearVerifier])
   event.merchant=member.kind==='merchant'
   return {kind:member.kind}
 }
 if(action==='logout'){
   if(stored)await lookup('logout',stored)
   setCookie('',0)
   return {ok:true}
 }
 if(!stored)deny()
 const member=await lookup('session',stored)
 if(!member)deny()
 const user=await auth(c,'user',null,stored)
 if(user.id!==member.uid)deny()
 if(member.kind!=='operator'&&(!user.email_confirmed_at||!user.email))deny()
 event.actor=user.id
 event.merchant=member.kind==='merchant'
 throttle('member:'+user.id,600)
 if(['approve','reject'].includes(action))event.target=req.body.id
 if(member.kind==='operator'&&(!user.email_confirmed_at||!user.email||!await eligible(user.email.toLowerCase())))unauthorized()
 if(member.kind==='operator')requireOperator(user,stored)
 const plans=(op)=>planRequest(call,hash('access:'+stored),op,req.body)
 if(action==='session')return {kind:member.kind,...(member.kind==='merchant'?{plan:await plans('plan')} : {}),...(member.kind==='operator'?{}:{email:user.email,name:typeof user.user_metadata?.full_name==='string'?user.user_metadata.full_name.slice(0,80):''})}
 if(member.kind==='operator'){
   if(['approve','reject'].includes(action)){
     const payments=await plans(action)
     return combine(await call('desk',{key_hash:hash('access:'+stored)}),payments)
   }
   if(action==='overview'){
     const [desk,queue]=await Promise.all([call('desk',{key_hash:hash('access:'+stored)}),plans('review')])
     return combine(desk,queue)
   }
   fail(403,'Only account administration is available here.')
 }
 if(action==='desk'){
   const op=req.body.data?.op
   if(['add-staff','remove-staff','accept'].includes(op)){
     event.staffAction=op
     event.target=req.body.data.id||req.body.data.invitation
     throttle('staff-change:'+user.id,30)
   }
   const result=await service(call,hash('access:'+stored),req.body)
   if(result.membership)event.target=result.membership
   return result
 }
 if(member.kind==='merchant'&&['start','open','submit','cancel','plan'].includes(action))return plans(action)
 if(action==='invoice'&&!desk&&member.kind==='merchant'){
   if((await plans('access')).active!==true)fail(402,'Choose Plus to continue.')
   return download(call,user.id,req.body.id)
 }
 if(desk||!['merchant','test'].includes(member.kind)||!['read','write'].includes(action))fail(403,'Permission denied.')
 if(member.kind==='merchant'&&(await plans('access')).active!==true)fail(402,'Choose Plus to continue.')
 const owner={p_owner:'user_BGEMAIL'+member.uid.replaceAll('-',''),p_phone:hash('managed:'+member.uid)}
 return run(req.body,owner,call,member.kind==='test')
}
