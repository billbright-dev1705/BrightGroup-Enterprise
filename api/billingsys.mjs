import {createHash,createHmac,randomBytes} from 'node:crypto'
import {initial,sampleStore,apply,InputError} from '../lib/retail.mjs'

const base='https://iauwbyvjbjgqeguglhkl.supabase.co/rest/v1/rpc/billingsys_'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
function fail(status,message){throw Object.assign(new Error(message),{status,public:true})}
const unauthorized=()=>fail(403,'You are not authorized.')
const deny=()=>fail(401,'Log in again to continue.')
const conflict=()=>fail(409,'The shop changed. Reload and review the latest records before continuing.')
export function config(env){
  // The general Vercel integration can belong to another project. Never mix pairs.
  const dedicated=env.BILLINGSYS_SUPABASE_SECRET?.trim()
  const db=(dedicated||env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY||'').trim()
  const matchesDb=dedicated?dedicated.startsWith('sb_secret_'):!env.SUPABASE_PROJECT_REF||env.SUPABASE_PROJECT_REF.trim()===new URL(base).hostname.split('.')[0]
  const origin=env.BILLINGSYS_ORIGIN||'https://brightgroup-tau.vercel.app'
  const authKey=dedicated?(env.BILLINGSYS_SUPABASE_PUBLISHABLE||db):(env.SUPABASE_PUBLISHABLE_KEY||env.SUPABASE_ANON_KEY||db)
  const ready=Boolean(matchesDb&&db&&env.BILLINGSYS_EMAIL_DISABLED!=='true')
  return {db,authKey,matchesDb,origin,ready}
}
function shell(res){
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Robots-Tag','noindex, nofollow')
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; frame-src 'none'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'")
  res.setHeader('Content-Type','text/html; charset=utf-8')
  res.end(`<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BillingSys · Bright Group</title><link rel="icon" href="/assets/brand-icon.webp"><link rel="stylesheet" href="/merchant.css"></head>
<body><div id="merchant">Opening BillingSys…</div><script src="/merchant.js" defer></script></body></html>`)
}
const digest=(key,text)=>createHmac('sha256',key).update(text).digest('hex')
async function rpc(c,action,data){
  const headers={'Content-Type':'application/json',apikey:c.db}
  if(!c.db.startsWith('sb_secret_'))headers.Authorization='Bearer '+c.db
  const r=await fetch(base+action,{method:'POST',headers,body:JSON.stringify(data),signal:AbortSignal.timeout(8500)})
  if(r.status===401||r.status===403)fail(503,'Database connection needs administrator attention.')
  if(!r.ok)fail(503,'Storage unavailable. Retry the same request before starting another sale.')
  return r.json()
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
  const next=apply(state,command,request,new Date().toISOString(),original)
  const saved=await call('commit',{...owner,p_request:request,p_version:version,p_command:command.action,
    p_state:next.state,p_receipt:next.receipt})
  if(saved.stale)conflict()
  return saved
}

export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store')
  const c=config(process.env)
  if(req.method==='GET')return shell(res)
  try{
    if(req.method!=='POST'||req.headers.origin!==c.origin||req.headers['content-type']?.split(';')[0]!=='application/json')fail(403,'Invalid origin or method.')
    if(!req.body||typeof req.body!=='object'||Buffer.byteLength(JSON.stringify(req.body))>32000)fail(400,'Invalid submission.')
    if(!c.matchesDb)fail(503,'Database integration does not match the configured workspace.')
    if(!c.ready||req.body.channel!=='email')fail(503,'Please reload the merchant sign-in page.')
    const result=await managed(c,req,res,(method,data)=>rpc(c,method,data))
    return res.status(200).json(result)
  }catch(e){
    const known=e instanceof InputError||e.public===true
    res.status(known?e.status||400:503).json({error:known?e.message:'Could not verify this action. Please retry.'})
  }
}

