import {createContext,useContext,useState,useEffect,useRef} from 'react'
import {createPortal} from 'react-dom'
import {ArrowRight,CheckCircle2,Clock3,Copy,LockKeyhole,RefreshCw,ShieldCheck,X} from 'lucide-react'

type Order={id:string,months:number,amount:number,status:string,utr?:string,until?:string,created:string}
export type Plan={active:boolean,trialEnd:string,until?:string,orders:Order[],account?:{vpa:string,payee:string},intent?:string,qr?:string}
type Context={plan?:Plan,testing:boolean,api:(body:object)=>Promise<Plan>,update:(p:Plan)=>void}
export const PlanContext=createContext<Context|null>(null)
const price=(paise:number)=>'₹'+(paise/100).toLocaleString('en-IN')
const date=(s:string)=>new Date(s).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST'
function details(ctx:Context|null){
 const p=ctx?.plan
 if(ctx?.testing)return ['Pro · Test account','Full merchant access in an isolated store. No subscription charges.']
 if(!p)return ['7-day free trial','Your trial starts when you finish setting up a verified account.']
 if(!p.active)return ['Access expired',p.until?'Choose Plus to reopen your store.':p.orders.some(o=>o.status==='Pending')?'Automatic deletion is paused during bank review.':'Choose Plus before '+date(new Date(Date.parse(p.trialEnd)+864000000).toISOString())+' to avoid permanent deletion of your account and store data.']
 if(p.until)return ['Plus · Active','Access until '+date(p.until)]
 return ['7-day free trial','Trial ends '+date(p.trialEnd)+'. Never-paid accounts are deleted 10 days after lock unless a payment is awaiting review.']
}
export function PlanSummary({open}:{open?:()=>void}){
 const ctx=useContext(PlanContext),[name,text]=details(ctx)
 return <div className="plusSummary"><ShieldCheck/><div><b>{name}</b><small>{text}</small></div>
  {open&&<button type="button" onClick={open}>View plan</button>}</div>
}
function Checkout({plan,order,busy,close,run,error}:{plan:Plan,order:Order,busy:boolean,close:()=>void,run:(action:string,params:object)=>Promise<void>,error:string}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [copied,mark]=useState(''),[utr,type]=useState('')
 useEffect(()=>{dialog.current?.showModal()},[])
 const acct=plan.account
 return createPortal(<dialog ref={dialog} className="plusCheckout" aria-label="Plus checkout" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
  <div className="plusGrid">
   <div className="plusInvoice">
    <div className="tools"><img src="/assets/elloling-el.svg" width="28" alt="Elloling"/>Bright Billing</div>
    <small>Amount to pay</small><strong>{price(order.amount)}</strong>
    <p>Plus · {order.months===6?'6 months':'1 month'}</p>
    {order.months===6&&<p>Includes ₹600 off</p>}
    <hr/><p>Order #{order.id.slice(0,8).toUpperCase()}</p><p>One-time payment</p>
    <p>Bank verification is required before Plus starts. Any remaining trial or paid time carries over.</p>
   </div>
   <div className="plusPay">
    <div className="spread"><h2>Pay by UPI</h2><button className="bare" disabled={busy} aria-label="Close checkout" onClick={close}><X/></button></div>
    {acct&&plan.intent?<>{plan.qr&&<img className="plusQR" alt={'Scan to pay '+price(order.amount)+' by UPI'} src={plan.qr}/>}
     <b>{acct.payee}</b>
     <button className="bare" onClick={async()=>{try{await navigator.clipboard.writeText(acct.vpa);mark('Copied')}catch{mark('Select the UPI ID to copy it.')}}}>{acct.vpa}<Copy/></button>
     {copied&&<small role="status">{copied}</small>}
     <a href={plan.intent} className="plusCTA">Open UPI app <ArrowRight/></a>
     <small>Check the recipient and amount in your app. Only enter your PIN inside the UPI app.</small>
     <form onSubmit={e=>{e.preventDefault();e.stopPropagation();void run('submit',{id:order.id,utr})}}>
      <label>Already paid? Enter your UPI reference<input value={utr} inputMode="numeric" pattern="[0-9]{12}" required placeholder="12-digit UTR" maxLength={12} onChange={e=>type(e.target.value.trim())}/></label>
      <button className="primary" disabled={busy||!/^\d{12}$/.test(utr)}>Submit for verification</button>
     </form></>:<p>Payment details unavailable. Close and refresh before paying.</p>}
     {error&&<div role="alert">{error}</div>}
     <button className="bare" disabled={busy} onClick={()=>{if(window.confirm('Cancel this unpaid order? If you already paid, submit the reference instead.'))void run('cancel',{id:order.id})}}>Cancel unpaid order</button>
   </div>
  </div>
 </dialog>,document.body)
}

