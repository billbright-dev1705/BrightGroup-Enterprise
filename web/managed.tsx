import {useEffect,useState,type FormEvent} from 'react'
import {Admin} from './admin'
import {ArrowRight,RefreshCw,Plus} from 'lucide-react'

const platform=location.pathname==='/admin/platform'
const owner=location.pathname==='/billingsys/owner'
const emailUrl='/billingsys/email', ownerUrl='/billingsys/owner'
const token=owner?new URLSearchParams(location.hash.slice(1)).get('access_token'):null
const failed=owner&&location.hash.includes('error=')
if(owner&&location.hash)history.replaceState(null,'',ownerUrl)
const errorText=(e:unknown)=>e instanceof Error?e.message:'Please try again.'
async function request(body:object){
 const res=await fetch('/api/billingsys',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,channel:'email'}),signal:AbortSignal.timeout(25000)})
 if(res.status===401&&!owner&&location.pathname!==emailUrl)location.replace(platform?ownerUrl:emailUrl)
 const data=await res.json()
 if(!res.ok)throw Object.assign(Error(data.error||'Could not complete this action.'),{status:res.status})
 return data
}
async function logout(){
 try{await request({action:'logout'});location.replace(platform?ownerUrl:emailUrl)}
 catch{window.alert('Sign-out failed. Please reconnect and try again.')}
}
function Email(){
 const [busy,wait]=useState(!!token),[error,warn]=useState(failed?'Link expired. Request a new sign-in link.':''),[sent,done]=useState(false)
 useEffect(()=>{
   if(token)request({action:'owner',accessToken:token}).then(()=>location.replace('/admin/platform')).catch(e=>{warn(errorText(e));wait(false)})
 },[])
 async function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault();if(busy)return
   wait(true);warn('');done(false)
   try{
     await request({...Object.fromEntries(new FormData(e.currentTarget)),action:owner?'link':'login'})
     if(owner)done(true)
     else location.replace('/admin/managed')
   }catch(e){warn(errorText(e))}finally{wait(false)}
 }
 return <main className="access">
  <a className="wordmark" href="/brightbilling"><img src="/assets/brand-icon.webp" alt=""/>BillingSys</a>
  <section className="authPanel"><h1>{owner?'Bright Group administration':'Log in to BillingSys'}</h1>
  <p>{owner?'Use your authorized owner email to receive a secure sign-in link.':'Use the email and password provided by your administrator.'}</p>
  <form method="post" onSubmit={submit}>
   <label>Email address<input autoComplete="username" name="email" type="email" maxLength={254} required/></label>
   {!owner&&<label>Password<input type="password" name="password" autoComplete="current-password" maxLength={256} required/></label>}
   {error&&<div role="alert">{error}</div>}{sent&&<div role="status" className="success">If authorized, check your inbox and open the link on this device.</div>}
   <button className="primary" disabled={busy}>{busy?'Please wait…':owner?'Send sign-in link':'Log in'}<ArrowRight/></button>
  </form>
  <div className="authSwitch">{owner?<a href={emailUrl}>Merchant login</a>:<><a href="/billingsys">Phone login</a> · <a href={ownerUrl}>Platform administrator</a></>}</div>
  <div className="support"><a href="/help.html">Need help?</a></div></section>
  <div className="legal"><a href="/help.html#privacy">Privacy</a></div></main>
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
 const [kind,set]=useState(''),[error,warn]=useState('')
 const login=owner||location.pathname===emailUrl
 useEffect(()=>{
   if(login)return
   const fresh=(e:PageTransitionEvent)=>{if(e.persisted)location.reload()}
   window.addEventListener('pageshow',fresh)
   request({action:'session'}).then(result=>{
     if(platform!==(result.kind==='operator'))location.replace(platform?ownerUrl:emailUrl)
     else set(result.kind)
   }).catch(e=>warn(errorText(e)))
   return ()=>window.removeEventListener('pageshow',fresh)
 },[])
 if(login)return <Email/>
 if(!kind)return <main className="operator">{error||'Opening BillingSys…'} {error&&<button onClick={()=>location.reload()}>Retry</button>}</main>
 return platform?<Platform/>:<Admin preview={false} testing={kind==='test'} api={request} logout={logout}/>
}
