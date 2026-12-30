import {useEffect,useState,type FormEvent} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowRight} from 'lucide-react'
import {Access,Password} from '../access'

type Session={role?:string,checkout?:boolean,url?:string,setup?:boolean,domain?:string,invitations?:{id:string,name:string,workspace:string}[],workspaceId?:string,deskState?:string,desk?:boolean,mfa?:boolean,factor?:string,secret?:string,restart?:boolean}
// The existing same-origin staff client owns the CSRF token and handles cookies.
declare function request(action:string,data?:Record<string,string>):Promise<Session>
const params=new URLSearchParams(location.search)
const expected=params.get('workspace')||''
const policy='Use 14–72 characters including uppercase, lowercase, a number and a symbol.'
function Login(){
 const [mode,select]=useState(params.has('forgot')?'reset':params.has('create')?'signup':'login')
 const [sent,notice]=useState(false),[confirmed,done]=useState(false)
 const [email,address]=useState(''),[creating,setCreate]=useState(params.has('create')&&!expected)
 const [step,setStep]=useState<Session>({})
 const [busy,wait]=useState(true)
 const [error,warn]=useState('')
 function display(session:Session){
  if(session.desk===true&&!session.mfa&&!session.restart){location.replace('/desk/');return}
  if(session.setup&&session.invitations?.length)setCreate(false)
  if(session.restart){setStep({});warn('Please sign in again to complete your workspace security check.');return}
  setStep(session)
  if(!session.setup&&!session.mfa&&session.deskState!=='locked')warn('This account has no Desk access.')
 }
 useEffect(()=>{
  if(!params.has('forgot'))request('session').then(display).catch(e=>{if(e.status>=429)warn(e.message)}).finally(()=>wait(false))
  else wait(false)
 },[])
 function switchMode(value:string){select(value);notice(false);warn('');done(false)}
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(busy)return
  const form=e.currentTarget,values=new FormData(form),val=(k:string)=>String(values.get(k)||'')
  const password=val('password'),code=val('code')
  wait(true);warn('');done(false)
  try{
   if(step.setup){
    display(await request('workspace',creating?{company:val('company').trim(),consent:val('consent')}:{invitation:val('invitation'),starter:val('starter'),expected}))
   }else if(step.mfa&&step.factor){
    display(await request('verify',{factor:step.factor,code}))
   }else if(mode==='login'){
    display(await request('login',{username:email.trim(),password}))
   }else{
    if((mode==='signup'&&!sent||mode==='reset'&&sent)&&
       (password.length<14||new TextEncoder().encode(password).length>72||!/[A-Z]/.test(password)||!/[a-z]/.test(password)||!/[0-9]/.test(password)||!(/[^a-zA-Z0-9\s]/.test(password)))){warn(policy);return}
    if(sent){
      await request('desk-confirm',mode==='signup'?{email,code,mode}:{email,code,mode,password})
      switchMode('login');done(true)
    }else{
      if(mode==='signup')await request('desk-register',{email,password})
      else await request('desk-code',{email})
      notice(true)
    }
   }
  }catch(e:any){
    warn(e.humanCheck||e.status===429?e.message:step.setup?creating?'Check your company details or ask the existing administrator for an invitation.':'Check the invitation and temporary password. Ask your admin for a replacement if it has expired.':step.mfa?'Check your authenticator code.':sent?'Check the latest code. If it has expired, start again.':'Check your sign-in details and workspace link. New here? Confirm your email first.')
  }finally{
   form.querySelectorAll<HTMLInputElement>('input[type=password],input[name=code]').forEach(field=>field.value='')
   wait(false)
  }
 }
 async function cancel(){
   wait(true)
   try{await request('logout')}catch{warn('Could not sign out. Try again.');wait(false);return}
   location.replace('/desk/login'+(expected?'?workspace='+encodeURIComponent(expected):''))
 }
 if(step.setup)return <Access desk trial={creating}>
   <h1>{creating?'Create your workspace':'Join your team'}</h1>
    {!creating&&<>{step.invitations?.filter(i=>!expected||expected===i.workspace).map(i=><form key={i.id} onSubmit={submit}>
      <h2>{i.name}</h2><input type="hidden" name="invitation" value={i.id}/>
      <label>Temporary password from your admin<input name="starter" type="password" autoComplete="off" maxLength={72} required/></label>
      <button className="primary" disabled={busy}>Join as technician <ArrowRight size={16}/></button>
    </form>)}
    {!step.invitations?.some(i=>!expected||expected===i.workspace)&&<p>Ask your admin to invite this email under Settings, then refresh.</p>}</>}
   {creating?<form onSubmit={submit}>
    <p>{step.domain==='gmail.com'?'Verify your company domain in Settings. Until then, only individually approved Gmail technicians can join.':'Your team will use @'+step.domain+'. You can also approve individual Gmail addresses.'}</p>
    <label>Company name<input name="company" autoComplete="organization" maxLength={100} minLength={2} required/></label>
    <label className="deskConsent"><input type="checkbox" name="consent" value="yes" required/><span>I can manage this workspace and accept the <a href="/help.html#terms" target="_blank">terms</a> and <a href="/privacy" target="_blank">privacy notice</a>.</span></label>
    <button className="primary" disabled={busy}>Create workspace <ArrowRight size={17}/></button>
   </form>:!expected&&<button className="link" disabled={busy} onClick={()=>setCreate(true)}>Company admin? Create a workspace</button>}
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
 return <Access desk trial={mode==='signup'&&creating&&!sent}>
   <h1>{step.mfa?'Verify your sign-in':sent?'Confirm your email':mode==='signup'?creating?'Create your Bright Desk account':'Join Bright Desk':mode==='reset'?'Set your password':expected?'Sign in to your team':'Log in to Bright Desk'}</h1>
   <p>{step.mfa?'Enter your six-digit authenticator code.':sent?'Enter the latest code sent to '+email+'. If you already have an account, sign in or reset your password.':mode==='signup'?'Confirm your work email, then sign in to '+(creating?'set up your company.':'accept your invitation with the temporary password from your admin.'):mode==='reset'?'Use a code to set your Elloling password. This also changes your password if you use this email for Billing.':'Use your work email and personal password. First time using a password? Set a password below.'}</p>
   {confirmed&&<p role="status">Email confirmed. Sign in with your personal password.</p>}
   <form method="post" onSubmit={submit} key={step.mfa?'verify':mode+sent}>
    {step.mfa?<>{step.secret&&<div>Add this setup key to your authenticator app and keep it private.
         <code className="setupKey">{step.secret}</code></div>}
         <label>Authenticator code<input name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required/></label>
    </>:<>
     {!sent&&<label>Work email<input type="email" autoComplete="username" value={email} onChange={e=>address(e.target.value.trim())} maxLength={254} required/></label>}
     {sent&&<label>Email verification code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" maxLength={10} required/></label>}
     {mode==='login'?<Password maxLength={128}/>:((mode==='signup'&&!sent)||(mode==='reset'&&sent))&&<><Password signup/><p>{policy}</p></>}
     {!sent&&<div data-security-check="staff"/>}
    </>}
    {error&&<div role="alert">{error}</div>}
    <button className="primary" disabled={busy}>{busy?'Please wait…':step.mfa?'Verify sign-in':sent?'Confirm email':mode==='login'?'Log in':'Send verification code'} <ArrowRight size={17}/></button>
    {step.mfa&&<button type="button" disabled={busy} onClick={cancel}>Cancel sign-in</button>}
   </form>
   {!step.mfa&&<div className="authSwitch">
    {mode!=='login'?<button className="link" disabled={busy} onClick={()=>switchMode('login')}>Back to login</button>:<>
    <button className="link" disabled={busy} onClick={()=>switchMode('reset')}>Set or reset password</button>
    <p><button className="link" disabled={busy} onClick={()=>{setCreate(false);switchMode('signup')}}>New technician? Join your team</button></p>
    {!expected&&<p><button className="link" disabled={busy} onClick={()=>{setCreate(true);switchMode('signup')}}>Create a company workspace</button></p>}</>}
    {sent&&<p><button className="link" disabled={busy} onClick={()=>switchMode(mode)}>Start again</button></p>}
    <a href="/desk/preview">Try the ticket demo</a></div>}
     <div className="support"><a href="/help.html">Need help?</a></div>
 </Access>
}
createRoot(document.getElementById('desk')!).render(<Login/>)
