import {confirmCallback} from '../lib/sales-mail.mjs'
import {z} from 'zod'
import {clientIP,throttle} from '../lib/security.mjs'

const detail=max=>z.string().trim().min(1).max(max).regex(/^[^<>\p{Cc}]+$/u)
const enquiry=z.strictObject({
 company:detail(120),job:detail(80),region:detail(65),product:z.enum(['Bright Billing','Bright Desk']),
 name:z.string().trim().min(2).max(100).regex(/^[\p{L}\p{M} .’'-]+$/u),
 phone:z.string().trim().max(24).regex(/^\+?[0-9 ()-]+$/).transform(v=>v.replace(/[ ()-]/g,'')).pipe(z.string().regex(/^\+?\d{7,15}$/)),
 email:z.email().max(254),
 people:z.number().int().min(1).max(9000),
 consent:z.literal(true),
 website:z.literal('')
})

export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const reply=status=>res.status(status).json({ok:status===200})
 if(req.method!=='POST')return reply(405)
 const origin=process.env.VERCEL_ENV==='production'?'https://brightgroup-tau.vercel.app':process.env.VERCEL_URL?'https://'+process.env.VERCEL_URL:'http://localhost:3000'
 const h=req.headers
 if(h.origin!==origin||(h['sec-fetch-site']&&h['sec-fetch-site']!=='same-origin'))return reply(403)
 if(!/^application\/json(?:;|$)/i.test(h['content-type']||''))return reply(415)
 if(Number(h['content-length'])>2048||Buffer.byteLength(JSON.stringify(req.body??{}))>2048)return reply(413)
 const parsed=enquiry.safeParse(req.body)
 if(!parsed.success)return reply(400)
 const form=process.env.ENTERPRISE_FORMSPREE_ID?.trim()
 if(!form||!/^\w{6,32}$/.test(form))return reply(503)
 const {name,phone,email,people,company,job,region,product}=parsed.data
 try{
   throttle('desk-enquiry:'+clientIP(req),5)
   throttle('desk-contact:'+email.toLowerCase(),2)
   const result=await fetch('https://formspree.io/f/'+form,{
    method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},
    body:JSON.stringify({name,phone,email,people,company,job,region,product:product+' Enterprise',consent:'Request a sales callback and confirmation email'}),
    redirect:'error',signal:AbortSignal.timeout(8000)
   })
   if(!result.ok)return reply(result.status===429?429:502)
   const data=await result.json()
   if(data.ok!==true)return reply(502)
   const confirmed=await confirmCallback(email,product)
   return res.status(200).json({ok:true,confirmed})
 }catch(e){return reply(e?.status===429?429:503)}
}
