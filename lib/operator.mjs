import {randomUUID} from 'node:crypto'
import {fail,digest,requireProof,uuidV4} from './security.mjs'

const name='__Host-bgstep'
const cookie=(value,age)=>name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age
export const clearStep=cookie('',0)
const expired=()=>fail(401,'Request a new sign-in link and try again.')
const totp=user=>user.factors?.find(f=>f.factor_type==='totp'&&f.status==='verified')
export function claimsFor(user,token){
  const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString())
  if(claims.sub!==user.id||!Number.isFinite(claims.exp)||claims.exp<=Date.now()/1000||!claims.session_id)expired()
  return claims
}
export function requireOperator(user,token,second=true){
  const claims=claimsFor(user,token)
  if(!claims.amr?.some(m=>['otp','magiclink'].includes(m.method))||
     claims.email?.toLowerCase()!==user.email.toLowerCase())expired()
  if(second&&(claims.aal!=='aal2'||!totp(user)))expired()
  return claims
}

// A pending step is short-lived and has no BillingSys visit or data permissions.
export async function beginStep(c,user,token,auth){
  requireOperator(user,token,false)
  let factor=totp(user),setup
  if(!factor){
    factor=await auth(c,'factors',{factor_type:'totp',issuer:'Bright Billing',friendly_name:'Bright Billing '+randomUUID().slice(0,8)},token)
    setup=factor?.totp?.secret
    if(!setup)fail(503,'Authenticator setup is unavailable.')
  }
  if(!uuidV4.test(factor.id))expired()
  const value=[Date.now()+300000,factor.id,token].join('~')
  if(value.length>3900)expired()
  return {cookie:cookie(value,300),data:{mfa:true,setup,proof:digest(c.db,'step:'+value)}}
}

export function readStep(c,req){
  const value=(req.headers.cookie||'').split(/;\s*/).find(s=>s.startsWith(name+'='))?.slice(name.length+1)
  if(!value)expired()
  requireProof(req.headers['x-billing-csrf'],digest(c.db,'step:'+value))
  const [until,id,token]=value.split('~')
  if(!(Number(until)>Date.now())||!uuidV4.test(id)||!token)expired()
  return {id,token}
}

export async function finishStep(c,user,step,code,auth){
  const initial=requireOperator(user,step.token,false)
  if(typeof code!=='string'||!/^\d{6}$/.test(code))fail(400,'Enter your six-digit code.')
  if(totp(user)&&totp(user).id!==step.id)expired()
  const path='factors/'+step.id
  const challenge=await auth(c,path+'/challenge',{},step.token)
  if(!challenge?.id)expired()
  const {access_token:token}=await auth(c,path+'/verify',{challenge_id:challenge.id,code},step.token)
  if(typeof token!=='string'||!token||token.length>3800)expired()
  const updated=await auth(c,'user',null,token)
  if(updated.id!==user.id||!updated.email_confirmed_at||updated.email!==user.email||totp(updated)?.id!==step.id)expired()
  const claims=requireOperator(updated,token)
  if(claims.session_id!==initial.session_id)expired()
  return {token,claims}
}
