import {useEffect,useState,type FormEvent} from 'react'
import {PlanContext,PlanPanel,type Plan} from './plans'
import {Admin} from './admin'
import {Platform} from './platform'
import {ArrowRight,ShieldCheck,Eye,EyeOff} from 'lucide-react'

const pos=location.pathname==='/pos'
const platform=location.pathname==='/admin/platform'
const owner=location.pathname==='/billingsys/owner'
const emailUrl='/billingsys/email', ownerUrl='/billingsys/owner'
const signup=location.pathname==='/billingsys/create'
const merchantLogin=signup||location.pathname===emailUrl||location.pathname==='/billingsys'
const params=new URLSearchParams(location.search)
const loginPath=platform?ownerUrl:pos?emailUrl+'?next=pos':emailUrl
if(!owner&&merchantLogin&&!params.has('code')){
 try{if(params.get('next')==='pos')sessionStorage.setItem('posLogin','1')
 else if(!signup)sessionStorage.removeItem('posLogin')}catch{}
}
function signedIn(){
 let target='/admin/managed'
 try{if(sessionStorage.getItem('posLogin')==='1')target='/pos';sessionStorage.removeItem('posLogin')}catch{}
 location.replace(target)
}
const code=owner||location.pathname===emailUrl?params.get('code'):null
const failed=(owner||merchantLogin)&&(location.hash.includes('access_token=')||location.hash.includes('error=')||params.has('error'))
if((owner||merchantLogin)&&(location.search||location.hash))history.replaceState(null,'',location.pathname+(params.get('next')==='pos'?'?next=pos':''))
const errorText=(e:unknown)=>e instanceof Error?e.message:'Please try again.'
let csrf=''
async function request(body:object){
 const res=await fetch('/api/billingsys',{method:'POST',headers:{'Content-Type':'application/json',...(csrf?{'X-Billing-CSRF':csrf}:{})},body:JSON.stringify({...body,channel:'email'}),signal:AbortSignal.timeout(25000)})
 if((res.status===401||(platform&&res.status===403))&&!owner&&!merchantLogin)location.replace(loginPath)
 if(res.status===402)location.reload()
 const data=await res.json()
 if(data.csrf)csrf=data.csrf
 if(!res.ok)throw Object.assign(Error(data.error||'Could not complete this action.'),{status:res.status})
 return data
}
async function logout(){
 try{await request({action:'logout'});location.replace(loginPath)}
 catch{window.alert('Sign-out failed. Please reconnect and try again.')}
}
function Email(){
 const [busy,wait]=useState(!!code),[error,warn]=useState(failed?'Sign-in expired or cancelled. Please try again.':''),[sent,done]=useState(false)
 const [step,setStep]=useState<{setup?:string}>()
 const [google,enableGoogle]=useState(false),[show,toggle]=useState(false)
 useEffect(()=>{
   if(code)request({action:owner?'owner':'exchange',code})
     .then(result=>{
       if(!owner)return signedIn()
       if(!result.mfa||!result.proof)throw Error('Request a new sign-in link.')
       csrf=result.proof
       setStep({setup:result.setup})
       wait(false)
     })
     .catch(e=>{warn(errorText(e));wait(false)})
   if(!owner)request({action:'providers'}).then(r=>enableGoogle(r.google===true)).catch(()=>{})
 },[])
 useEffect(()=>{
   if(!step)return
   const timer=window.setTimeout(()=>{
     csrf=''
     setStep(undefined)
     warn('The verification step expired. Request another sign-in link.')
   },300000)
   return ()=>window.clearTimeout(timer)
 },[step])
 async function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault();if(busy)return
   wait(true);warn('');done(false)
   try{
     const data=new FormData(e.currentTarget)
     if(step){
       await request({action:'factor',code:data.get('code')})
       csrf=''
       location.replace('/admin/platform')
       return
     }
     await request({email:data.get('email'),...(!owner&&{password:data.get('password')}),action:owner?'link':signup?'signup':'login'})
     if(owner||signup)done(true)
     else signedIn()
   }catch(e){warn(errorText(e))}finally{wait(false)}
 }
 async function openGoogle(){
   if(busy)return
   wait(true);warn('')
   try{
     const {url}=await request({action:'google'})
     location.assign(url)
   }catch(e){warn(errorText(e));wait(false)}
 }
 if(step)return <main className="access">
   <section className="authPanel">
     <div className="deskSecure"><ShieldCheck/>Private access</div>
     <h1>{step.setup?'Set up your authenticator':'Verify your sign-in'}</h1>
     {step.setup&&<>
       <p>In your authenticator app, add a time-based account named Bright Billing. Enter this private setup key and keep it confidential.</p>
       <code className="setupKey">{step.setup}</code>
     </>}
     <p>Enter the current six-digit code from your authenticator within five minutes.</p>
     <form method="post" onSubmit={submit}>
       <label>Authenticator code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus/></label>
       {error&&<div role="alert">{error}</div>}
       <button className="primary" disabled={busy}>{busy?'Verifying…':'Verify and continue'}<ArrowRight/></button>
     </form>
     <div className="authSwitch"><a href={ownerUrl}>Start again</a></div>
   </section>
 </main>
 return <main className="access">
  <a className="wordmark" href="/brightbilling"><img src="/assets/brand-icon.webp" alt=""/>Bright Billing</a>
  <section className="authPanel">{owner&&<div className="deskSecure"><ShieldCheck/>Private access</div>}
  <h1>{sent?'Check your inbox':owner?'Platform admin':signup?'Create your account':params.get('next')==='pos'?'Log in to POS':'Log in to Bright Billing'}</h1>
  <p>{owner?(sent?'Open the sign-in link in this browser, then use your authenticator.':'Use your administrator email and an authenticator app to sign in.'):sent?'Open the verification link in the same browser to finish signing up. If you already have an account, log in instead.':signup?'Start your 7-day free trial. Plus is ₹399 monthly or ₹1,794 for six months. No automatic charges. Unpaid trials lock after 7 days and are deleted 10 days later unless a payment is under review.':params.get('next')==='pos'?'Use your Bright Billing account to open the register.':'Access your products, orders and sales.'}</p>
  {google&&!sent&&<><button className="googleAuth" disabled={busy} onClick={openGoogle}>
    <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/><path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.16v2.84A11 11 0 0 0 12 23Z"/><path fill="#fbbc05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.16a11 11 0 0 0 0 9.9Z"/><path fill="#ea4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.54 10.54 0 0 0 12 1a11 11 0 0 0-9.84 6.05l3.68 2.84C6.71 7.29 9.14 5.36 12 5.36Z"/></svg>
    Continue with Google</button><div className="authDivider">or use email</div></>}
  {!sent&&<form method="post" onSubmit={submit}>
   <label>Email address<input autoComplete="username" name="email" type="email" maxLength={254} required/></label>
   {!owner&&<><div className="passwordField">
     <label>Password<input type={show?'text':'password'} name="password" autoComplete={signup?'new-password':'current-password'} minLength={signup?12:1} maxLength={signup?72:256} required/></label>
     <button type="button" className="bare" aria-label={show?'Hide password':'Show password'} onClick={()=>toggle(!show)}>{show?<EyeOff/>:<Eye/>}</button>
   </div>{signup&&<small>Use at least 12 characters. We’ll email you a verification link.</small>}</>}
   {error&&<div role="alert">{error}</div>}
   <button className="primary" disabled={busy}>{busy?'Please wait…':owner?'Send sign-in link':signup?'Create account':'Log in'}<ArrowRight/></button>
  </form>}
  {sent&&(owner?<div role="status" className="success">Sign-in link sent.</div>:<button className="link" onClick={()=>done(false)}>Try another email</button>)}
  <div className="authSwitch">{owner?<a href={emailUrl}>Merchant login</a>:signup?<>Already have an account? <a href={emailUrl}>Log in</a></>:<>New to Bright Billing? <a href="/billingsys/create">Create account</a></>}</div>
  <div className="support"><a href="/help.html">Need help?</a></div></section>
  <div className="legal"><a href="/help.html#privacy">Privacy</a> · <a href="/help.html#terms">Terms</a></div></main>
}
export function Managed(){
 const [account,identify]=useState({email:'',name:''})
 const [kind,set]=useState(''),[error,warn]=useState('')
 const [plan,setPlan]=useState<Plan>()
 const login=owner||merchantLogin
 useEffect(()=>{
   if(login)return
   const fresh=(e:PageTransitionEvent)=>{if(e.persisted)location.reload()}
   window.addEventListener('pageshow',fresh)
   request({action:'session'}).then(result=>{
     if(platform!==(result.kind==='operator'))location.replace(loginPath)
     else {setPlan(result.plan);identify({email:result.email||'',name:result.name||''});set(result.kind)}
   }).catch(e=>warn(errorText(e)))
   return ()=>window.removeEventListener('pageshow',fresh)
 },[])
 if(login)return <Email/>
 if(!kind)return <main className="operator">{error||'Opening BillingSys…'} {error&&<button onClick={()=>location.reload()}>Retry</button>}</main>
 if(platform)return <Platform api={request} logout={logout}/>
 return <PlanContext.Provider value={{plan,api:request,update:setPlan,testing:kind==='test'}}>
   {plan&&!plan.active?<main className="operator"><div className="spread"><h1>Bright Billing</h1><button onClick={logout}>Log out</button></div><PlanPanel/></main>
     :<Admin account={account} preview={false} testing={kind==='test'} api={request} logout={logout}/>}
 </PlanContext.Provider>
}
