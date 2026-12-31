import {createHash,createHmac,timingSafeEqual} from 'node:crypto'

export const hash=value=>createHash('sha256').update(value).digest('hex')
export const digest=(key,text)=>createHmac('sha256',key).update(text).digest('hex')
export const uuidV4=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export function fail(status,message='Request failed'){
  throw Object.assign(new Error(message),{status,public:true})
}
export function requireProof(value,expected){
  if(!expected||typeof value!=='string'||!/^[0-9a-f]{64}$/.test(value)||
     !timingSafeEqual(Buffer.from(value),Buffer.from(expected)))fail(403,'Refresh the page and try again.')
}
export function clientIP(req){
  return String(req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||req.socket?.remoteAddress||'unknown').split(',')[0].trim()
}

// Bounded per-instance burst protection complements shared login counters.
const windows=new Map()
export function throttle(id,max){
  const now=Date.now(), key=hash(id)
  if(windows.size>4096)for(const [k,v] of windows)if(v.until<=now)windows.delete(k)
  const w=windows.get(key)
  if(!w||now>=w.until){
    if(windows.size>=10000)fail(429,'Too many requests. Try again in five minutes.')
    windows.set(key,{n:1,until:now+300000})
  }else if(++w.n>max)fail(429,'Too many requests. Try again in five minutes.')
}

export async function limitLogin(call,secret,scope,ip,identity){
  for(const label of ['ip:'+ip,...(identity?['account:'+identity]:[])]){
    const result=await call('check',{p_ip:digest(secret,scope+':'+label),p_phone:'-'})
    if(!result||result.limited)fail(429,'Too many attempts. Please retry in 15 minutes.')
  }
}

// Accept only fixed event names and internal UUIDs. Never log request payloads or headers.
const events=new Set(('desk-code desk-confirm save-ticket save-asset require-mfa workspace domain progress status login logout session verify password directory create open-desk desk technician ticket update counter item sale '+
  'providers google link signup owner exchange factor overview register checkout desk-checkout approve reject open submit cancel plan read write').split(' '))
export function audit(service,id,action,status,actor,record){
  const entry={service,id,action:events.has(action)?action:'unknown',status}
  if(typeof actor==='string'&&uuidV4.test(actor))entry.actor=actor
  if(typeof record==='string'&&uuidV4.test(record))entry.record=record
  console.log(JSON.stringify(entry))
}
