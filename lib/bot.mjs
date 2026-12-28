import {fail} from './security.mjs'

// Only the public widget identifier goes in the page. No third-party script runs
// until an operator configures both values for that deployment.
export function siteKey(env=process.env){
 const key=env.TURNSTILE_SITE_KEY?.trim(),secret=env.TURNSTILE_SECRET_KEY?.trim()
 if(!key&&!secret)return ''
 if(!key||!secret||!/^[-_a-zA-Z0-9]{10,100}$/.test(key))fail(503,'Verification unavailable.')
 return key
}
export function widget(action,env=process.env){
 const key=siteKey(env)
 return key?'<script data-site="'+key+'" data-action="'+action+'" src="/check.js"></script>':''
}
export async function verifyBot(token,origin,action,env=process.env,send=fetch){
 if(!siteKey(env))return
 if(typeof token!=='string'||!token.trim()||token.length>2048)fail(403,'Complete the security check.')
 let result
 try{
   const response=await send('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
     method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY.trim(),response:token}),
     redirect:'error',signal:AbortSignal.timeout(6000)
   })
   if(!response.ok)throw Error()
   result=await response.json()
 }catch{fail(503,'Verification unavailable. Please retry.')}
 if(result?.success!==true||result.action!==action||result.hostname!==new URL(origin).hostname)
   fail(403,'Repeat the security check.')
}
