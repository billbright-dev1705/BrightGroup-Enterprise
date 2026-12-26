import {waitUntil} from '@vercel/functions'
import {z} from 'zod'
import {rpc} from './database.mjs'
import {fail} from './security.mjs'

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const money=value=>(value/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
const card=body=>'<div style="max-width:600px;margin:24px auto;padding:24px;border:1px solid #e3e6e9;border-radius:16px;color:#18212c;font:16px/1.6 system-ui,sans-serif"><strong>Elloling</strong>'+body+'</div>'
export function message(job){
 const product=job.product==='desk'?'Bright Desk':'Bright Billing'
 const r=job.invoice
 if(!r){
   const name=String(job.name||'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,80)
   const greeting=name?'Hi '+name+',':'Hello,'
   const subject='Welcome to '+product+' by Elloling'
   const body='Your workspace is ready. Sign in to get started.'
   return {subject,text:[greeting,subject,body].join('\n\n'),
     html:card('<h2>'+subject+'</h2><p>'+escape(greeting)+'</p><p>'+body+'</p>')}
 }
 const subject='Bright Billing · Invoice '+String(r.number).replace(/[^a-zA-Z0-9-]/g,'').slice(0,48)
 const date=new Date(r.created).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST'
 const rows=r.lines.map(line=>[line.name,line.qty+' × '+money(line.price),money(line.qty*line.price)])
 rows.push(['Subtotal','',money(r.subtotal)],['Discount','',money(r.discount)],['Tax','',money(r.tax)],['Total','',money(r.total)])
 const table=rows.map(row=>'<tr>'+row.map((v,i)=>'<td style="padding:8px 0;border-bottom:1px solid #ddd;text-align:'+(i?'right':'left')+'">'+escape(v)+'</td>').join('')+'</tr>').join('')
 const note='Non-GST sales receipt. Your private invoice copy is available for 45 days from checkout.'
 return {subject,text:[r.shop,subject,date,...rows.map(row=>row.join('  ')),note].join('\n'),
   html:card('<h2>'+escape(r.shop)+'</h2><p>'+escape(subject)+'<br>'+escape(date)+'</p><table style="width:100%;font:inherit">'+table+'</table><p><small>'+note+'</small></p>')}
}

export async function download(call,actor,sale_id,org_id=null){
 const invoice=await call('delivery',{op:'download',actor,sale_id,org_id})
 if(!invoice)fail(404,'Invoice unavailable. Downloads expire 45 days after checkout.')
 return {html:'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>Bright Billing invoice</title><body>'+message({invoice}).html+'</body></html>'}
}

// Closed by default, including all Preview deployments. A cutover prevents historical sends.
export function mailConfig(env){
 const {VERCEL_ENV,ELLOLING_MAIL_PROVIDER:provider,ELLOLING_MAIL_FROM:from,ELLOLING_MAIL_SINCE:since}=env
 if(VERCEL_ENV!=='production'||!z.email().safeParse(from).success||!z.iso.datetime().safeParse(since).success||Date.parse(since)>Date.now())return null
 if(provider==='gmail'&&/@gmail\.com$/i.test(from)&&env.ELLOLING_GMAIL_APP_PASSWORD)
   return {provider,from,since,key:env.ELLOLING_GMAIL_APP_PASSWORD}
 if(provider==='resend'&&env.ELLOLING_RESEND_KEY)return {provider,from,since,key:env.ELLOLING_RESEND_KEY}
 return null
}

export async function dispatch(config,job,send=fetch,mailer=null){
 if(!z.email().safeParse(job.email).success||/\.invalid$/i.test(job.email))return 'review'
 const payload={from:'Elloling <'+config.from+'>',to:job.email,...message(job)}
 if(config.provider==='gmail'){
   const smtp=mailer|| (await import('nodemailer')).default
   const transport=smtp.createTransport({host:'smtp.gmail.com',port:465,secure:true,
     auth:{user:config.from,pass:config.key},connectionTimeout:4000,greetingTimeout:4000,socketTimeout:6000,
     disableFileAccess:true,disableUrlAccess:true})
   try{
     const result=await transport.sendMail(payload)
     return result.accepted?.length===1?'sent':'review'
   }catch(e){return e.responseCode>=400&&e.responseCode<500?'retry':'review'}
   finally{transport.close()}
 }
 if(config.provider!=='resend')return 'review'
 const res=await send('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),
   headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json','Idempotency-Key':'elloling-'+job.id},
   body:JSON.stringify(payload)})
 return res.ok?'sent':res.status===429?'retry':'review'
}

export async function deliver(call,config,scope={},transport=dispatch){
 const job=await call('delivery',{op:'claim',since_at:config.since,...scope})
 if(!job)return false
 let op='review'
 try{op=await transport(config,job)}catch{/* Timeout after submission is ambiguous. */}
 await call('delivery',{op,job_id:job.id})
 if(op!=='sent')console.warn('Elloling mail requires attention',op)
 return true
}

export function notify(c,actor,sku,sale_id=null,org_id=null){
 const config=mailConfig(process.env)
 if(!config||c.preview||!actor)return
 // Delivery runs after the response. A slow provider must not block sign-in or checkout.
 waitUntil(processMail(c,config,{actor,sku,sale_id,org_id}))
}

async function processMail(c,config,scope){
 const {actor,sku,sale_id,org_id}=scope
 const call=(method,data)=>rpc(c,method,data)
 try{
   if(!sale_id)await call('delivery',{op:'welcome',actor,sku,org_id})
   await deliver(call,config,scope)
 }catch{console.warn('Elloling mail processing unavailable')}
}
