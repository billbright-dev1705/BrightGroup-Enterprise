import {createHmac} from 'node:crypto'
import {initial,apply,InputError} from '../lib/retail.mjs'

const base='https://iauwbyvjbjgqeguglhkl.supabase.co/rest/v1/rpc/billingsys_'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const indian=/^\+91[6-9]\d{9}$/
function fail(status,message){throw Object.assign(new Error(message),{status,public:true})}
const deny=()=>fail(401,'Log in again to continue.')
const conflict=()=>fail(409,'The shop changed. Reload and review the latest records before continuing.')
export function config(env){
  const {CLERK_PUBLISHABLE_KEY:pk='',CLERK_SECRET_KEY:secret,SUPABASE_SERVICE_ROLE_KEY:db,BILLINGSYS_HASH_KEY:salt}=env
  const host=Buffer.from(pk.split('_')[2]||'','base64').toString().replace(/\$$/,'')
  const origin=env.BILLINGSYS_ORIGIN||'https://brightgroup-tau.vercel.app'
  const valid=/^pk_(test|live)_[a-zA-Z0-9_-]+$/.test(pk)&&/^[a-z0-9.-]+\.[a-z]+$/.test(host)
  const ready=Boolean(valid&&secret&&db&&salt?.length>=32&&env.BILLINGSYS_ENABLED==='true'&&
    (env.VERCEL_ENV!=='production'||(pk.startsWith('pk_live_')&&secret.startsWith('sk_live_'))))
  return {pk,secret,db,salt,origin,issuer:'https://'+host,ready}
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
  return {p_owner:user.id,p_phone:digest(c.salt,'phone:'+phone)}
}

export async function run(body,owner,call){
  const {action,version,request,command,before}=body
  if(before!=null&&(!Number.isSafeInteger(before)||before<1))fail(400,'Invalid page.')
  const row=await call('read',{...owner,p_before:action==='read'?before??null:null})
  if(row.conflict)fail(409,'Phone already linked to another account. Contact support.')
  const state=row.state?.settings?row.state:initial()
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
    if(!c.ready)fail(503,'Merchant login is not enabled yet.')
    if(!req.body||typeof req.body!=='object'||Buffer.byteLength(JSON.stringify(req.body))>32000)fail(400,'Invalid submission.')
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
