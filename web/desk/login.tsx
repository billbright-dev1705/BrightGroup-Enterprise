import {useEffect,useState,type FormEvent} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowRight} from 'lucide-react'
import {Access,Password} from '../access'

type Session={deskState?:string,desk?:boolean,mfa?:boolean,factor?:string,secret?:string,restart?:boolean}
// The existing same-origin staff client owns the CSRF token and handles cookies.
declare function request(action:string,data?:Record<string,string>):Promise<Session>

function Login(){
 const [step,setStep]=useState<Session>({})
 const [busy,wait]=useState(true)
 const [error,warn]=useState('')
 function display(session:Session){
   if(session.desk===true&&!session.mfa&&!session.restart){
     location.replace('/desk/')
     return
   }
   setStep(session)
   if(session.deskState==='locked')return
   if(!session.restart&&!session.mfa)warn('This account has no Desk access. Contact your workspace administrator.')
 }
 useEffect(()=>{
   request('session').then(display).catch(e=>{
     if(e.status===429)warn(e.message)
     else if(e.status&&e.status>=500)warn('The workspace is temporarily unavailable. Try again shortly.')
   }).finally(()=>wait(false))
 },[])
 async function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   if(busy)return
   const form=e.currentTarget,data=new FormData(form)
   wait(true);warn('')
   try{
     if(step.mfa&&step.factor){
       display(await request('verify',{factor:step.factor,code:String(data.get('code'))}))
     }else{
       display(await request('login',{username:String(data.get('username')).trim(),password:String(data.get('password'))}))
     }
   }catch(e:any){
     warn(e.humanCheck?e.message:e.status===429?e.message:step.mfa?'Check your authenticator code and try again.':'Unable to sign in. Check your staff credentials or contact your administrator.')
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
 if(step.deskState==='locked')return <Access desk>
   <h1>Bright Desk is locked</h1>
   <p>Your team’s trial or subscription has ended. Contact Elloling to renew Desk Subscription for ₹399 per month. Once your payment is verified, your team can return to the same workspace.</p>
   <div className="contactDesk"><a href="mailto:contact@elloling.com?subject=Bright%20Desk%20renewal">contact@elloling.com</a>
     <a href="tel:+917305792178">7305792178</a></div>
   <button className="primary" onClick={()=>location.reload()}>Check access again</button>
   <div className="authSwitch"><a href="/brightdesk#pricing">View plans</a> · <button className="link" disabled={busy} onClick={cancel}>Sign out</button></div>
   {error&&<div role="alert">{error}</div>}
 </Access>
 return <Access desk trial={!step.mfa}>
     <h1>{step.mfa?'Verify your sign-in':'Log in to Bright Desk'}</h1>
     <p>{step.mfa?'Enter the six-digit code from your authenticator app.':'Use the staff account provided by your organization.'}</p>
     <form method="post" onSubmit={submit} key={step.mfa?'verify':'login'}>
       {step.mfa?<>{step.secret&&<div>Add this setup key to your authenticator app and keep it private.
         <code className="setupKey">{step.secret}</code></div>}
         <label>Authenticator code<input name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required/></label>
       </>:<>
         <label>Username or approved email<input name="username" autoComplete="username" maxLength={254} required/></label>
         <Password maxLength={72}/><div data-security-check="staff"/>
       </>}
       {error&&<div role="alert">{error}</div>}
       <button className="primary" disabled={busy}>{busy?'Please wait…':step.mfa?'Verify sign-in':'Log in'} <ArrowRight size={17}/></button>
       {step.mfa&&<button type="button" disabled={busy} onClick={cancel}>Cancel sign-in</button>}
     </form>
     {!step.mfa&&<div className="authSwitch">New to Bright Desk? <a href="/desk/preview">Try the ticket demo</a></div>}
     <div className="support"><a href="/help.html">Need help?</a></div>
 </Access>
}
createRoot(document.getElementById('desk')!).render(<Login/>)
