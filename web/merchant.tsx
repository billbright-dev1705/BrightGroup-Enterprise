import {useState,useEffect, type FormEvent} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowLeft,ArrowRight,Eye,EyeOff,LockKeyhole} from 'lucide-react'
import {Managed} from './managed'
import {Insights} from './insights'
import {Admin} from './admin'

const root=document.getElementById('merchant')!
const preview=location.pathname==='/admin/preview'
const creating=location.pathname==='/billingsys/create'
type Attempt={status:string,createdSessionId:string|null,supportedSecondFactors?:{strategy:string,phoneNumberId?:string}[]}
type Factor={strategy:string,phoneNumberId?:string}
type Clerk={
 load:()=>Promise<void>,session?:{id:string,getToken:()=>Promise<string|null>},signOut:()=>Promise<void>,
 addListener:(fn:(x:{session?:{id:string}})=>void)=>()=>void,
 setActive:(x:{session:string})=>Promise<void>,
 client:{
  signUp:{create:(x:object)=>Promise<Attempt>,preparePhoneNumberVerification:()=>Promise<unknown>,attemptPhoneNumberVerification:(x:object)=>Promise<Attempt>},
  signIn:{create:(x:object)=>Promise<Attempt>,attemptFirstFactor:(x:object)=>Promise<Attempt>,prepareSecondFactor:(x:Factor)=>Promise<unknown>,attemptSecondFactor:(x:object)=>Promise<Attempt>,resetPassword:(x:object)=>Promise<Attempt>}
 }
}
declare global{interface Window{Clerk:Clerk}}
const exit=async()=>{try{await window.Clerk.signOut()}finally{location.replace('/billingsys')}}
async function api(body:object){
 const token=await window.Clerk?.session?.getToken()
 const response=await fetch('/api/billingsys',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)})
 if(response.status===401){location.replace('/billingsys');throw Error('Please log in.')}
 const result=await response.json()
 if(!response.ok)throw Object.assign(Error(result.error||'Could not save changes.'),{status:response.status})
 return result
}
function Access({available}:{available:boolean}){
 const [step,go]=useState<'login'|'new'|'password'|'profile'|'sms'|'reset'|'resetCode'|'resetPassword'|'mfa'>(creating?'new':'login')
 const [phone,setPhone]=useState(''),[busy,wait]=useState(false),[error,warn]=useState(''),[visible,show]=useState(false)
 const [factor,setFactor]=useState<Factor>({strategy:'phone_code'})
 const [cooldown,tick]=useState(0)
 useEffect(()=>{if(cooldown){const t=setTimeout(()=>tick(cooldown-1),1000);return ()=>clearTimeout(t)}},[cooldown])
 const number='+91'+phone.replace(/[\s-]/g,'').replace(/^(\+91|0091)/,'')
 const first=step==='login'||step==='new'||step==='reset', password=['profile','password','resetPassword'].includes(step)
 const title={login:'Log in',new:'Get started',password:'Enter your password',profile:'Finish creating your account',sms:'Verify your mobile number',reset:'Reset your password',resetCode:'Enter your reset code',resetPassword:'Choose a new password',mfa:'Verify your sign-in'}[step]
 const clerk=window.Clerk
 function change(s:typeof step){warn('');show(false);go(s)}
 async function finish(attempt:Attempt){
   if(attempt.status==='needs_second_factor'){
     const option=attempt.supportedSecondFactors?.find(f=>f.strategy==='phone_code'||f.strategy==='totp')
     if(!option)throw Error('Your account requires another verification method. Contact support.')
     if(option.strategy==='phone_code')await clerk.client.signIn.prepareSecondFactor({strategy:'phone_code',phoneNumberId:option.phoneNumberId})
     setFactor(option);change('mfa');return
   }
   if(attempt.status==='needs_new_password'){change('resetPassword');return}
   if(attempt.status!=='complete'||!attempt.createdSessionId)throw Error('Your account setup is incomplete. Check your verification method or contact support.')
   await clerk.setActive({session:attempt.createdSessionId})
   location.replace('/admin')
 }
 async function send(){
   await clerk.client.signUp.preparePhoneNumberVerification()
   tick(40);change('sms')
 }
 async function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault();if(busy||!available)return
   wait(true);warn('')
   const f=new FormData(e.currentTarget)
   const code=String(f.get('code')||'').trim(), secret=String(f.get('password')||'')
   try{
     if(first&&!/^\+91[6-9]\d{9}$/.test(number))throw Error('Enter a valid 10-digit Indian mobile number.')
     const {signUp,signIn}=clerk.client
     switch(step){
       case 'login':change('password');break
       case 'new':{
         const result=await api({action:'check',phone:number})
         if(result.exists)throw Error('This mobile number already exists. Log in instead.')
         change('profile');break
       }
       case 'profile':{
         const firstName=String(f.get('first')).trim(),lastName=String(f.get('last')).trim()
         if(!firstName||!lastName)throw Error('Enter your first and last name.')
         await signUp.create({phoneNumber:number,firstName,lastName,password:secret})
         await send();break
       }
       case 'password':await finish(await signIn.create({identifier:number,password:secret}));break
       case 'sms':await finish(await signUp.attemptPhoneNumberVerification({code}));break
       case 'mfa':await finish(await signIn.attemptSecondFactor({strategy:factor.strategy,code}));break
       case 'reset':await signIn.create({strategy:'reset_password_phone_code',identifier:number});change('resetCode');break
       case 'resetCode':await finish(await signIn.attemptFirstFactor({strategy:'reset_password_phone_code',code}));break
       case 'resetPassword':await finish(await signIn.resetPassword({password:secret,signOutOfOtherSessions:true}));break
     }
   }catch(err){
     const detail=(err as {errors?:{code:string,longMessage:string}[]}).errors?.[0]
     warn(detail?.code==='form_identifier_exists'?'This mobile number already exists. Log in instead.':detail?.longMessage||(err as Error).message||'Please try again.')
   }finally{wait(false)}
 }
 return <main className="access">
  <a className="wordmark" href="/brightbilling"><img src="/assets/brand-icon.webp" alt=""/>BillingSys</a>
  <section className="authPanel">
   {!first&&<button className="bare back" onClick={()=>change(creating?'new':'login')} disabled={busy}><ArrowLeft/> Back</button>}
   <h1>{title}</h1>
   <p>{first?step==='new'?'Create a BillingSys account for your shop.':step==='reset'?'We’ll send a reset code by SMS.':'Continue to BillingSys':step==='mfa'&&factor.strategy==='totp'?'Enter the code from your authenticator app.':(password?'Mobile number ':'SMS sent to ')+'+91 ••• ••• '+number.slice(-4)}</p>
   {!available&&<div className="notice">Phone signup is awaiting activation. <a href="/admin/preview">Explore the admin preview</a></div>}
   {first&&<a className="managedLink" href="/billingsys/email">Log in with email <ArrowRight/></a>}
   <form onSubmit={submit} method="post" key={step}>
    {first?<label>Mobile number<div className="mobileField"><span>+91</span><input type="tel" autoComplete="tel-national" required value={phone} disabled={!available} maxLength={18} onChange={e=>setPhone(e.target.value)} placeholder="10-digit mobile number"/></div></label>:password?<>{step==='profile'&&<div className="two"><label>First name<input required maxLength={64} name="first" autoComplete="given-name"/></label><label>Last name<input required maxLength={64} name="last" autoComplete="family-name"/></label></div>}
    <label>{step==='password'?'Password':'Create a password'}<span className="secret"><input type={visible?'text':'password'} name="password" minLength={step==='password'?1:8} autoComplete={step==='password'?'current-password':'new-password'} required/><button type="button" className="bare" aria-label={visible?'Hide password':'Show password'} onClick={()=>show(!visible)}>{visible?<EyeOff/>:<Eye/>}</button></span></label>
    {step==='password'?<button className="link" type="button" onClick={()=>change('reset')}>Forgot password?</button>:<small>Use at least 8 characters. Clerk verifies your number by SMS.</small>}</>:<label>Verification code<input inputMode="numeric" autoComplete="one-time-code" name="code" required pattern="[0-9]{6}" maxLength={6}/></label>}
    <div id="clerk-captcha"></div>
    {error&&<div role="alert">{error}</div>}
    <button className="primary wide" disabled={busy||!available}>{busy?'Please wait…':step==='profile'?'Create account':step==='password'?'Log in':first?'Continue with phone':'Continue'}</button>
    {step==='sms'&&<button type="button" disabled={busy||!!cooldown} onClick={()=>send().catch(()=>warn('Could not resend the code. Please try again.'))}>Resend code {cooldown||''}</button>}
   </form>
   <div className="authSwitch">{creating?<>Already registered? <a href="/billingsys">Log in</a></>:<>New to BillingSys? <a href="/billingsys/create">Get started <ArrowRight/></a></>}</div>
   <div className="support"><a href="/employees.html">Employee sign-in</a> · <a href="/help.html">Need help?</a></div>
  </section>
  <div className="legal"><LockKeyhole/> <a href="/help.html#privacy">Privacy</a> · <a href="/help.html#terms">Terms &amp; refunds</a></div>
 </main>
}
const app=createRoot(root)
async function boot(){
  if(['/admin/managed','/admin/platform','/billingsys/email','/billingsys/owner'].includes(location.pathname)){app.render(<Managed/>);return}
  if(preview){app.render(<><Admin preview api={api} logout={()=>location.assign('/brightbilling')}/><Insights/></>);return}
  const {key,host}=root.dataset
  if(!key||!host){if(location.pathname==='/admin'){location.replace('/billingsys');return}app.render(<Access available={false}/>);return}
  const script=document.createElement('script')
  script.src=host+'/npm/@clerk/clerk-js@5/dist/clerk.browser.js'
  script.dataset.clerkPublishableKey=key;script.crossOrigin='anonymous'
  await new Promise<void>((resolve,reject)=>{script.onload=()=>resolve();script.onerror=reject;document.head.appendChild(script)})
  const clerk=window.Clerk
  await clerk.load()
  if(!clerk.session){
    if(location.pathname==='/admin'){location.replace('/billingsys');return}
    app.render(<Access available/>);return
  }
  if(location.pathname!=='/admin'){location.replace('/admin');return}
  const session=clerk.session
  clerk.addListener(({session:active})=>{if(!active||active.id!==session.id)location.replace('/billingsys')})
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
  app.render(<Admin preview={false} api={api} logout={exit}/>)
}
boot().catch(()=>app.render(<main className="access"><div className="authPanel"><h1>Sign-in unavailable</h1><p>Check your connection, then reload BillingSys.</p><button onClick={()=>location.reload()}>Retry</button> <a href="/brightbilling">Back to Billing</a></div></main>))