export function PlanPanel({billing=false}:{billing?:boolean}){
 const ctx=useContext(PlanContext),plan=ctx?.plan
 const [months,choose]=useState(1),[busy,wait]=useState(false),[error,warn]=useState(''),[show,display]=useState(false)
 const order=plan?.orders.find(o=>['Open','Pending'].includes(o.status))
 async function run(action:string,params:object={}){
  if(!ctx||busy)return
  wait(true);warn('')
  try{
   const result=await ctx.api({action,...params})
   ctx.update(result)
   display(action==='open'&&result.orders.some(o=>o.status==='Open'))
  }catch(e){warn(e instanceof Error?e.message:'Please try again.')}finally{wait(false)}
 }
 return <div className="plusWrap">
  <PlanSummary/>
  {plan&&<div className="spread"><small>One plan covers every store on this account.</small><button type="button" className="bare" disabled={busy} onClick={()=>run('plan')}><RefreshCw/>Refresh</button></div>}
  {order?.status==='Pending'&&<div className="plusNotice" role="status"><Clock3/><div><b>Pending bank verification · {price(order.amount)}</b><p>Reference {order.utr}. Please don’t pay again. Refresh after approval.</p></div></div>}
  {plan?.orders[0]?.status==='Rejected'&&<div className="notice">We couldn’t match your payment. Contact support with your reference before paying again.</div>}
  {error&&!show&&<div role="alert">{error}</div>}
  {!billing&&<><section className="plusCard"><div className="spread"><h2>Plus</h2><small>One-time payment</small></div>
   <p>Billing, inventory, transfers, customers and sales reports.</p>
   <div className="plusChoices">{[1,6].map(n=><button key={n} type="button" aria-pressed={(order?.months||months)===n} disabled={!!order} onClick={()=>choose(n)}>
    <span>{n===1?'Monthly':'6 months'} {(order?.months||months)===n&&<CheckCircle2/>}</span><strong>{n===1?'₹399':'₹1,794'}</strong>
    <small>{n===1?'₹399 per month':'₹299 per month'}</small>{n===6&&<b>Save ₹600</b>}
   </button>)}</div>
   {plan?<button type="button" className="plusCTA" disabled={busy||order?.status==='Pending'} onClick={()=>{if(order){warn('');display(true)}else void run('open',{months})}}>
     {busy?'Please wait…':order?.status==='Pending'?'Awaiting approval':order?'Resume checkout · '+price(order.amount):'Continue to pay · '+(months===1?'₹399':'₹1,794')}<ArrowRight/></button>:
     ctx?.testing?<small>Pro includes all Plus features. Checkout is disabled for test accounts.</small>:<a className="plusCTA" href="/billingsys/create">Start free trial <ArrowRight/></a>}
   <small>No automatic renewal. Payment is confirmed manually after bank verification.</small>
  </section>
  <section className="plusSummary"><LockKeyhole/><div><b>Pro {ctx?.testing?'· Active':'· Locked'}</b><small>Customer upgrades are locked through 31 March 2027.</small></div></section></>}
  {(billing||!!plan?.orders.length)&&<section className="plusCard"><h2>Recent payments</h2>
   {plan?.orders.length?plan.orders.map(o=><div className="plusRecord" key={o.id}><span><b>Plus · {o.months} {o.months===1?'month':'months'}</b><small>{date(o.created)} · #{o.id.slice(0,8)}</small></span><span>{price(o.amount)}<small>{o.status}</small></span></div>):<p>No payments yet.</p>}</section>}
  {plan&&show&&order?.status==='Open'&&<Checkout plan={plan} order={order} close={()=>{display(false);warn('')}} busy={busy} run={run} error={error}/>}
 </div>
}
