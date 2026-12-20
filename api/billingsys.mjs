import {createHash,createHmac} from 'node:crypto'
import {initial,sampleStore,apply,InputError} from '../lib/retail.mjs'

const base='https://iauwbyvjbjgqeguglhkl.supabase.co/rest/v1/rpc/billingsys_'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const indian=/^\+91[6-9]\d{9}$/
function fail(status,message){throw Object.assign(new Error(message),{status,public:true})}
const deny=()=>fail(401,'Log in again to continue.')
const conflict=()=>fail(409,'The shop changed. Reload and review the latest records before continuing.')
export function config(env){
  const {CLERK_PUBLISHABLE_KEY:pk='',CLERK_SECRET_KEY:secret,BILLINGSYS_HASH_KEY:salt}=env
  // The general Vercel integration can belong to another project. Never mix pairs.
  const dedicated=env.BILLINGSYS_SUPABASE_SECRET?.trim()
  const db=(dedicated||env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY||'').trim()
  const matchesDb=dedicated?dedicated.startsWith('sb_secret_'):!env.SUPABASE_PROJECT_REF||env.SUPABASE_PROJECT_REF.trim()===new URL(base).hostname.split('.')[0]
  const host=Buffer.from(pk.split('_')[2]||'','base64').toString().replace(/\$$/,'')
  const origin=env.BILLINGSYS_ORIGIN||'https://brightgroup-tau.vercel.app'
  const valid=/^pk_(test|live)_[a-zA-Z0-9_-]+$/.test(pk)&&/^[a-z0-9.-]+\.[a-z]+$/.test(host)
  const ready=Boolean(valid&&secret&&db&&salt?.length>=32&&env.BILLINGSYS_ENABLED==='true'&&
    (env.VERCEL_ENV!=='production'||(pk.startsWith('pk_live_')&&secret.startsWith('sk_live_'))))
  const authKey=dedicated?(env.BILLINGSYS_SUPABASE_PUBLISHABLE||db):(env.SUPABASE_PUBLISHABLE_KEY||env.SUPABASE_ANON_KEY||db)
  return {pk,secret,db,authKey,matchesDb,salt,origin,issuer:'https://'+host,ready}
}
function shell(res,c){
  const sources=c.ready?c.issuer+' https://challenges.cloudflare.com https://*.protect.clerk.com':''
  res.setHeader('Content-Security-Policy',`default-src 'self'; script-src 'self' ${sources}; connect-src 'self' ${c.ready?c.issuer+' https://*.protect.clerk.com:*':''}; style-src 'self' 'unsafe-inline'; frame-src ${c.ready?'https://challenges.cloudflare.com https://*.protect.clerk.com':"'none'"}; worker-src 'self' blob:; img-src 'self' data: https://img.clerk.com; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'`)
  res.setHeader('Content-Type','text/html; charset=utf-8')
  res.end(`<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BillingSys · Bright Group</title><link rel="icon" href="/assets/brand-icon.webp"><link rel="stylesheet" href="/merchant.css"></head>
<body><div id="merchant" data-key="${c.ready?c.pk:''}" data-host="${c.ready?c.issuer:''}">Opening BillingSys…</div><script src="/merchant.js" defer></script></body></html>`)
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
async function identity(c,req,sdk,client){
  const bearer=req.headers.authorization
  if(!bearer?.startsWith('Bearer '))deny()
  const claims=await sdk.verifyToken(bearer.slice(7),{secretKey:c.secret,authorizedParties:[c.origin]}).catch(deny)
  if(!claims.sid||!claims.sub||claims.iss!==c.issuer||claims.azp!==c.origin||claims.sts==='pending')deny()
  const [session,user]=await Promise.all([client.sessions.getSession(claims.sid),client.users.getUser(claims.sub)])
  if(session.status!=='active'||session.userId!==claims.sub||user.banned||user.locked)deny()
  const phone=user.phoneNumbers.find(p=>p.id===user.primaryPhoneNumberId&&p.verification?.status==='verified')?.phoneNumber
  if(!phone||!indian.test(phone)||!user.firstName||!user.lastName||!user.passwordEnabled)
    fail(403,'Complete your verified mobile number, name and password in Clerk before opening a shop.')
  await rpc(c,'access',{op:'clerk',key_hash:hash('clerk:'+claims.sid),actor_id:user.id})
  return {p_owner:user.id,p_phone:digest(c.salt,'phone:'+phone)}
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
  if(req.method==='GET')return shell(res,c)
  try{
    if(req.method!=='POST'||req.headers.origin!==c.origin||req.headers['content-type']?.split(';')[0]!=='application/json')fail(403,'Invalid origin or method.')
    if(!req.body||typeof req.body!=='object'||Buffer.byteLength(JSON.stringify(req.body))>32000)fail(400,'Invalid submission.')
    if(!c.matchesDb)fail(503,'Database integration does not match the configured workspace.')
    if(req.body.channel==='email'){
      if(!c.db||process.env.BILLINGSYS_EMAIL_DISABLED==='true')fail(503,'Email access is unavailable.')
      const result=await managed(c,req,res,(method,data)=>rpc(c,method,data))
      return res.status(200).json(result)
    }
    if(!c.ready)fail(503,'Merchant login is not enabled yet.')
    const sdk=await import('@clerk/backend')
    const client=sdk.createClerkClient({secretKey:c.secret,publishableKey:c.pk})
    const call=(method,data)=>rpc(c,method,data)
    if(req.body.action==='check'){
      const phone=req.body.phone
      if(typeof phone!=='string'||!indian.test(phone))fail(400,'Enter an Indian mobile number.')
      const ip=req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown'
      const check=await call('check',{p_ip:digest(c.salt,'ip:'+ip),p_phone:digest(c.salt,'phone:'+phone)})
      if(check.limited)fail(429,'Too many attempts. Please retry in 15 minutes.')
      const matches=await client.users.getUserList({phoneNumber:[phone],limit:1})
      return res.status(200).json({exists:check.exists||matches.data.length>0})
    }
    const owner=await identity(c,req,sdk,client)
    return res.status(200).json(await run(req.body,owner,call))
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
   if(token)deny()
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
 const eligible=async()=> (await lookup('allowed','',{address})).allowed
 if(action==='login'||action==='link'){
   if(!validEmail)fail(400,'Enter a valid email address.')
   const ip=req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown'
   const throttle=await call('check',{p_ip:digest(c.db,action+':'+ip),p_phone:'-'})
   if(throttle.limited)fail(429,'Too many attempts. Please retry in 15 minutes.')
   if(action==='link'){
     if(await eligible())await auth(c,'otp?redirect_to='+encodeURIComponent(c.origin+'/billingsys/owner'),{email:address,create_user:true})
     return {sent:true}
   }
 }
 if(action==='login'||action==='owner'){
   const owner=action==='owner'
   if(!owner&&(typeof password!=='string'||!password||password.length>256))fail(400,'Enter your password.')
   const token=owner?accessToken:(await auth(c,'token?grant_type=password',{email:address,password})).access_token
   if(typeof token!=='string'||token.length>3800)deny()
   const user=await auth(c,'user',null,token)
   if(!user.email_confirmed_at||!user.email||!uuid.test(user.id))deny()
   // Only inspect claims after Supabase authenticated this exact token.
   const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString())
   if(claims.sub!==user.id||!claims.exp||!claims.session_id)deny()
   if(owner&&(!claims.amr?.some(m=>['otp','magiclink'].includes(m.method))||claims.email?.toLowerCase()!==user.email.toLowerCase()))deny()
   const member=await lookup(action,token,{account_id:user.id,address:user.email.toLowerCase()})
   if(!member)fail(403,'This account does not have access to this workspace.')
   setCookie(token,Math.min(3600,Math.max(0,claims.exp-Math.floor(Date.now()/1000))))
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
 if(action==='session')return {kind:member.kind}
 if(member.kind==='operator'){
   if(action==='overview')return lookup('overview',stored)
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
