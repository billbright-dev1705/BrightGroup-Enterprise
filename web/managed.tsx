import {useEffect,useState,type FormEvent} from 'react'
import {Admin} from './admin'
import {ArrowRight,RefreshCw,Plus,Eye,EyeOff} from 'lucide-react'

const platform=location.pathname==='/admin/platform'
const owner=location.pathname==='/billingsys/owner'
const emailUrl='/billingsys/email', ownerUrl='/billingsys/owner'
const token=owner?new URLSearchParams(location.hash.slice(1)).get('access_token'):null
const signup=location.pathname==='/billingsys/create'
const merchantLogin=signup||location.pathname===emailUrl||location.pathname==='/billingsys'
const params=new URLSearchParams(location.search)
const code=location.pathname===emailUrl?params.get('code'):null
const failed=(owner||merchantLogin)&&(location.hash.includes('error=')||params.has('error'))
if((owner||merchantLogin)&&(location.search||location.hash))history.replaceState(null,'',location.pathname)
const errorText=(e:unknown)=>e instanceof Error?e.message:'Please try again.'
async function request(body:object){
 const res=await fetch('/api/billingsys',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,channel:'email'}),signal:AbortSignal.timeout(25000)})
 if(res.status===401&&!owner&&!merchantLogin)location.replace(platform?ownerUrl:emailUrl)
 const data=await res.json()
 if(!res.ok)throw Object.assign(Error(data.error||'Could not complete this action.'),{status:res.status})
 return data
}
async function logout(){
 try{await request({action:'logout'});location.replace(platform?ownerUrl:emailUrl)}
 catch{window.alert('Sign-out failed. Please reconnect and try again.')}
}
function Email(){
 const [busy,wait]=useState(!!token||!!code),[error,warn]=useState(failed?'Sign-in expired or cancelled. Please try again.':''),[sent,done]=useState(false)
 const [google,enableGoogle]=useState(false),[show,toggle]=useState(false)
 useEffect(()=>{
   if(token||code)request(owner?{action:'owner',accessToken:token}:{action:'exchange',code})
     .then(()=>location.replace(owner?'/admin/platform':'/admin/managed'))
     .catch(e=>{warn(errorText(e));wait(false)})
   if(!owner)request({action:'providers'}).then(r=>enableGoogle(r.google===true)).catch(()=>{})
 },[])
 async function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault();if(busy)return
   wait(true);warn('');done(false)
   try{
     const data=new FormData(e.currentTarget)
     await request({email:data.get('email'),...(!owner&&{password:data.get('password')}),action:owner?'link':signup?'signup':'login'})
     if(owner||signup)done(true)
     else location.replace('/admin/managed')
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
 return <main className="access">
  <a className="wordmark" href="/brightbilling"><img src="/assets/brand-icon.webp" alt=""/>Bright Billing</a>
  <section className="authPanel">
  <h1>{owner?'Bright Group administration':sent?'Check your inbox':signup?'Create your account':'Log in to Bright Billing'}</h1>
  <p>{owner?'Use your authorized owner email to receive a secure sign-in link.':sent?'Open the verification link in the same browser to finish signing up. If you already have an account, log in instead.':signup?'Create a merchant account to start your own shop.':'Access your products, orders and sales.'}</p>
  {google&&!sent&&<><button className="googleAuth" disabled={busy} onClick={openGoogle}>
    <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/><path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.16v2.84A11 11 0 0 0 12 23Z"/><path fill="#fbbc05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.16a11 11 0 0 0 0 9.9Z"/><path fill="#ea4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.54 10.54 0 0 0 12 1a11 11 0 0 0-9.84 6.05l3.68 2.84C6.71 7.29 9.14 5.36 12 5.36Z"/></svg>
    Continue with Google</button><div className="authDivider">or use email</div></>}
  {!sent&&<form method="post" onSubmit={submit}>
   <label>Email address<input autoComplete="username" name="email" type="email" maxLength={254} required/></label>
   {!owner&&<><div className="passwordField">
     <label>Password<input type={show?'text':'password'} name="password" autoComplete={signup?'new-password':'current-password'} minLength={signup?12:1} maxLength={signup?128:256} required/></label>
     <button type="button" className="bare" aria-label={show?'Hide password':'Show password'} onClick={()=>toggle(!show)}>{show?<EyeOff/>:<Eye/>}</button>
   </div>{signup&&<small>Use at least 12 characters. We’ll email you a verification link.</small>}</>}
   {error&&<div role="alert">{error}</div>}
   <button className="primary" disabled={busy}>{busy?'Please wait…':owner?'Send sign-in link':signup?'Create account':'Log in'}<ArrowRight/></button>
  </form>}
  {sent&&(owner?<div role="status" className="success">If authorized, check your inbox and open the link on this device.</div>:<button className="link" onClick={()=>done(false)}>Try another email</button>)}
  <div className="authSwitch">{owner?<a href={emailUrl}>Merchant login</a>:signup?<>Already have an account? <a href={emailUrl}>Log in</a></>:<>New to Bright Billing? <a href="/billingsys/create">Create account</a></>}</div>
  <div className="support"><a href="/help.html">Need help?</a></div></section>
  <div className="legal"><a href="/help.html#privacy">Privacy</a> · <a href="/help.html#terms">Terms</a></div></main>
}
type Overview={joined:number,logged:number,today:number,tests:number,recent:{label:string,kind:string,joined:string,logins:number,last_login:string|null}[]}
const date=(s:string)=>new Date(s).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})
function Platform(){
 const [data,set]=useState<Overview>(),[error,warn]=useState(''),[message,say]=useState(''),[busy,wait]=useState(false),[open,toggle]=useState(false)
 async function load(){
   warn('');wait(true)
   try{set(await request({action:'overview'}))}catch(e){warn(errorText(e))}finally{wait(false)}
 }
 useEffect(()=>{void load()},[])
 async function add(e:FormEvent<HTMLFormElement>){
   e.preventDefault();if(busy)return
   const fields=new FormData(e.currentTarget)
   wait(true);warn('');say('')
   try{
     await request({action:'register',email:fields.get('email'),password:fields.get('password')})
     say('Merchant created. Share access privately. No email was sent.');toggle(false);await load()
   }catch(e){warn(errorText(e))}finally{wait(false)}
 }
 return <main className="operator"><div className="spread"><b>Bright Group / BillingSys</b><button onClick={logout}>Log out</button></div>
 <div className="spread heading"><h1>Platform accounts</h1><div className="tools">
 <button disabled={busy} onClick={load}><RefreshCw/>Refresh</button>
 <button disabled={busy||!data} className="primary" onClick={()=>{toggle(!open);warn('');say('')}}><Plus/>{open?'Cancel':'Create user'}</button></div></div>
 {error&&<div role="alert">{error}</div>}{message&&<div role="status" className="success">{message}</div>}
 {open&&<form method="post" className="panel form" onSubmit={add}><h2>New merchant</h2>
 <div className="two"><label>Merchant email<input type="email" maxLength={254} name="email" autoComplete="off" required/></label>
 <label>Password<input type="password" minLength={12} maxLength={128} name="password" autoComplete="new-password" required/></label></div>
 <small>Confirm the merchant’s identity first. Use at least 12 characters. This creates a separate, empty shop with no platform permissions.</small>
 <button className="primary" disabled={busy}>Create merchant</button></form>}
 {data&&<><div className="metrics">{[['Joined',data.joined],['Ever signed in',data.logged],['Signed in today',data.today]].map(([k,n])=><div className="metric" key={k}><p>{k}</p><strong>{n}</strong></div>)}</div>
 <p>Unique merchant accounts · India time · {data.tests} test account(s) excluded from totals</p>
 <section className="panel"><h2>Latest 100 accounts</h2>
 {data.recent.map(row=><div className="record" key={row.label+row.joined}><div><b>{row.label}</b><small>{row.kind} · Joined {date(row.joined)}</small></div>
 <div>{row.logins} sign-ins<small>{row.last_login?'Last '+date(row.last_login):'No sign-ins yet'}</small></div></div>)}
 {!data.recent.length&&<p>No accounts created yet.</p>}</section></>}</main>
}
export function Managed(){
 const [account,identify]=useState({email:'',name:''})
 const [kind,set]=useState(''),[error,warn]=useState('')
 const login=owner||merchantLogin
 useEffect(()=>{
   if(login)return
   const fresh=(e:PageTransitionEvent)=>{if(e.persisted)location.reload()}
   window.addEventListener('pageshow',fresh)
   request({action:'session'}).then(result=>{
     if(platform!==(result.kind==='operator'))location.replace(platform?ownerUrl:emailUrl)
     else {identify({email:result.email||'',name:result.name||''});set(result.kind)}
   }).catch(e=>warn(errorText(e)))
   return ()=>window.removeEventListener('pageshow',fresh)
 },[])
 if(login)return <Email/>
 if(!kind)return <main className="operator">{error||'Opening BillingSys…'} {error&&<button onClick={()=>location.reload()}>Retry</button>}</main>
 return platform?<Platform/>:<Admin account={account} preview={false} testing={kind==='test'} api={request} logout={logout}/>
}
