import nodemailer from 'nodemailer'

// Fixed copy only. Never put submitted names or contact details into headers or links.
export async function confirmCallback(email,product,env=process.env,transport=nodemailer.createTransport){
 const user=env.DESK_GMAIL_USER?.trim(),pass=env.DESK_GMAIL_PASSWORD?.replace(/\s/g,'')
 if(env.VERCEL_ENV!=='production'||!user||!pass)return false
 try{
  const smtp=transport({host:'smtp.gmail.com',port:465,secure:true,auth:{user,pass},
   connectionTimeout:3500,greetingTimeout:3000,socketTimeout:4500,disableFileAccess:true,disableUrlAccess:true})
  const result=await smtp.sendMail({from:{name:'Elloling Sales',address:user},to:{address:email,name:''},
   replyTo:'contact@elloling.com',subject:product+' Enterprise · Sales call requested',
   text:'We received your request to speak with an Elloling customer relations officer about '+product+' Enterprise. Our agent will call you during business hours.\n\nIf you did not request a call, please let us know at contact@elloling.com. We will never ask you for passwords or payment codes.'})
  return result.accepted?.length===1
 }catch{return false}
}
