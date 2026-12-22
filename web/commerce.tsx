import {useState,type ReactNode} from 'react'
import {ArrowUpDown,ArrowRight,ArrowLeftRight,Boxes,Download,Package,Plus,Search,Tag,Truck,X,ChevronRight,ShoppingBag,MapPin,ClipboardCheck,MessageCircle} from 'lucide-react'
import {mainLocation,unitsAt,type State,type Row,type Transfer,type Command,type Receipt} from '../lib/retail.mjs'

type Shared={
 s:State,busy:boolean,save:(cmd:Command)=>void,edit:(row?:Row)=>void,
 download:(rows:(string|number)[][],name:string)=>void,
 cash:(n:number)=>string,date:(s:string)=>string
}
type GridProps={title:string,icon:ReactNode,actions:ReactNode,stats:[string,ReactNode][],children:ReactNode}
function Grid({title,icon,actions,stats,children}:GridProps){
 return <div className="commerce">
  <div className="spread heading"><h1>{icon}{title}</h1><div className="tools">{actions}</div></div>
  <div className="overview">{stats.map(([label,v])=><div key={label}><small>{label}</small><strong>{v}</strong></div>)}</div>
  {children}
 </div>
}
function useView(){
 const [query,setQuery]=useState(''),[filter,setFilter]=useState('All')
 const [sort,setSort]=useState(''),[desc,reverse]=useState(false)
 const search=(...items:unknown[])=>items.join(' ').toLowerCase().includes(query.toLowerCase().trim())
 const toolbar=(filters:string[],placeholder:string,extra?:ReactNode)=><div className="viewBar">
  <select aria-label="Filter view" value={filter} onChange={e=>setFilter(e.target.value)}>{filters.map(f=><option key={f}>{f}</option>)}</select>
  <label className="find"><Search/><input aria-label={placeholder} type="search" placeholder={placeholder} value={query} onChange={e=>setQuery(e.target.value)}/></label>{extra}
 </div>
 const head=(name:string)=><th aria-sort={sort!==name?'none':desc?'descending':'ascending'}><button onClick={()=>{setSort(name);reverse(sort===name?!desc:false)}}>{name}{sort===name?(desc?' ↓':' ↑'):<ArrowUpDown/>}</button></th>
 const order=<T,>(rows:T[],key:(row:T,col:string)=>number|string)=>sort?rows.slice().sort((a,b)=>{
   const x=key(a,sort),y=key(b,sort)
   return (desc?-1:1)*(typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'en',{numeric:true}))
 }):rows
 return {search,filter,toolbar,head,order}
}
function Empty({children}:{children:ReactNode}){return <div className="empty"><Package/><p>{children}</p></div>}
const locations=(s:State)=>[...new Set([mainLocation,...(s.preferences?.locations||[]),...(s.transfers||[]).flatMap(t=>[t.from,t.to])])]
const units=(t:{lines:{qty:number}[]})=>t.lines.reduce((n,l)=>n+l.qty,0)
export function Catalogue({s,edit,save,download,cash,busy,inventory,transfer}:Shared&{inventory:boolean,transfer:()=>void}){
 const {filter,search,toolbar,head,order}=useView()
 const [place,setPlace]=useState(mainLocation),[category,setCategory]=useState('')
 const [count,setCount]=useState<{id:string,stock:string}|null>(null)
 const active=s.products.filter(p=>!p.archived),tracked=active.filter(p=>!p.unlimited)
 const available=(p:Row)=>unitsAt(p,place)
 const low=(p:Row)=>!p.unlimited&&available(p)<=s.settings.threshold
 const incoming=new Map<string,number>()
 for(const t of s.transfers||[])if(t.status==='In transit'&&t.to===place)
   for(const l of t.lines)incoming.set(l.id,(incoming.get(l.id)||0)+l.qty)
 const total=tracked.reduce((n,p)=>n+available(p),0)
 const rows=order(s.products.filter(p=>
  (inventory?!p.unlimited&&!p.archived:filter==='Archived'?p.archived:filter==='All'||!p.archived)
  &&(!category||p.category===category)&&search(p.name,p.sku,p.vendor,p.category)
  &&(filter!=='Active'||!p.archived)&&(filter!=='Low stock'||low(p))
  &&(filter!=='Out of stock'||!p.unlimited&&!available(p))&&(filter!=='Untracked'||p.unlimited)
  &&(filter!=='Incoming'||incoming.has(p.id))
 ),(p,col)=>col==='Product'?p.name:col==='SKU'?p.sku:col==='Price'?p.price:col==='Incoming'?incoming.get(p.id)||0:available(p))
 function exportData(){
  download([['Product','SKU','Status','Category','Vendor','Price INR','Location','Available','Incoming'],
   ...rows.map(p=>[p.name,p.sku,p.archived?'Archived':'Active',p.category,p.vendor||'',p.price/100,place,p.unlimited?'Untracked':available(p),incoming.get(p.id)||0])],inventory?'inventory':'products')
 }
 return <Grid title={inventory?'Inventory':'Products'} icon={inventory?<Boxes/>:<Tag/>}
  actions={<><button disabled={!rows.length} onClick={exportData}><Download/>Export</button>
    {inventory?<button className="primary" onClick={transfer}><ArrowLeftRight/>New transfer</button>:<button className="primary" onClick={()=>edit()}><Plus/>Add product</button>}</>}
  stats={inventory?[['Available units',total],['Incoming units',[...incoming.values()].reduce((a,b)=>a+b,0)],['Low stock',tracked.filter(low).length],['Out of stock',tracked.filter(p=>!available(p)).length]]:
   [['Active products',active.length],['Units at Main store',total],['Low stock',tracked.filter(low).length],['Archived',s.products.length-active.length]]}>
  {toolbar(inventory?['All','Low stock','Out of stock','Incoming']:['All','Active','Low stock','Out of stock','Untracked','Archived'],inventory?'Search inventory by product or SKU':'Search products, SKU, category or vendor',
   inventory?<select aria-label="Location" value={place} onChange={e=>{setPlace(e.target.value);setCount(null)}}>{locations(s).map(x=><option key={x}>{x}</option>)}</select>:
   <select aria-label="Category" value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{[...new Set(s.products.map(p=>p.category).filter(Boolean))].sort().map(c=><option key={c}>{c}</option>)}</select>)}
  {rows.length?<div className="gridScroll"><table className="listGrid"><thead><tr>{head('Product')}{head('SKU')}
   {inventory?<><th>Status</th>{head('Incoming')}{head('Available')}<th>Retail value</th></>:<><th>Status</th>{head('Inventory')}<th>Category</th><th>Vendor</th>{head('Price')}</>}
   <th>Actions</th></tr></thead><tbody>{rows.map(p=><tr key={p.id} className="record">
   <td><button className="productLink" onClick={()=>edit(p)}><span className={'thumb '+(/^item\d$/.test(p.id)?'sample'+p.id.slice(-1):'')}><Package/></span>{p.name}</button></td>
   <td>{p.sku}</td>
   {inventory?<><td><span className={'flag '+(low(p)?'amber':'')}>{!available(p)?'Out of stock':low(p)?'Low stock':'In stock'}</span></td><td>{incoming.get(p.id)||0}</td>
   <td><b>{available(p)}</b></td><td>{cash(available(p)*p.price)}</td>
   <td>{place!==mainLocation?<button onClick={transfer}>Transfer</button>:count?.id===p.id?<form className="countForm" onSubmit={e=>{
    e.preventDefault();save({action:'stockCount',data:{id:p.id,previous:p.stock,stock:Number(count.stock)}});setCount(null)
   }}><input type="number" aria-label={'Stock count for '+p.name} autoFocus min="0" max="1000000" required value={count.stock} onChange={e=>setCount({...count,stock:e.target.value})}/><button disabled={busy}>Save</button><button type="button" aria-label="Cancel count" onClick={()=>setCount(null)}><X/></button></form>:<button onClick={()=>setCount({id:p.id,stock:String(p.stock)})}>Adjust</button>}</td></>:
   <><td><span className={'flag '+(p.archived?'gray':'')}>{p.archived?'Archived':'Active'}</span></td>
    <td className={low(p)?'warnUnits':''}>{p.unlimited?'Untracked':p.stock+' in stock'}</td><td>{p.category||'—'}</td><td>{p.vendor||'—'}</td><td>{cash(p.price)}</td>
    <td><button onClick={()=>edit(p)}>Edit</button> <button disabled={busy} onClick={()=>save({action:'archive',section:'products',data:{id:p.id}})}>{p.archived?'Restore':'Archive'}</button></td></>}
  </tr>)}</tbody></table></div>:<Empty>{!s.products.length?'Add a product to start tracking your inventory.':'No matching products. Try another filter.'}</Empty>}
  <footer>{rows.length} of {inventory?tracked.length:s.products.length} products · {inventory?place:'Main store'}{inventory&&place!==mainLocation?' · Move units to Main store to sell them.':''}</footer>
 </Grid>
}
export function TransferList({s,date,open,create}:{s:State,date:Shared['date'],open:(t:Transfer)=>void,create:()=>void}){
 const {toolbar,filter,search,order,head}=useView()
 const all=s.transfers||[],pending=all.filter(t=>t.status==='In transit')
 const rows=order(all.filter(t=>(filter==='All'||filter===t.status)&&search(t.number,t.reference,t.from,t.to,t.lines.map(l=>l.name+' '+l.sku).join(' '))),(t,k)=>k==='Date'?t.created:k==='Units'?units(t):t.number)
 const button=<button className="primary" onClick={create}><Plus/>Create transfer</button>
 if(!all.length)return <div className="commerce"><div className="heading"><h1><ArrowLeftRight/>Transfers</h1></div>
  <section className="transferStart"><div className="routeArt"><Boxes/><ArrowRight/><MapPin/></div><h2>Move inventory between locations</h2><p>Dispatch products from one location, then confirm delivery when they arrive.</p>{button}</section></div>
 return <Grid title="Transfers" icon={<ArrowLeftRight/>} actions={button} stats={[[ 'In transit',pending.length],['Units in transit',pending.reduce((n,t)=>n+units(t),0)],['Received',all.filter(t=>t.status==='Received').length],['Cancelled',all.filter(t=>t.status==='Cancelled').length]]}>
 {toolbar(['All','In transit','Received','Cancelled'],'Search transfers, locations, products or SKU')}
 {rows.length?<div className="gridScroll"><table className="listGrid"><thead><tr>{head('Transfer')}{head('Date')}<th>Origin</th><th>Destination</th><th>Status</th>{head('Units')}<th>Details</th></tr></thead>
 <tbody>{rows.map(t=><tr key={t.id} onClick={()=>open(t)}><td><button className="bare">{t.number}</button><small>{t.reference}</small></td><td>{date(t.created)}</td><td>{t.from}</td><td>{t.to}</td><td><span className={'flag '+(t.status==='In transit'?'amber':t.status==='Cancelled'?'gray':'')}>{t.status}</span></td><td>{units(t)}</td><td><ChevronRight/></td></tr>)}</tbody></table></div>:<Empty>No matching transfers.</Empty>}
 </Grid>
}
export function TransferForm({s,save,busy,selected,date}:{s:State,save:Shared['save'],busy:boolean,selected?:Transfer,date:Shared['date']}){
 const [from,origin]=useState(mainLocation),[to,destination]=useState(''),[q,search]=useState('')
 const [lines,set]=useState<{id:string,qty:number}[]>([]),[confirm,setConfirm]=useState('')
 const choices=s.products.filter(p=>!p.unlimited&&!p.archived&&unitsAt(p,from)>0)
 const results=choices.filter(p=>!lines.some(l=>l.id===p.id)&&(p.name+' '+p.sku).toLowerCase().includes(q.trim().toLowerCase()))
 if(selected){
  const t=selected
  return <div className="form"><h2>{t.from} → {t.to}</h2><p>{t.status} · {date(t.created)} IST</p>
   {t.lines.map(l=><div className="spread" key={l.id}><span>{l.name}<small>{l.sku}</small></span><b>× {l.qty}</b></div>)}
   {t.reference&&<p>Reference · {t.reference}</p>}{t.note&&<p>{t.note}</p>}{t.closed&&<small>Closed {date(t.closed)} IST</small>}
   {t.status==='In transit'&&(confirm?<><p>{confirm==='receiveTransfer'?'Confirm delivery to '+t.to+'?':'Return dispatched units to '+t.from+'?'}</p><div className="tools"><button onClick={()=>setConfirm('')}>Back</button><button className="primary" disabled={busy} onClick={()=>save({action:confirm,data:{id:t.id}})}>Confirm {confirm==='receiveTransfer'?'receipt':'cancellation'}</button></div></>:
   <div className="tools"><button className="primary" onClick={()=>setConfirm('receiveTransfer')}><ClipboardCheck/>Receive transfer</button><button onClick={()=>setConfirm('cancelTransfer')}>Cancel transfer</button></div>)}</div>
 }
 return <form className="form" onSubmit={e=>{
  e.preventDefault()
  const f=new FormData(e.currentTarget)
  save({action:'transfer',data:{from,to,lines,note:f.get('note'),reference:f.get('reference')}})
 }}>
  <div className="two"><label>Origin<select value={from} onChange={e=>{origin(e.target.value);set([]);search('')}}>{locations(s).map(l=><option key={l}>{l}</option>)}</select></label>
  <label>Destination<input list="places" placeholder="Type a location" required maxLength={60} value={to} onChange={e=>destination(e.target.value)}/></label></div>
  <datalist id="places">{locations(s).filter(l=>l!==from).map(l=><option key={l}>{l}</option>)}</datalist>
  <label>Items in this transfer<input type="search" placeholder="Find product or SKU" value={q} onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}/></label>
  <div className="pickList">{results.slice(0,50).map(p=><button type="button" disabled={lines.length>=100} key={p.id} onClick={()=>{set([...lines,{id:p.id,qty:1}]);search('')}}><Plus/>{p.name} · {p.sku}<small>{unitsAt(p,from)} available</small></button>)}
  {!choices.length?<p>No tracked stock at this location.</p>:!results.length&&!lines.length?<p>No matching items.</p>:results.length>50?<small>Search to narrow the first 50 matches.</small>:null}</div>
  {lines.map(l=>{const p=choices.find(p=>p.id===l.id)!;return <div className="spread moveLine" key={p.id}><span>{p.name}<small>{unitsAt(p,from)} available</small></span>
   <input aria-label={'Transfer quantity of '+p.name} type="number" min={1} max={unitsAt(p,from)} required value={l.qty||''} onChange={e=>set(lines.map(r=>r.id===l.id?{...r,qty:Number(e.target.value)}:r))}/><button type="button" aria-label={'Remove '+p.name} onClick={()=>set(lines.filter(r=>r.id!==p.id))}><X/></button></div>})}
  <label>Reference<input name="reference" maxLength={100} placeholder="Optional"/></label><label>Note<input name="note" maxLength={500} placeholder="Optional"/></label>
  <small>Dispatch removes stock from {from}. Receive it at the destination after delivery.</small>
  <button className="primary" disabled={busy||!lines.length||!to.trim()||to.trim().toLowerCase()===from.toLowerCase()}><Truck/>Dispatch transfer</button>
 </form>
}
export function WhatsAppOption(){
 return <button type="button" className="whatsappOption" disabled title="WhatsApp delivery is not connected"><MessageCircle/>Send bill to WhatsApp <small>Coming soon</small></button>
}
export function OrderList({orders,s,date,cash,download,open,create,drafts}:{orders:Receipt[],s:State,date:Shared['date'],cash:Shared['cash'],download:Shared['download'],open:(r:Receipt)=>void,create:()=>void,drafts:ReactNode}){
 const {toolbar,filter,search,head,order}=useView()
 const [method,choose]=useState('')
 const status=(r:Receipt)=>r.ref?'Return':s.returns.includes(r.id)?'Returned':'Paid'
 const customer=(r:Receipt)=>r.customer?.name||'Walk-in'
 const rows=order(orders.filter(r=>(!method||method===r.method)&&(filter==='All'||status(r)===filter||filter==='Returns'&&r.ref)&&
  search(r.number,r.ref,r.reference,r.tags,r.note,customer(r),r.method,r.lines.map(l=>l.name+' '+l.sku).join(' '))),
  (r,k)=>k==='Date'?r.created:k==='Customer'?customer(r):k==='Total'?r.total:k==='Items'?units(r):r.number)
 const sales=rows.filter(r=>!r.ref)
 function exportOrders(){download([['Order','Created UTC','Customer','Total INR','Payment','Status','Items','Reference'],...rows.map(r=>[r.number,r.created,customer(r),r.total/100,r.method,status(r),units(r),r.reference||''])],'orders')}
 return <Grid title="Orders" icon={<ShoppingBag/>} actions={<><button disabled={!rows.length} onClick={exportOrders}><Download/>Export</button><button className="primary" onClick={create}><Plus/>New order</button></>}
  stats={[[ 'Orders',sales.length],['Items ordered',sales.reduce((n,r)=>n+units(r),0)],['Returns',rows.length-sales.length],['Net sales',cash(rows.reduce((n,r)=>n+r.total,0))]]}>
  {drafts}
  {toolbar(['All','Paid','Returned','Returns'],'Find receipt, customer, item or tag',<select aria-label="Payment filter" value={method} onChange={e=>choose(e.target.value)}><option value="">All payments</option>{['Cash','UPI','Card'].map(m=><option key={m}>{m}</option>)}</select>)}
  {rows.length?<div className="gridScroll history"><table className="listGrid"><thead><tr>{head('Order')}{head('Date')}{head('Customer')}{head('Total')}<th>Payment status</th><th>Method</th>{head('Items')}<th>Receipt</th></tr></thead>
  <tbody>{rows.map(r=><tr className="record" key={r.id} onClick={()=>open(r)}><td><button className="bare">{r.number}</button>{r.reference&&<small>{r.reference}</small>}</td><td>{date(r.created)}</td><td>{customer(r)}</td><td><b>{cash(r.total)}</b></td><td><span className={'flag '+(status(r)==='Paid'?'':'gray')}>{status(r)}</span></td><td>{r.method}</td><td>{units(r)}</td><td><ChevronRight/></td></tr>)}</tbody></table></div>:<Empty>{orders.length?'No receipts match these filters.':'Record your first sale to see receipts here.'}</Empty>}
  <footer>{rows.length} records · Times shown in IST</footer>
 </Grid>
}
