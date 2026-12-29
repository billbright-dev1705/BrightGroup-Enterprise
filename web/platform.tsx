import {ActivityPanel,type Activity} from './activity'
import {useState,useEffect,useRef,type FormEvent} from 'react'
import {LayoutDashboard,Building2,Wallet,ReceiptText,LogOut,ShieldCheck,RefreshCw,Plus,Search,X,ArrowUpRight,ChevronRight,ChevronLeft,CalendarDays,CheckCircle2,Clock3} from 'lucide-react'

const tabs=['Overview','Companies','Subscriptions','Revenue'] as const
type Page=typeof tabs[number]
const icons=[LayoutDashboard,Building2,ReceiptText,Wallet]
const states=['Paid','Unpaid','Unrecorded'] as const
type Status=typeof states[number]
type Company={access?:string,until?:string,actor:string,label:string,company:string|null,enabled:boolean,joined:string,logins:number,last_login:string|null}
type Entry={actor:string,month:string,status:Status,amount:number,revision:number}
type Payment={id:string,actor:string,amount:number,months:number,submitted:string,reviewed?:string,utr:string,status:string,until?:string}
type Desk={activity?:Activity,payments?:Payment[],month:string,companies:Company[],records:Entry[]}
type Row=Company&{entry:Entry}
type Props={api:(body:object)=>Promise<any>,logout:()=>void}
const currency=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2})
const money=(amount:number)=>currency.format(amount/100)
const day=(s:string)=>new Date(Date.parse(s)+19800000).toISOString().slice(0,10)
const stamp=(s:string,time=false)=>new Date(s).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:time?'short':undefined,timeZone:'Asia/Kolkata'})
const monthName=(m:string,short=false)=>new Date(m+'-01T00:00:00Z').toLocaleString('en-IN',{month:short?'short':'long',year:short?undefined:'numeric',timeZone:'Asia/Kolkata'})
function offset(m:string,n:number){
 const d=new Date(m+'-01T00:00:00Z')
 d.setUTCMonth(d.getUTCMonth()+n)
 return d.toISOString().slice(0,7)
}
const sum=(records:Entry[],status:Status)=>records.reduce((n,r)=>r.status===status?n+r.amount:n,0)
const message=(e:unknown)=>e instanceof Error?e.message:'Please try again.'
function title(c:Company){return c.company&&c.company!=='My Store'?c.company:c.label.split('@')[0]}
function Modal({close,busy,children,label}:{close:()=>void,busy:boolean,children:React.ReactNode,label:string}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{ref.current?.showModal()},[])
 return <dialog ref={ref} className="deskModal" aria-label={label} onCancel={e=>{e.preventDefault();if(!busy)close()}}>
   <div className="spread"><h2>{label}</h2><button className="bare" aria-label="Close" disabled={busy} onClick={close}><X/></button></div>{children}
 </dialog>
}

