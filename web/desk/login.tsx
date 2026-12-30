import {useEffect,useState,type FormEvent} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowRight} from 'lucide-react'
import {Access,Password} from '../access'

type Session={role?:string,checkout?:boolean,url?:string,setup?:boolean,domain?:string,invitations?:{id:string,name:string}[],deskState?:string,desk?:boolean,mfa?:boolean,factor?:string,secret?:string,restart?:boolean}
// The existing same-origin staff client owns the CSRF token and handles cookies.
declare function request(action:string,data?:Record<string,string>):Promise<Session>

function wantsCompany(){
 try{return localStorage.getItem('desk.onboarding')==='company'}catch{return false}
}
function rememberChoice(value:boolean){
 try{localStorage.setItem('desk.onboarding',value?'company':'staff')}catch{}
}
function Login(){
 const [password,legacy]=useState(false)
 const [sent,notice]=useState(false)
 const [creating,setCreate]=useState(()=>new URLSearchParams(location.search).has('create')||(
   new URLSearchParams(location.search).has('code')&&wantsCompany()))
 const [step,setStep]=useState<Session>({})
 const [busy,wait]=useState(true)
 const [error,warn]=useState('')
 function display(session:Session){
   if(session.setup&&session.invitations?.length)setCreate(false)
   if(session.setup||session.desk){try{localStorage.removeItem('desk.onboarding')}catch{}}
   if(session.desk===true&&!session.mfa&&!session.restart){
     location.replace('/desk/')
     return
   }
   setStep(session)
   if(session.setup)return
   if(session.deskState==='locked')return
   if(!session.restart&&!session.mfa)warn('This account has no Desk access. Contact your workspace administrator.')
 }
 useEffect(()=>{
   const params=new URLSearchParams(location.search),code=params.get('code')
   if(code||params.has('error')||params.has('razorpay_payment_link_id'))history.replaceState(null,'','/desk/login')
   if(params.has('error'))warn('Sign-in was cancelled or expired. Please try again.')
   ;(code?request('desk-exchange',{code}):request('session')).then(display).catch(e=>{
     if(code)return warn('Use the newest link in the browser you started from, or request another link.')
     if(e.status===429)warn(e.message)
     else if(e.status&&e.status>=500)warn('The workspace is temporarily unavailable. Try again shortly.')
   }).finally(()=>wait(false))
 },[])
 async function authorize(action:string,data:Record<string,string>={}){
   if(busy)return
   wait(true);warn('')
   try{
     if(action==='desk-google')rememberChoice(creating)
     const r=await request(action,data)
     if(action==='desk-google'&&r.url){location.assign(r.url);return}
     display(r)
   }catch(e:any){warn(e.humanCheck||e.status===429?e.message:'Could not continue. Check your invitation or ask the company administrator.')}
   finally{wait(false)}
 }
 async function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   if(busy)return
   const form=e.currentTarget,data=new FormData(form)
   wait(true);warn('')
   try{
     if(step.setup){
       display(await request('workspace',{company:String(data.get('company')).trim(),consent:String(data.get('consent'))}))
     }else if(step.mfa&&step.factor){
       display(await request('verify',{factor:step.factor,code:String(data.get('code'))}))
     }else if(!password){
       rememberChoice(creating)
       await request('desk-link',{email:String(data.get('email')).trim()});notice(true)
     }else{
       display(await request('login',{username:String(data.get('username')).trim(),password:String(data.get('password'))}))
     }
   }catch(e:any){
     warn(step.setup?'Check your company details. If the domain already has a workspace, ask its administrator to invite you.':e.humanCheck?e.message:e.status===429?e.message:step.mfa?'Check your authenticator code and try again.':'Unable to sign in. Check your staff credentials or contact your administrator.')
   }finally{
     form.querySelectorAll<HTMLInputElement>('input[name=password],input[name=code]').forEach(field=>field.value='')
     wait(false)
   }
 }
 async function cancel(){
   wait(true)
   try{await request('logout')}catch{warn('Could not sign out. Try again.');wait(false);return}
   location.replace('/desk/login')
 }
 if(step.setup)return <Access desk trial={creating}>
   <h1>{creating?'Create your workspace':'Join your team'}</h1>
   {step.invitations?.map(i=><button className="primary" disabled={busy} key={i.id} onClick={()=>authorize('workspace',{invitation:i.id})}>Join {i.name} as technician <ArrowRight size={16}/></button>)}
   {!creating&&!step.invitations?.length&&<p>No invitation for this email yet. Ask your admin to add it under Technicians, then refresh.</p>}
   {creating?<form onSubmit={submit}>
    <p>{step.domain==='gmail.com'?'Verify your company domain in Settings. Until then, only individually approved Gmail technicians can join.':'Your team will use @'+step.domain+'. You can also approve individual Gmail addresses.'}</p>
    <label>Company name<input name="company" autoComplete="organization" maxLength={100} minLength={2} required/></label>
    <label className="deskConsent"><input type="checkbox" name="consent" value="yes" required/><span>I can manage this workspace and accept the <a href="/help.html#terms" target="_blank">terms</a> and <a href="/privacy" target="_blank">privacy notice</a>.</span></label>
    <button className="primary" disabled={busy}>Create workspace <ArrowRight size={17}/></button>
   </form>:<button className="link" disabled={busy} onClick={()=>setCreate(true)}>Company admin? Create a workspace</button>}
   {error&&<div role="alert">{error}</div>}
   <div className="authSwitch"><button className="link" disabled={busy} onClick={cancel}>Use a different email</button></div>
 </Access>
 if(step.deskState==='locked')return <Access desk>
   <h1>Bright Desk is locked</h1>
   <p>Your trial or subscription has ended. Bright Desk costs ₹499 for one month. Your existing tickets stay in the same workspace.</p>
   {step.role!=='admin'?<p>Ask your workspace administrator to renew.</p>:step.checkout?
    <button className="primary" disabled={busy} onClick={async()=>{
     wait(true);warn('')
     try{const result=await request('desk-checkout');if(!result.url)throw Error();location.assign(result.url)}
     catch{warn('Checkout is unavailable. Please try again shortly.')}finally{wait(false)}
    }}>Pay ₹499 with Razorpay</button>:<p>Online payments are temporarily paused. Contact Elloling for help with access.</p>}
   <div className="contactDesk"><a href="mailto:contact@elloling.com?subject=Bright%20Desk%20renewal">contact@elloling.com</a>
     <a href="tel:+917305792178">7305792178</a></div>
   <button className="primary" onClick={()=>location.reload()}>Check access again</button>
   <div className="authSwitch"><a href="/brightdesk#pricing">View plans</a> · <button className="link" disabled={busy} onClick={cancel}>Sign out</button></div>
   {error&&<div role="alert">{error}</div>}
 </Access>
 return <Access desk trial={!step.mfa&&creating}>
     <h1>{step.mfa?'Verify your sign-in':creating?'Start with Bright Desk':'Log in to Bright Desk'}</h1>
     <p>{step.mfa?'Enter the six-digit code from your authenticator app.':creating?'Sign in with your company email to create a workspace.':'Admins and technicians sign in here. Use the email your workspace admin approved.'}</p>
     {!step.mfa&&<><button className="googleAuth" disabled={busy} onClick={()=>authorize('desk-google')}><strong aria-hidden="true">G</strong> Continue with Google</button>
     <div className="deskOr">or use {password?'your staff password':'email'}</div></>}
     <form method="post" onSubmit={submit} key={step.mfa?'verify':'login'}>
       {step.mfa?<>{step.secret&&<div>Add this setup key to your authenticator app and keep it private.
         <code className="setupKey">{step.secret}</code></div>}
         <label>Authenticator code<input name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required/></label>
       </>:password?<>
         <label>Username or approved email<input name="username" autoComplete="username" maxLength={254} required/></label>
         <Password maxLength={72}/>
       </>:<label>Email address<input type="email" name="email" autoComplete="email" maxLength={254} required/></label>}
       {!step.mfa&&<div data-security-check="staff"/>}
       {sent&&!step.mfa&&!password&&<p role="status">Check your inbox. Open the newest link in this browser within 30 minutes.</p>}
       {error&&<div role="alert">{error}</div>}
       <button className="primary" disabled={busy}>{busy?'Please wait…':step.mfa?'Verify sign-in':password?'Log in':sent?'Send another link':'Email me a sign-in link'} <ArrowRight size={17}/></button>
       {step.mfa&&<button type="button" disabled={busy} onClick={cancel}>Cancel sign-in</button>}
     </form>
     {!step.mfa&&<div className="authSwitch"><button className="link" type="button" disabled={busy} onClick={()=>{legacy(!password);warn('')}}>{password?'Use an email link':'Use a staff password'}</button>
       <p>{creating?<a href="/desk/login">Already invited? Sign in</a>:<a href="/desk/login?create=1">Create a company workspace</a>}</p><a href="/desk/preview">Try the ticket demo</a></div>}
     <div className="support"><a href="/help.html">Need help?</a></div>
 </Access>
}
createRoot(document.getElementById('desk')!).render(<Login/>)