const hash=value=>createHash('sha256').update(value).digest('hex')
const cookieName='__Host-bgmanaged'
const authUrl=new URL('/auth/v1/',base)
async function authRequest(c,path,body,token,admin=false){
 const key=admin?c.db:c.authKey
 const headers={'Content-Type':'application/json',apikey:key}
 if(token)headers.Authorization='Bearer '+token
 else if(admin&&!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key
 const response=await fetch(new URL(path,authUrl),{headers,method:body?'POST':'GET',
   body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)})
 if(response.status===429)fail(429,'Please wait before trying again.')
 if(!response.ok){
   if(admin)fail(400,'Account could not be created. Check the email and password or an existing account.')
   if(path.startsWith('otp'))fail(503,'The sign-in email could not be sent. Check your email provider settings.')
   if(path.startsWith('signup')){
     const {error_code}=await response.json().catch(()=>({}))
     if(error_code==='user_already_exists'||error_code==='email_exists')return {}
     if(error_code==='weak_password')fail(400,'Use a stronger password with letters, numbers and symbols.')
     if(error_code==='email_address_invalid')fail(400,'Email delivery is unavailable for that address. Contact support.')
     fail(503,'Could not send the verification email. Please contact support or try again later.')
   }
   if(path.startsWith('token?grant_type=pkce'))fail(400,'The sign-in link has expired. Try signing in again.')
   if(token)deny()
   if(path.startsWith('token?grant_type=password')){
     const {error_code}=await response.json().catch(()=>({}))
     if(error_code==='email_not_confirmed')fail(403,'Verify your email address before logging in.')
   }
   fail(400,'Check your email address and password.')
 }
 return response.json()
}
export async function managed(c,req,res,call,auth=authRequest){
 const {action,email,password,accessToken}=req.body
 const address=typeof email==='string'?email.trim().toLowerCase():''
 const validEmail=address.length<=254&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)
 const setCookie=(value,age)=>res.setHeader('Set-Cookie',cookieName+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age)
 const stored=(req.headers.cookie||'').split(/;\s*/).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)
 const lookup=(op,token,extra={})=>call('access',{op,key_hash:hash('access:'+token),...extra})
 const eligible=async (candidate=address)=> (await lookup('allowed','',{address:candidate}))?.allowed===true
 const callback=c.origin+'/billingsys/email'
 const verifierName='__Host-bgverify'
 function challenge(){
   const verifier=randomBytes(48).toString('base64url')
   res.setHeader('Set-Cookie',verifierName+'='+verifier+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=3600')
   return {code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'s256'}
 }
 if(action==='providers'||action==='google'){
   const settings=await auth(c,'settings')
   const google=settings.external?.google===true
   if(action==='providers')return {google}
   if(!google)fail(503,'Google sign-in is unavailable. Please use email.')
   const url=new URL('authorize',authUrl)
   url.search=new URLSearchParams({provider:'google',redirect_to:callback,...challenge()}).toString()
   return {url:url.href}
 }
 if(action==='login'||action==='link'||action==='signup'){
   if(action==='link'&&(!validEmail||!await eligible()))unauthorized()
   if(!validEmail)fail(400,'Enter a valid email address.')
   const ip=req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown'
   const throttle=await call('check',{p_ip:digest(c.db,action+':'+ip),p_phone:'-'})
   if(throttle.limited)fail(429,'Too many attempts. Please retry in 15 minutes.')
   if(action==='signup'){
     if(typeof password!=='string'||password.length<12||password.length>128)
       fail(400,'Choose a password with 12 to 128 characters.')
     if(await eligible())return {sent:true}
     const settings=await auth(c,'settings')
     if(settings.disable_signup||!settings.external?.email||settings.mailer_autoconfirm!==false)
       fail(503,'Verified email signup is unavailable. Please contact support.')
     await auth(c,'signup?redirect_to='+encodeURIComponent(callback),{email:address,password,...challenge()})
     return {sent:true}
   }
   if(action==='link'){
     await auth(c,'otp?redirect_to='+encodeURIComponent(c.origin+'/billingsys/owner'),{email:address,create_user:true})
     return {sent:true}
   }
 }
 if(action==='login'||action==='owner'||action==='exchange'){
   const owner=action==='owner'
   let token
   if(action==='exchange'){
     const code=req.body.code
     const verifier=(req.headers.cookie||'').split(/;\s*/).find(s=>s.startsWith(verifierName+'='))?.slice(verifierName.length+1)
     if(typeof code!=='string'||!/^[a-zA-Z0-9_-]{10,256}$/.test(code)||!verifier||!/^[a-zA-Z0-9_-]{64}$/.test(verifier))
       fail(400,'Use the same browser where you started, or log in with your verified email and password.')
     token=(await auth(c,'token?grant_type=pkce',{auth_code:code,code_verifier:verifier})).access_token
   }else if(owner)token=accessToken
   else{
     if(typeof password!=='string'||!password||password.length>256)fail(400,'Enter your password.')
     token=(await auth(c,'token?grant_type=password',{email:address,password})).access_token
   }
   if(typeof token!=='string'||token.length>3800)deny()
   const user=await auth(c,'user',null,token)
   if(!user.email_confirmed_at||!user.email||!uuid.test(user.id))deny()
   // Only inspect claims after Supabase authenticated this exact token.
   const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString())
   if(claims.sub!==user.id||!Number.isFinite(claims.exp)||claims.exp<=Date.now()/1000||!claims.session_id)deny()
   if(owner&&!await eligible(user.email.toLowerCase()))unauthorized()
   if(owner&&(!claims.amr?.some(m=>['otp','magiclink'].includes(m.method))||claims.email?.toLowerCase()!==user.email.toLowerCase()))deny()
   const identity={account_id:user.id,address:user.email.toLowerCase()}
   let member=await lookup(owner?'owner':'login',token,identity)
   if(!owner&&!member)member=await call('enroll',{...identity,key_hash:hash('access:'+token)})
   if(member&&(member.uid!==user.id||(owner?member.kind!=='operator':!['merchant','test'].includes(member.kind))))deny()
   if(owner&&!member)unauthorized()
   if(!member)fail(403,'This account does not have access to this workspace.')
   setCookie(token,Math.min(3600,Math.max(0,claims.exp-Math.floor(Date.now()/1000))))
   if(action==='exchange')res.setHeader('Set-Cookie',[res.getHeader('Set-Cookie'),verifierName+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0'])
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
 if(member.kind==='operator'&&(!user.email_confirmed_at||!user.email||!await eligible(user.email.toLowerCase())))unauthorized()
 if(action==='session')return {kind:member.kind,...(member.kind==='operator'?{}:{email:user.email,name:typeof user.user_metadata?.full_name==='string'?user.user_metadata.full_name.slice(0,80):''})}
 if(member.kind==='operator'){
   if(action==='overview'||action==='subscription'){
     const params={key_hash:hash('access:'+stored)}
     if(action==='subscription'){
       const {actor,month,status,amount,revision}=req.body
       if(typeof actor!=='string'||(!uuid.test(actor)&&!/^user_[a-zA-Z0-9]{1,160}$/.test(actor))||
          typeof month!=='string'||!/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(month)||
          !['Paid','Unpaid','Unrecorded'].includes(status)||!Number.isSafeInteger(amount)||
          amount<0||amount>1000000000||(status==='Unrecorded')!==(amount===0)||
          !Number.isSafeInteger(revision)||revision<0||revision>2147483646)
         fail(400,'Check the company, billing month, status and amount.')
       Object.assign(params,{p_actor:actor,p_period:month+'-01',p_status:status,p_amount:amount,p_revision:revision})
     }
     const data=await call('desk',params)
     if(!data)unauthorized()
     if(data.stale)fail(409,'This record changed. Close the form and refresh before editing.')
     return data
   }
   if(action!=='register')fail(403,'Only account administration is available here.')
   if(!validEmail||await eligible()||typeof password!=='string'||password.length<12||password.length>128)
     fail(400,'Use a merchant email and a password with at least 12 characters.')
   const created=await auth(c,'admin/users',{email:address,password,email_confirm:true},null,true)
   if(!uuid.test(created.id)||created.email?.toLowerCase()!==address)fail(503,'Check the account in Supabase before retrying.')
   const registered=await lookup('register',stored,{account_id:created.id,address})
   if(!registered)fail(503,'The account needs review before use.')
   return {created:true}
 }
 if(!['merchant','test'].includes(member.kind)||!['read','write'].includes(action))fail(403,'Permission denied.')
 const owner={p_owner:'user_BGEMAIL'+member.uid.replaceAll('-',''),p_phone:hash('managed:'+member.uid)}
 return run(req.body,owner,call,member.kind==='test')
}