export function Platform({api,logout}:Props){
 const [data,set]=useState<Desk>(),[busy,wait]=useState(false),[error,warn]=useState(''),[notice,say]=useState('')
 const [view,show]=useState<Page>('Overview'),[month,select]=useState(''),[filter,choose]=useState<Status|'All'>('All')
 const [search,find]=useState(''),[page,turn]=useState(0),[edit,open]=useState<Row|'new'|null>(null)
 const [review,inspect]=useState<Payment|null>(null)
 const [signups,joinedOnly]=useState(false)
 function go(next:Page,choice:Status|'All'='All',joined=false){
   show(next);choose(choice);turn(0);find('');joinedOnly(joined);say('')
 }
 async function load(){
   warn('');wait(true)
   try{
     const result:Desk=await api({action:'overview'})
     set(result);select(m=>m||result.month);turn(0)
   }catch(e){warn(message(e))}finally{wait(false)}
 }
 useEffect(()=>{void load()},[])
 function modal(row:Row|'new'|null){
   warn('');say('');open(row)

 }
 async function save(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   if(!edit||busy)return
   const fields=new FormData(e.currentTarget)
   wait(true);warn('')
   try{
     if(edit==='new'){
       await api({action:'register',email:fields.get('email'),password:fields.get('password')})
       open(null);go('Companies');select(data!.month);say('Merchant created. Share access privately. No email was sent.')
       await load()
     }
   }catch(e){warn(message(e))}finally{wait(false)}
 }
 async function decide(action:'approve'|'reject',fields?:FormData){
   if(!review||busy)return
   if(action==='reject'&&!window.confirm('Reject this reference? The merchant will see a rejection and access will stay unchanged.'))return
   wait(true);warn('')
   try{
     const result=await api({action,id:review.id,...(fields?{confirmed:fields.has('confirmed'),utr:fields.get('utr'),matched:Math.round(Number(fields.get('amount'))*100)}:{})})
     set(result);inspect(null);turn(0);select(result.month);say(action==='approve'?'Bank credit verified. Plus access updated.':'Payment rejected. Access unchanged.')
   }catch(e){warn(message(e))}finally{wait(false)}
 }
 const rail=<aside className="deskRail">
   <div className="deskBrand"><img src="/assets/elloling-el.svg" alt=""/>Elloling</div>
   <small>Platform admin</small>
   <nav aria-label="Platform">{tabs.map((t,i)=>{const Icon=icons[i];return <button key={t} aria-current={view===t?'page':undefined} onClick={()=>go(t)}><Icon/>{t}</button>})}</nav>
   <div className="deskIdentity"><ShieldCheck/>Administrator</div><button onClick={logout}><LogOut/>Log out</button>
 </aside>
 if(!data||!month)return <div className="platformDesk">{rail}<main>{error?<><p role="alert">{error}</p><button onClick={load}>Retry</button></>:<p role="status">Loading companies…</p>}</main></div>
 const queue=(data.payments||[]).filter(p=>p.status==='Pending')
 const overview=view==='Overview',revenue=view==='Revenue'
 const inMonth=(c:Company)=>day(c.joined).startsWith(month)
 const entries=data.records.filter(r=>r.month===month)
 const lookup=new Map(entries.map(r=>[r.actor,r]))
 const rows:Row[]=data.companies.filter(c=>day(c.joined).slice(0,7)<=month).map(c=>({...c,entry:lookup.get(c.actor)??{actor:c.actor,month,status:'Unrecorded',amount:0,revision:0}}))
 const count=(s:Status)=>rows.filter(r=>r.entry.status===s).length
 const paid=count('Paid'),due=count('Unpaid'),income=sum(entries,'Paid')
 const list=rows.filter(r=>(!signups||inMonth(r))&&(filter==='All'||filter===r.entry.status)&&(!revenue||r.entry.status==='Paid')&&
   (title(r)+' '+r.label).toLowerCase().includes(search.trim().toLowerCase()))
 const size=overview?6:12
 const months=Array.from({length:6},(_,i)=>offset(month,i-5))
 const series=months.map(m=>revenue?sum(data.records.filter(r=>r.month===m),'Paid'):data.companies.filter(c=>day(c.joined).startsWith(m)).length)
 const peak=Math.max(1,...series)
 const start=data.companies.reduce((v,c)=>v<day(c.joined).slice(0,7)?v:day(c.joined).slice(0,7),data.month)
 const today=day(new Date().toISOString())
 const newCount=rows.filter(inMonth).length
 const cards=[
   {name:'Companies',value:rows.length,detail:newCount+(newCount===1?' new signup':' new signups'),icon:Building2,click:()=>go('Companies')},
   {name:'Revenue',value:money(income),detail:'Subscriptions received',icon:Wallet,click:()=>go('Revenue')},
   {name:'Paid',value:paid,detail:'Paid subscriptions',icon:CheckCircle2,click:()=>go('Subscriptions','Paid')},
   {name:'Unpaid',value:due,detail:'Expired subscriptions',icon:Clock3,click:()=>go('Subscriptions','Unpaid')}
 ]
 return <div className="platformDesk">{rail}<main>
  <div className="deskHead"><div><small>Elloling / Platform</small><h1>{overview?'Platform overview':view}</h1></div>
    <div className="tools">
     <div className="deskPeriod"><button className="bare" disabled={month<=start} aria-label="Previous month" onClick={()=>{select(offset(month,-1));turn(0);say('')}}><ChevronLeft/></button>
      <CalendarDays/>{monthName(month)}<button className="bare" disabled={month>=data.month} aria-label="Next month" onClick={()=>{select(offset(month,1));turn(0);say('')}}><ChevronRight/></button></div>
     <button disabled={busy} aria-label="Refresh" title="Refresh" onClick={()=>{say('');void load()}}><RefreshCw/></button>
     <button className="primary" disabled={busy} onClick={()=>modal('new')}><Plus/>Create user</button>
    </div>
  </div>
  {error&&!edit&&!review&&<div role="alert">{error}</div>}{notice&&<div className="success" role="status">{notice}</div>}
  {overview&&data.activity&&<ActivityPanel activity={data.activity} companies={data.companies}/>}
  <h2 className="billingPeriod">Bright Billing · {monthName(month)}</h2>
  <section className="deskStats" aria-label="Monthly overview">{cards.map(({name,value,detail,icon:Icon,click})=>
    <button key={name} onClick={click}><span><Icon/>{name}<ArrowUpRight/></span><strong>{value}</strong><small>{detail}</small></button>)}</section>
  {(overview||view==='Subscriptions')&&(queue.length>0||view==='Subscriptions')&&<section className="deskBox plusReview">
    <h2>UPI verification <small>{queue.length} pending</small></h2>
    {!queue.length&&<p>No payments waiting for review.</p>}
    {queue.map(p=><div className="plusRecord" key={p.id}><span><b>{data.companies.find(c=>c.actor===p.actor)?.label}</b><small>#{p.id.slice(0,8)} · {stamp(p.submitted,true)}</small></span>
      <span>{money(p.amount)} · {p.months} mo</span><button onClick={()=>{warn('');say('');inspect(p)}}>Review</button></div>)}
  </section>}
  {review&&<Modal label="Verify bank credit" busy={busy} close={()=>{inspect(null);warn('')}}>
   <form className="form" onSubmit={e=>{e.preventDefault();void decide('approve',new FormData(e.currentTarget))}}>
     <p>{data.companies.find(c=>c.actor===review.actor)?.label}</p>
     <div className="deskFacts"><small>Order</small>#{review.id.slice(0,8).toUpperCase()}<small>Plus</small>{review.months} mo · {money(review.amount)}<small>Claimed UTR</small>{review.utr}<small>Submitted</small>{stamp(review.submitted,true)}</div>
     <p>Check the ICICI statement for this order, payer, reference and amount. An email or screenshot alone is insufficient.</p>
     <label>Bank reference<input name="utr" inputMode="numeric" pattern="[0-9]{12}" required maxLength={12} autoComplete="off"/></label>
     <label>Amount credited (₹)<input name="amount" type="number" min="0.01" step="0.01" required/></label>
     <label className="check"><input type="checkbox" name="confirmed" required/>I matched the bank credit to this order.</label>
     {error&&<div role="alert">{error}</div>}
     <div className="deskActions"><button type="button" disabled={busy} onClick={()=>decide('reject')}>Reject</button><button className="primary" disabled={busy}>Approve & activate Plus</button></div>
   </form>
  </Modal>}
  {(overview||revenue)&&<div className="deskGraphs">
    <section className="deskBox"><div className="spread"><h2>{revenue?'Subscription revenue':'Company signups'}</h2><small>6 months</small></div>
     <div className="deskBars">{series.map((v,i)=><div key={months[i]} title={monthName(months[i])+' · '+(revenue?money(v):v)}>
      <b>{revenue?money(v):v}</b><i style={{height:Math.max(2,v/peak*78)+'px'}}/><small>{monthName(months[i],true)}</small>
     </div>)}</div>
    </section>
    <section className="deskBox"><div className="spread"><h2>Subscription status</h2><small>{rows.length} total</small></div>
     <div className="deskMeter">{states.map(s=><i key={s} className={'desk'+s} style={{flexGrow:count(s)}}/>)}</div>
     {states.map(s=><button className="bare deskLegend" key={s} onClick={()=>go('Subscriptions',s)}><i className={'desk'+s}/>{s}<b>{count(s)}</b><ChevronRight/></button>)}
    </section>
  </div>}
  <section className="deskBox deskList">
    <div className="spread"><h2>{overview?'Latest companies':revenue?'Paid subscriptions':view==='Companies'?'Company directory':'Monthly subscriptions'} <small>{list.length}</small></h2>
     {overview?<button className="bare" onClick={()=>go('Companies')}>View all <ArrowUpRight/></button>:<label className="deskSearch"><Search/><input type="search" aria-label="Search companies" placeholder="Search company or email" value={search} onChange={e=>{find(e.target.value);turn(0)}}/></label>}
    </div>
    {view==='Companies'&&<div className="deskFilters">{['All companies','New signups'].map((v,i)=><button key={v} aria-pressed={signups===!!i} onClick={()=>{joinedOnly(!!i);turn(0)}}>{v}</button>)}<small>{data.companies.filter(c=>c.last_login&&day(c.last_login)===today).length} signed in today</small></div>}
    {view==='Subscriptions'&&<div className="deskFilters">{(['All',...states] as const).map(s=><button key={s} aria-pressed={filter===s} onClick={()=>{choose(s);turn(0)}}>{s} · {s==='All'?rows.length:count(s)}</button>)}</div>}
    {!list.length&&<div className="deskEmpty"><ReceiptText/><h2>{search?'No matching companies':revenue?'No payments recorded':'No companies in this view'}</h2>
     {revenue&&!search&&<button onClick={()=>go('Subscriptions')}>Review subscriptions</button>}</div>}
    {!!list.length&&<><div className="deskRow deskLabels"><span>Company</span><span>Signed up</span><span>Last login</span><span>Subscription</span><span>Amount</span></div>
     {list.slice(page*size,(page+1)*size).map(r=><button className="deskRow" key={r.actor} onClick={()=>modal(r)}>
       <span className="deskName"><i>{title(r).slice(0,2).toUpperCase()}</i><span><b>{title(r)}</b><small>{r.label}</small>{r.access&&<small>{r.access} · {r.until&&stamp(r.until)}</small>}{!r.enabled&&<small>Disabled</small>}</span></span>
       <span>{stamp(r.joined)}</span><span>{r.last_login?stamp(r.last_login):'Never'}<small>{r.logins} sign-ins</small></span>
       <span className={'deskBadge desk'+r.entry.status}>{r.entry.status}</span><b>{r.entry.amount?money(r.entry.amount):'—'}</b><ChevronRight/>
     </button>)}</>}
    {!overview&&list.length>size&&<div className="spread deskPages"><button disabled={!page} onClick={()=>turn(page-1)}>Previous</button>Page {page+1} of {Math.ceil(list.length/size)}<button disabled={(page+1)*size>=list.length} onClick={()=>turn(page+1)}>Next</button></div>}
  </section>
  <p className="deskNote">Revenue counts approved bank credits in the month verified. The current month includes active prepaid subscriptions. Dates use India time.</p>
  {edit&&<Modal label={edit==='new'?'New merchant':'Company details'} close={()=>modal(null)} busy={busy}>
    <form className="form" method="post" onSubmit={save}>
    {edit==='new'?<>
      <label>Merchant email<input type="email" maxLength={254} name="email" autoComplete="off" required/></label>
      <label>Password<input type="password" minLength={12} maxLength={128} name="password" autoComplete="new-password" required/></label>
      <small>Verify the merchant’s identity first. Use at least 12 characters. This creates an empty shop with merchant access only.</small>
    </>:<>
      <div><h2>{title(edit)}</h2><p>{edit.label}</p></div>
      <div className="deskFacts"><small>Joined</small>{stamp(edit.joined,true)}<small>Last login</small>{edit.last_login?stamp(edit.last_login,true):'Never'}<small>Sign-ins</small>{edit.logins}<small>Products added</small>{data.activity?.catalog.find(x=>x.actor===edit.actor)?.products??'—'}<small>Account</small>{edit.enabled?'Enabled':'Disabled'}</div>
      <h2>{edit.access} {edit.until&&'· '+stamp(edit.until,true)}</h2>
      {(data.payments||[]).filter(p=>p.actor===edit.actor).map(p=><div className="plusRecord" key={p.id}><span>{money(p.amount)} · {p.status}<small>UTR {p.utr} · {p.months} mo</small><small>{p.reviewed?'Reviewed '+stamp(p.reviewed,true):'Submitted '+stamp(p.submitted,true)}</small></span><small>{stamp(p.submitted)}</small></div>)}
    </>}
    {error&&<div role="alert">{error}</div>}
    <div className="deskActions"><button type="button" disabled={busy} onClick={()=>modal(null)}>{edit==='new'?'Cancel':'Close details'}</button>{edit==='new'&&<button className="primary" disabled={busy}>Create merchant</button>}</div>
    </form>
  </Modal>}
 </main></div>
}
