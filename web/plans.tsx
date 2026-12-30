import {createContext,useContext,useState} from 'react'
import {ArrowRight,LockKeyhole,RefreshCw,ShieldCheck} from 'lucide-react'

type Order={id:string,months:number,amount:number,status:string,until?:string,created:string}
export type Plan={active:boolean,trialEnd:string,until?:string,orders:Order[],checkout?:boolean,url?:string}
type Context={plan?:Plan,testing:boolean,api:(body:object)=>Promise<Plan>,update:(p:Plan)=>void}
export const PlanContext=createContext<Context|null>(null)
const price=(paise:number)=>'₹'+(paise/100).toLocaleString('en-IN')
const date=(s:string)=>new Date(s).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST'
function details(ctx:Context|null){
 const p=ctx?.plan
 if(ctx?.testing)return ['Pro · Test account','Full merchant access in an isolated store. No subscription charges.']
 if(!p)return ['7-day free trial','Your trial starts when you finish setting up a verified account.']
 if(!p.active)return ['Access expired',p.until?'Choose Plus to reopen your store.':'Choose Plus before '+date(new Date(Date.parse(p.trialEnd)+864000000).toISOString())+' to avoid permanent deletion of your account and store data.']
 if(p.until)return ['Plus · Active','Access until '+date(p.until)]
 return ['7-day free trial','Trial ends '+date(p.trialEnd)+'. Never-paid accounts are deleted 10 days after lock.']
}
export function PlanSummary({open}:{open?:()=>void}){
 const ctx=useContext(PlanContext),[name,text]=details(ctx)
 return <div className="plusSummary"><ShieldCheck/><div><b>{name}</b><small>{text}</small></div>
  {open&&<button type="button" onClick={open}>View plan</button>}</div>
}
export function PlanPanel({billing=false}:{billing?:boolean}){
 const ctx=useContext(PlanContext),plan=ctx?.plan
 const [busy,wait]=useState(false),[error,warn]=useState('')
 async function run(action:'plan'|'checkout'){
   if(!ctx||busy)return
   wait(true);warn('')
   try{
     const result=await ctx.api({action})
     if(action==='plan')ctx.update(result)
     else if(result.url)location.assign(result.url)
     else warn('Unable to open checkout. Try again shortly.')
   }catch(e){warn(e instanceof Error?e.message:'Please try again.')}finally{wait(false)}
 }
 return <div className="plusWrap">
  <PlanSummary/>
  {plan&&<div className="spread"><small>One plan covers every store on this account.</small><button type="button" className="bare" disabled={busy} onClick={()=>run('plan')}><RefreshCw/>Refresh</button></div>}
  {error&&<p role="alert">{error}</p>}
  {!billing&&<><section className="plusCard">
   <div className="spread"><h2>Bright Billing Plus</h2><strong>₹399 / month</strong></div>
   <p>Pay for one month. Any remaining time carries over. No automatic renewal.</p>
   {plan?plan.checkout?<><button className="plusCTA" disabled={busy} onClick={()=>run('checkout')}>{busy?'Please wait…':'Pay ₹399 with Razorpay'}<ArrowRight/></button>
    <small>After payment, refresh your plan to check confirmation. Please don’t pay twice.</small></>:
    <p role="status">Online payments are temporarily paused. <a href="mailto:contact@elloling.com">Contact Elloling</a> for help with access.</p>:
    ctx?.testing?<small>Test accounts are exempt from charges.</small>:<a className="plusCTA" href="/billingsys/create">Create account <ArrowRight/></a>}
  </section>
  <section className="plusSummary"><LockKeyhole/><div><b>Pro {ctx?.testing?'· Active':'· Locked'}</b><small>Customer upgrades are locked through 31 March 2027.</small></div></section></>}
  {(billing||!!plan?.orders.length)&&<section className="plusCard"><h2>Recent payments</h2>
   {plan?.orders.length?plan.orders.map(o=><div className="plusRecord" key={o.id}><span><b>Plus · {o.months} {o.months===1?'month':'months'}</b><small>{date(o.created)} · #{o.id.slice(0,8)}</small></span><span>{price(o.amount)}<small>{o.status}</small></span></div>):<p>No payments yet.</p>}</section>}
 </div>
}
