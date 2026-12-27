import {timingSafeEqual} from 'node:crypto'
import {config,rpc} from '../lib/database.mjs'
import {deliver,mailConfig} from '../lib/delivery.mjs'
import {hash} from '../lib/security.mjs'

export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const env=process.env
 if(req.method!=='GET'||env.VERCEL_ENV!=='production'||!env.CRON_SECRET||env.CRON_SECRET.length<32||
   !timingSafeEqual(Buffer.from(hash(req.headers.authorization||'')),Buffer.from(hash('Bearer '+env.CRON_SECRET))))
   return res.status(403).end()
 const c=config(env),mail=mailConfig(env)
 const call=(method,data)=>rpc(c,method,data)
 try{
   await call('delivery',{op:'sweep'})
   const until=Date.now()+30000
   if(mail)for(let i=0;i<50&&Date.now()<until;i++){
     if(!await deliver(call,mail))break
   }
   return res.status(204).end()
 }catch{return res.status(503).end()}
}
