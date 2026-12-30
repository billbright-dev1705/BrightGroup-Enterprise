import {capture,enabled} from '../lib/razorpay.mjs'
import {config,rpc} from '../lib/database.mjs'

export default {async fetch(request){
 const reply=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
 if(request.method!=='POST')return reply(405)
 const env=process.env,c=config(env)
 // Allow retries of previous captures even when new checkouts are paused.
 if(env.VERCEL_ENV!=='production'||!enabled({...env,RAZORPAY_ENABLED:'true'})||!c.ready)return reply(503)
 if(!request.body||!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return reply(415)
 const reader=request.body.getReader(),chunks=[]
 let size=0
 try{
  for(;;){
   const {value,done}=await reader.read()
   if(done)break
   size+=value.length
   if(size>131072){await reader.cancel();return reply(413)}
   chunks.push(value)
  }
  const status=await capture(Buffer.concat(chunks),request.headers.get('x-razorpay-signature'),
   env.RAZORPAY_WEBHOOK_SECRET,(action,args)=>rpc(c,action,args))
  return reply(status)
 }catch{return reply(503)}
}}
