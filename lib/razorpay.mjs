import {createHmac,timingSafeEqual} from 'node:crypto'
import {fail} from './security.mjs'

const prices={billing:39900,desk:49900}
const origin='https://brightgroup-tau.vercel.app'
export function enabled(env=process.env){
 return env.VERCEL_ENV==='production' && env.RAZORPAY_ENABLED==='true' &&
  /^rzp_live_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID||'') &&
  (env.RAZORPAY_KEY_SECRET?.trim().length||0)>=16 && (env.RAZORPAY_WEBHOOK_SECRET?.trim().length||0)>=24 &&
  env.RAZORPAY_WEBHOOK_SECRET!==env.RAZORPAY_KEY_SECRET
}
function hosted(url){
 if(!/^https:\/\/(?:rzp\.io|rzp\.in|rzp\.co)\/[a-zA-Z0-9_/-]+$/.test(url))fail(503,'Checkout unavailable.')
 return {url}
}
export async function checkout(call,product,actor,target,env=process.env,send=fetch){
 if(!enabled(env)||!Object.hasOwn(prices,product))fail(503,'Online payments are temporarily paused. Please contact Elloling.')
 const amount=prices[product]
 const row=await call('reserve',{product,actor,target})
 if(!row?.reference||row.amount!==amount)fail(409,'Checkout is being prepared. Please try again in a minute.')
 if(row.url)return hosted(row.url)
 const desk=product==='desk'
 const payload={amount,currency:'INR',accept_partial:false,reference_id:row.reference,
  description:(desk?'Bright Desk Subscription':'Bright Billing Plus')+' - one month',
  expire_by:row.expires,notify:{sms:false,email:false},reminder_enable:false,
  callback_url:origin+(desk?'/desk/login':'/admin/managed'),callback_method:'get'}
 let link
 try{
  const auth=Buffer.from(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET).toString('base64')
  const r=await send('https://api.razorpay.com/v1/payment_links',{method:'POST',headers:{Authorization:'Basic '+auth,'Content-Type':'application/json'},
    body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(8000)})
  if(r.ok)link=await r.json()
 }catch{}
 if(!link||link.reference_id!==row.reference||link.amount!==amount||link.currency!=='INR'||link.status!=='created'||
    !/^plink_[A-Za-z0-9]+$/.test(link.id)||link.accept_partial!==false)fail(503,'Unable to open checkout. Try again shortly.')
 const result=hosted(link.short_url)
 if(await call('attach',{reference:row.reference,link:link.id,hosted_url:result.url})!==true)fail(503,'Please retry checkout.')
 return result
}

// Only the authenticated event can change access. Never use the browser return URL as a receipt.
export async function capture(bytes,signature,secret,call){
 if(!secret||!/^([a-f0-9]{64})$/i.test(signature||''))return 401
 const expected=createHmac('sha256',secret).update(bytes).digest()
 if(!timingSafeEqual(expected,Buffer.from(signature,'hex')))return 401
 let event
 try{event=JSON.parse(bytes.toString('utf8'))}catch{return 400}
 if(event?.event!=='payment_link.paid')return 204
 const l=event.payload?.payment_link?.entity,p=event.payload?.payment?.entity
 if(!l?.reference_id||!/^plink_[a-zA-Z0-9]+$/.test(l.id)||!/^pay_[a-zA-Z0-9]+$/.test(p?.id)||
    !/^order_[A-Za-z0-9]+$/.test(l.order_id)||p.order_id!==l.order_id||l.status!=='paid'||
    p.status!=='captured'||p.captured!==true||p.amount_refunded>0||l.amount_paid!==l.amount||
    p.currency!=='INR'||l.currency!=='INR'||p.amount!==l.amount||!Object.values(prices).includes(p.amount))return 204
 if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(l.reference_id))return 204
 const result=await call('capture',{reference:l.reference_id,link:l.id,provider_order:l.order_id,payment:p.id,paise:p.amount})
 return result===true?200:204
}
