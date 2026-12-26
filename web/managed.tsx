import {challengeAction} from '../lib/challenge.mjs'
import {Workspaces} from './staff'
import {useRef,useEffect,useState,type FormEvent} from 'react'
import {PlanContext,PlanPanel,type Plan} from './plans'
import {Admin} from './admin'
import {Platform} from './platform'
import {ArrowRight,ShieldCheck,Eye,EyeOff} from 'lucide-react'

import {Desk,Setup,Portal,Intro,Recovery} from './desk'
const desk=location.pathname.startsWith('/desk')
const sample=location.pathname==='/desk/preview'
const recovery=location.pathname.endsWith('/reset')
const forgot=location.search.includes('forgot=1')
const previewHost=location.hostname.endsWith('.vercel.app')&&location.hostname!=='brightgroup-tau.vercel.app'
const product=desk?'Bright Desk':'Bright Billing'
const createUrl=desk?'/desk/create':'/billingsys/create'
const pos=location.pathname==='/pos'
const platform=location.pathname==='/admin/platform'
const owner=location.pathname==='/billingsys/owner'
const emailUrl=desk?'/desk/login':'/billingsys/email', ownerUrl='/billingsys/owner'
const signup=location.pathname===createUrl
const merchantLogin=signup||recovery||location.pathname===emailUrl||location.pathname==='/billingsys'
const params=new URLSearchParams(location.search)
const loginPath=platform?ownerUrl:pos?emailUrl+'?next=pos':emailUrl
if(!owner&&merchantLogin&&!params.has('code')){
 try{if(params.get('next')==='pos')sessionStorage.setItem('posLogin','1')
 else if(!signup)sessionStorage.removeItem('posLogin')}catch{}
}
function signedIn(){
 if(desk)return location.replace('/desk')
 let target='/admin/managed'
 try{if(sessionStorage.getItem('posLogin')==='1')target='/pos';sessionStorage.removeItem('posLogin')}catch{}
 location.replace(target)
}
const code=recovery||owner||location.pathname===emailUrl?params.get('code'):null
const failed=(owner||merchantLogin)&&(location.hash.includes('access_token=')||location.hash.includes('error=')||params.has('error'))
if((owner||merchantLogin)&&(location.search||location.hash))history.replaceState(null,'',location.pathname+(params.get('next')==='pos'?'?next=pos':''))
const errorText=(e:unknown)=>e instanceof Error?e.message:'Please try again.'
let csrf=''
async function request(body:object){
 const res=await fetch('/api/billingsys',{method:'POST',headers:{'Content-Type':'application/json',...(csrf?{'X-Billing-CSRF':csrf}:{})},body:JSON.stringify({...body,channel:'email',product:desk?'desk':'billing'}),signal:AbortSignal.timeout(25000)})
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
type ChallengeService={
 render:(node:HTMLElement,options:object)=>string
 remove:(id:string)=>void
}
declare global {interface Window {turnstile?:ChallengeService}}
export function SecurityCheck({siteKey,complete}:{siteKey:string,complete:(token:string)=>void}){
 const element=useRef<HTMLDivElement>(null)
 const [failed,setFailed]=useState(false)
 useEffect(()=>{
   if(!siteKey)return
   let widget:string|undefined
   const script=document.createElement('script')
   const retry=()=>{complete('');setFailed(true)}
   const mount=()=>{
     if(!element.current||!window.turnstile)return retry()
     widget=window.turnstile.render(element.current,{sitekey:siteKey,action:challengeAction(desk?'desk':'billing',location.pathname==='/support'?'portal':forgot?'recover':'login'),size:'flexible',
       callback:(value:string)=>{setFailed(false);complete(value)},'expired-callback':()=>complete(''),'error-callback':retry})
   }
   if(window.turnstile)mount()
   else{
     script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
     script.onload=mount
     script.onerror=retry
     document.head.appendChild(script)
   }
   return ()=>{script.onload=script.onerror=null;script.remove();if(widget)window.turnstile?.remove(widget)}
 },[siteKey,complete])
 if(!siteKey&&previewHost)return <small role="status">Preview sign-in is paused until the test database and verification service are connected. <a href={desk?'/desk/preview':'/admin/preview'}>Explore the demo</a></small>
 return <><div ref={element}/>{(failed||!siteKey)&&<small role="alert">Security check unavailable. Refresh or try again later.</small>}</>
}
function Email(){
 const [busy,wait]=useState(!!code),[error,warn]=useState(failed?'Sign-in expired or cancelled. Please try again.':''),[sent,done]=useState(false)
 const [step,setStep]=useState<{setup?:string}>()
 const [siteKey,setKey]=useState<string>(),[consent,agree]=useState(false),[captcha,setToken]=useState('')
 const [guard,ask]=useState(!owner),[attempt,reset]=useState(0)
 function retry(){setToken('');reset(v=>v+1)}
 const [googleOrigin,setGoogleOrigin]=useState<string|null>(),[show,toggle]=useState(false)
 const [refresh,checkAgain]=useState(0)
 const ready=!!googleOrigin&&!!siteKey
 const verified=consent&&!!captcha
 function reloadProviders(){
   setGoogleOrigin(undefined);setKey(undefined);retry();checkAgain(n=>n+1)
 }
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
 },[])
 useEffect(()=>{
   if(owner||sent)return
   let current=true
   request({action:'providers'}).then(r=>{
     if(!current)return
     setGoogleOrigin(r.google===true&&typeof r.googleOrigin==='string'?r.googleOrigin:null)
     setKey(r.siteKey||'')
   }).catch(()=>{if(current){setGoogleOrigin(null);setKey('')}})
   return ()=>{current=false}
 },[refresh,sent])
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
   e.preventDefault();if(busy||(!owner&&!verified))return
   wait(true);warn('');done(false)
   try{
     const data=new FormData(e.currentTarget)
     if(step){
       await request({action:'factor',code:data.get('code')})
       csrf=''
       location.replace('/admin/platform')
       return
     }
     const result=await request({...(guard&&{consent,captcha}),email:data.get('email'),...(signup&&{name:data.get('name')}),...(!owner&&{password:data.get('password')}),action:owner?'link':signup?'signup':'login'})
     if(result.needsConsent){ask(true);warn('Please review the privacy notice and complete the security check to finish signup.');return}
     if(owner||signup)done(true)
     else signedIn()
   }catch(e){warn(errorText(e));retry()}finally{wait(false)}
 }
 async function openGoogle(){
   if(busy)return
   if(!ready||!guard||!verified)return
   wait(true);warn('')
   try{
     const {url}=await request({action:'google',consent,captcha})
     const target=new URL(url)
     if(target.protocol!=='https:'||target.origin!==googleOrigin||target.username||target.password||
        target.pathname!=='/auth/v1/authorize'||target.searchParams.get('provider')!=='google'||
        target.searchParams.get('redirect_to')!==location.origin+emailUrl)
       throw Error('Could not confirm the Google sign-in destination. Please try again.')
     location.assign(target.href)
   }catch(e){warn(errorText(e));retry();wait(false)}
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
 return <main className={owner?'access':'entry'}>
  {!owner&&<Intro desk={desk} signup={signup}/>}
  <section className="authPanel">
   {owner&&<div className="deskSecure"><ShieldCheck/>Private access</div>}
   <h1>{sent?'Check your inbox':owner?'Platform admin':signup?'Try '+product+' for free':'Log in to '+product}</h1>
   <p>{owner?(sent?'Open your email link here, then use your authenticator.':'Use your administrator email and authenticator.'):sent?'If eligible, use the verification link in this browser. Already registered? Log in below.':signup?desk?'Verify your work email to join a team, or start your own 7-day trial.':'Seven days free. No card or automatic renewal.':desk?'Use the email your workspace administrator added, or sign in as the owner.':'Welcome back. Continue to your workspace.'}</p>
  {guard&&!sent&&<div className="registrationCheck">
    <label><input type="checkbox" checked={consent} onChange={e=>agree(e.target.checked)}/>
      <span>I agree to the use of my email and account details to verify my identity and run my workspace as described in the <a href="/help.html#privacy" target="_blank" rel="noopener">privacy notice</a>.</span></label>
    {siteKey===undefined?<small>Loading security check…</small>:<SecurityCheck key={attempt} siteKey={siteKey} complete={setToken}/>}
  </div>}
  {!owner&&!sent&&<div className="oauthChoice">
    <button type="button" className="googleAuth" aria-describedby="googleHint" disabled={busy||!ready||!verified} onClick={openGoogle}>
    <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/><path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.16v2.84A11 11 0 0 0 12 23Z"/><path fill="#fbbc05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.16a11 11 0 0 0 0 9.9Z"/><path fill="#ea4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.54 10.54 0 0 0 12 1a11 11 0 0 0-9.84 6.05l3.68 2.84C6.71 7.29 9.14 5.36 12 5.36Z"/></svg>
    Continue with Google</button>
    <div id="googleHint" role="status">
      {googleOrigin===undefined?'Checking Google sign-in…':!ready?
        <>{siteKey?'Google sign-in is currently unavailable.':'Waiting for sign-in verification.'} <button type="button" disabled={busy} className="retryProvider" onClick={reloadProviders}>Retry</button></>:
        !consent?'Accept the privacy notice above to continue.':!captcha?'Complete the security check above.':desk?'Use the Google account associated with your Desk.':'Use your Google account to continue.'}
    </div>
    <div className="authDivider">or use email</div></div>}
  {!sent&&<form method="post" onSubmit={submit}>
   {signup&&<label>Your name<input name="name" autoComplete="name" maxLength={80} required/></label>}
   <label>Email address<input autoComplete="username" name="email" type="email" maxLength={254} required/></label>
   {!owner&&<><div className="passwordField">
     <label>Password<input type={show?'text':'password'} name="password" autoComplete={signup?'new-password':'current-password'} minLength={signup?12:1} maxLength={signup?72:256} required/></label>
     <button type="button" className="bare" aria-label={show?'Hide password':'Show password'} onClick={()=>toggle(!show)}>{show?<EyeOff/>:<Eye/>}</button>
   </div>{signup&&<small>Use at least 12 characters. We’ll email you a verification link.</small>}</>}
   {!owner&&!signup&&<a href={emailUrl+'?forgot=1'}>Forgot password?</a>}
   {error&&<div role="alert">{error}</div>}
   <button className="primary" disabled={busy||(guard&&(!consent||!captcha))}>{busy?'Please wait…':owner?'Send sign-in link':signup?'Create account':'Log in'}<ArrowRight/></button>
  </form>}
  {sent&&(owner?<div role="status" className="success">Sign-in link sent.</div>:<button className="link" onClick={()=>{retry();done(false)}}>Try another email</button>)}
  <div className="authSwitch">{owner?<a href={emailUrl}>Merchant login</a>:signup?<>Already have an account? <a href={emailUrl}>Log in</a></>:<>New to {product}? <a href={createUrl}>Create account</a></>}</div>
  <div className="support">{desk&&<><a href="/employees.html">Use a staff username</a> · <a href="/desk/preview">Try demo</a> · </>}<a href="/help.html">Need help?</a></div></section>
  <div className="legal"><a href="/help.html#privacy">Privacy</a> · <a href="/help.html#terms">Terms</a></div></main>
}
export function Managed(){
 const [account,identify]=useState({email:'',name:''})
 const [kind,set]=useState(''),[error,warn]=useState('')
 const [plan,setPlan]=useState<Plan>()
 const login=owner||merchantLogin||sample||location.pathname==='/support'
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
 if(location.pathname==='/support')return <Portal api={request} Check={SecurityCheck}/>
 if(sample)return <Desk demo email="demo@example.invalid" api={request} logout={()=>location.assign('/brightdesk')}/>
 if((forgot||recovery)&&merchantLogin)return <Recovery api={request} Check={SecurityCheck} link={emailUrl} code={code} reset={recovery}/>
 if(login)return <Email/>
 if(!kind)return <main className="operator">{error||'Opening '+product+'…'} {error&&<button onClick={()=>location.reload()}>Retry</button>}</main>
 if(desk)return <Workspaces api={request} email={account.email} logout={logout}>{workspace=>
   <Desk api={request} email={account.email} logout={logout} workspace={workspace} plan={workspace?undefined:plan}/>}
 </Workspaces>
 if((plan as any)?.unstarted)return <Setup api={request} desk={false} email={account.email} done={()=>location.reload()} start/>
 if(platform)return <Platform api={request} logout={logout}/>
 return <PlanContext.Provider value={{plan,api:request,update:setPlan,testing:kind==='test'}}>
   {plan&&!plan.active?<main className="operator"><div className="spread"><h1>Bright Billing</h1><button onClick={logout}>Log out</button></div><PlanPanel/></main>
     :<Admin account={account} preview={false} testing={kind==='test'} api={request} logout={logout}/>}
 </PlanContext.Provider>
}
