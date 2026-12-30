import nodemailer from 'nodemailer'
import {config,rpc} from './database.mjs'
import {z} from 'zod'

// A failed notification never rolls back or duplicates an already committed ticket.
export async function notifyAssignment(job,team,env=process.env,service=rpc,transport=nodemailer.createTransport){
 if(!job)return
 const c=config(env),user=env.DESK_GMAIL_USER?.trim(),pass=env.DESK_GMAIL_PASSWORD?.replace(/\s/g,'')
 if(env.VERCEL_ENV!=='production'||!c.matchesDb||!user||!pass)return 'pending'
 const mark=result=>service(c,'desk_mail',{job,team,result})
 let recipient
 try{recipient=(await mark('claim'))?.email}catch{return 'pending'}
 if(!recipient)return
 let result='failed'
 if(z.email().safeParse(recipient).success){
  try{
   const smtp=transport({host:'smtp.gmail.com',port:465,secure:true,auth:{user,pass},
    connectionTimeout:5000,greetingTimeout:5000,socketTimeout:8500,disableFileAccess:true,disableUrlAccess:true})
   const info=await smtp.sendMail({from:{name:'Bright Desk · Elloling',address:user},to:{address:recipient,name:''},
    subject:'Bright Desk · A ticket has been assigned to you',
    text:'A service ticket is waiting in your queue. Sign in with this email address and your password to review the request.\n\nhttps://brightgroup-tau.vercel.app/desk/login?workspace='+encodeURIComponent(team)+'\n\nIf you do not recognize this assignment, contact your workspace administrator.'})
   result=info.accepted?.length===1?'accepted':'failed'
  }catch(e){result=e.responseCode?'failed':'unknown'}
 }
 try{await mark(result)}catch{return 'unknown'}
 return result
}
