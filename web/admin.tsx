import {SettingsDesk,StoreMenu,currentSection,slug,type Section,type Account} from './settings'
import {Register,restoreCart,abandoned} from './register'
import {Reports} from './reports'
import {useEffect,useState,useRef, type ReactNode,type FormEvent} from 'react'
import {Catalogue,OrderList,TransferList,TransferForm,WhatsAppOption} from './commerce'
import type {Transfer} from '../lib/retail.mjs'
import {Boxes,ArrowLeftRight,Home,ShoppingBag,Tag,Users,Gauge,BadgePercent,Files,Globe2,ChartColumn,Settings as Gear,Search,Store,Bot,LockKeyhole,PanelLeft,ChevronRight,LogOut,Plus,Minus,Printer,X,ArrowRight,CreditCard,ReceiptText,Package,WalletCards,ShoppingBasket,Download,Menu,ScanBarcode} from 'lucide-react'
import {apply,initial,sampleStore,quote,validateCheckout,type Kind,type Custom,type Row,type Sale,type Receipt,type State,type Command,type Settings,type Summary} from '../lib/retail.mjs'

import {industries,profileFor} from '../lib/industries.mjs'
const navigation=[
 ['Home',Home],['Orders',ShoppingBag],['Products',Tag],['Customers',Users],['Growth',Gauge],
 ['Discounts',BadgePercent],['Content',Files],['Markets',Globe2],['Analytics',ChartColumn],
 ['Point of sale',ScanBarcode],['Settings',Gear],['Inventory',Boxes],['Transfers',ArrowLeftRight]
] as const
type Page=typeof navigation[number][0]|'POS overview'
const sections:Partial<Record<Page,Kind>>={Customers:'customers',Growth:'campaigns',Discounts:'discounts',Content:'notes',Markets:'markets'}
const labels={products:'product',customers:'customer',campaigns:'campaign',discounts:'discount',notes:'note',markets:'market'}
const descriptions={
 products:'Manage products, prices and stock. Use a barcode as the SKU for scanning.',
 customers:'Keep customer details and review purchase history. Only enter information you have permission to use.',
 campaigns:'Create campaigns and select one during checkout to track the sales it brings in.',
 discounts:'Create a fixed or percentage discount to apply at the counter.',
 notes:'Save reusable messages and apply one to your receipt footer.',
 markets:'Create local sales regions and tag orders at checkout. All sales are in INR.'
}
const cash=(val:number)=>(val/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
const date=(s:string)=>new Date(s).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})
const day=(s:string)=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Kolkata'}).format(new Date(s))
const value=(rows:Receipt[])=>rows.reduce((n,r)=>n+r.total,0)
const deal=(r:Row)=>r.kind==='Fixed'?cash(r.value):r.value/100+'%'
const active=(r:Row)=>!r.archived
const current=():Page=>location.hash==='#pos-overview'?'POS overview':navigation.find(([p])=>p.toLowerCase().replaceAll(' ','-')===location.hash.slice(1).split('/')[0])?.[0]||'Home'
const seed=()=>sampleStore(new URLSearchParams(location.search).get('industry')||'')
function download(rows:(string|number)[][],name:string){
 const csv=rows.map(row=>row.map(v=>'"'+(typeof v==='string'&&/^\s*[=+@-]/.test(v)?"'":'')+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')
 const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8;'}))
 const a=document.createElement('a');a.href=url;a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function Paper({r,preview}:{r:Receipt,preview:boolean}){
 return <div className={'paperReceipt '+(r.shop.width==='58 mm'?'smallPaper':r.shop.width==='A4'?'a4':'')}>
  {preview&&<b>PREVIEW · SAMPLE ONLY</b>}
  {r.shop.logo&&<img src={r.shop.logo} width="74" alt="Store logo"/>}<h2>{r.shop.name}</h2><p>{r.shop.address}<br/>{r.shop.phone}</p>
  <b>{r.ref?'Return':'Receipt'} {r.number}</b><p>{date(r.created)} IST</p>
  {r.ref&&<p>Against {r.ref} · {r.reason}</p>}
  {!r.shop.hideCustomer&&r.customer&&<p>{r.customer.name}</p>}
  <hr/>{r.lines.map(l=><div key={l.id} className="spread"><span>{l.name}{r.shop.showSku&&l.sku?' · '+l.sku:''}<br/>{l.qty} × {cash(l.price)}</span><strong>{cash(l.qty*l.price*(r.ref?-1:1))}</strong></div>)}<hr/>
  <div className="spread">Subtotal <b>{cash(r.subtotal)}</b></div>
  {(r.discount||r.manual)&&<div className="spread">{r.discount?.name||'Discount'}<b>{cash(-r.reduction)}</b></div>}
  {!!r.tax&&<div className="spread">Tax {(r.taxRate||0)/100}% <b>{cash(r.tax)}</b></div>}
  {!!r.earned&&<p>Loyalty points {r.earned}</p>}
  {r.issued&&!r.ref&&<p>Gift card · {r.issued}</p>}
  <div className="spread"><b>Total · {r.method}</b><b>{cash(r.total)}</b></div>
  {r.fulfillment&&<p>{r.fulfillment}</p>}<p>{r.shop.footer}</p>{r.shop.policy&&<p>{r.shop.policy}</p>}<small>Non-GST receipt · Not a tax invoice</small>
 </div>
}
function Modal({title,close,children}:{title:string,close:()=>void,children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{ref.current?.showModal()},[])
 return <dialog className="sheet" aria-label={title} ref={ref} onCancel={e=>{e.preventDefault();close()}}>
   <div className="spread"><h2>{title}</h2><button className="bare" onClick={close} aria-label="Close"><X/></button></div>{children}
 </dialog>
}
function ProductPricing({row}:{row?:Row}){
 const [price,setPrice]=useState(row?String(row.price/100):'')
 const [cost,setCost]=useState(row?.purchasePrice==null?'':String(row.purchasePrice/100))
 const amount=Math.round(Number(price)*100),profit=amount-Math.round(Number(cost)*100)
 return <div className="pricing">
   <div className="two">
     <label>Selling price (₹)<input type="number" min=".01" max="1000000" step=".01" name="price" placeholder="0.00" required value={price} onChange={e=>setPrice(e.target.value)}/></label>
     <label>Purchase price (₹)<input type="number" min="0" max="1000000" step=".01" name="purchasePrice" placeholder="Optional" value={cost} onChange={e=>setCost(e.target.value)}/></label>
   </div>
   <div className="estimate" aria-live="polite">{amount>0&&cost!==''&&Number(cost)>=0?
     <><span>Profit per unit <b>{cash(profit)}</b></span><span>Margin <b>{(profit*100/amount).toFixed(1)}%</b></span></>:
     'Enter both prices to see profit before discounts.'}</div>
 </div>
}
function editFields(k:Kind,r?:Row,industry?:string){
 return <>
 <label>{k==='discounts'?'Discount code':k==='notes'?'Title':'Name'}<input name="name" required maxLength={100} defaultValue={r?.name}/></label>
 {k==='products'&&<><label>SKU or barcode<input name="sku" required maxLength={48} defaultValue={r?.sku}/></label>
 <ProductPricing row={r}/>
 <label>Units in stock · Main store<input name="stock" required type="number" min="0" max="1000000" defaultValue={r?.stock??0}/></label>
 <label className="check"><input type="checkbox" name="unlimited" defaultChecked={r?!!r.unlimited:industry==='Digital seller'}/>Skip stock tracking for digital goods or services</label>
 <label>Category<input name="category" maxLength={60} defaultValue={r?.category}/></label><label>Vendor<input name="vendor" maxLength={80} defaultValue={r?.vendor}/></label></>}
 {k==='customers'&&<><label>Mobile number<input type="tel" name="phone" maxLength={16} defaultValue={r?.phone}/></label>
 <label>Email<input name="email" type="email" maxLength={150} defaultValue={r?.email}/></label><label>Company<input name="company" maxLength={100} defaultValue={r?.company}/></label></>}
 {k==='discounts'&&<div className="two"><label>Type<select name="kind" defaultValue={r?.kind}><option value="Fixed">Amount (₹)</option><option value="Percent">Percentage (%)</option></select></label><label>Value<input type="number" step=".01" min=".01" required name="value" defaultValue={r?r.value/100:''}/></label></div>}
 {['campaigns','notes','markets'].includes(k)&&<label>{k==='notes'?'Message':'Description'}<textarea required={k==='notes'} name="description" maxLength={k==='notes'?1500:250} defaultValue={r?.description}/></label>}
 </>
}
function receiptPreview(v:Settings){
   const sample={shop:v,number:v.prefix.toUpperCase()+'-00001',method:v.methods[0]||'Cash',created:new Date().toISOString(),lines:[{name:'Sample item',sku:'SKU001',price:10000,qty:2,id:'example'}],subtotal:20000,total:20000,reduction:0,id:'sample'}
   return <Paper r={sample} preview/>
}
type Props={account?:Account,testing?:boolean,preview:boolean,api:(x:object)=>Promise<any>,logout:()=>void}
type Popup={type:'transfer',selected?:Transfer}|{type:'edit',section:Kind,row?:Row}|{type:'receipt'|'refund',order:Receipt}|{type:'search'|'custom'|'store'}
export function Admin({account,testing=false,preview,api,logout}:Props){
 const [page,setPage]=useState<Page>(current),[workspace,setState]=useState<State>(preview?seed:initial)
 const [version,setVersion]=useState(0),[allOrders,setOrders]=useState<Receipt[]>([])
 const [busy,wait]=useState(false),[ready,setReady]=useState(preview),[error,warn]=useState(''),[message,say]=useState('')
 const [popup,pop]=useState<Popup|null>(null),[collapsed,fold]=useState(false),[open,menu]=useState(false)
 const [q,query]=useState(''),[search,searchAll]=useState(''),[filter,choose]=useState('All')
 const [cart,update]=useState<Sale>({lines:[]}),[method,pay]=useState('Cash'),[paid,confirm]=useState(false)
 const [pending,retry]=useState<{command:Command,request:string,version:number}|null>(null)
 const [storeId,chooseStore]=useState(''),[section,selectSection]=useState<Section>(currentSection)
 const standalone=location.pathname==='/pos'
 const register=standalone||page==='Point of sale'
 const [orderGroup,group]=useState('Orders')
 const [homeDays,range]=useState(30)
 const previous=useRef<Page>('Home')
 const dirtySettings=useRef(false)
 const allowDeparture=()=>!dirtySettings.current||window.confirm('Discard unsaved settings?')
 const stores=[{id:'',name:workspace.settings.name},...(workspace.stores||[]).map(({id,state})=>({id,name:state.settings.name}))]
 const s=workspace.stores?.find(o=>o.id===storeId)?.state||workspace
 const orders=allOrders.filter(o=>(o.storeId||'')===storeId)
 const profile={name:s.preferences?.ownerName||account?.name||(preview?'Preview owner':'Store owner'),email:account?.email||(preview?'Sample account':'')}
 const lock=useRef(false)
 const {settings:store}=s, kind=sections[page], term=q.trim().toLowerCase()
 const matches=(...values:unknown[])=>values.join(' ').toLowerCase().includes(term)
 function close(){if(!lock.current){pop(null);warn('')}}
 function go(p:Page,tab:Section='General'){
   if(!preview&&!standalone&&p==='Point of sale'){if(!allowDeparture())return
     location.assign('/pos');return
   }
   if(p!=='Settings'&&page==='Settings'&&!allowDeparture())return
   if(page!=='Settings'&&p==='Settings')previous.current=page
   pageRef.current=p;confirm(false);menu(false);pop(null)
   selectSection(tab);location.hash=slug(p)+(p==='Settings'&&tab!=='General'?'/'+slug(tab):'')
   setPage(p);query('');choose('All');warn('');say('');window.scrollTo(0,0)
 }
 function switchStore(id:string){
   if(lock.current||pending||cart.lines.length||dirtySettings.current)return
   chooseStore(id);update({lines:[]});go('Home')
 }
 useEffect(()=>{pay(store.methods[0]);confirm(false)},[storeId,store.methods[0]])
 const pageRef=useRef(page)
 pageRef.current=page
 function searchBox(){searchAll('');pop({type:'search'})}
 useEffect(()=>{
   const route=()=>{
     if(current()!=='Settings'&&pageRef.current==='Settings'&&!allowDeparture()){window.history.replaceState(null,'','#settings');selectSection('General');return}
     selectSection(currentSection());if(current()===pageRef.current)return;confirm(false);setPage(current());query('');choose('All');pop(null);menu(false)}
   const key=(e:KeyboardEvent)=>{if(!standalone&&pageRef.current!=='Point of sale'&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!document.querySelector('dialog[open]'))searchBox()}}
   window.addEventListener('hashchange',route);document.addEventListener('keydown',key)
   return ()=>{window.removeEventListener('hashchange',route);document.removeEventListener('keydown',key)}
 },[])
 useEffect(()=>{confirm(false)},[cart,method])
 async function load(){
   const data=await api({action:'read'})
   let history=data.history
   while(history.length&&history.length%100===0){
     const next=await api({action:'read',before:history.at(-1).revision})
     if(!next.history.length)break
     history=history.concat(next.history)
   }
   if(!ready){
     try{
       const draftId=standalone?new URLSearchParams(location.search).get('draft'):null
       if(draftId){
         const storeId=sessionStorage.getItem('billingActiveStore')
         const state:State=data.state.stores?.find((r:{id:string})=>r.id===storeId)?.state||data.state
         const draft=state.drafts.find(d=>d.id===draftId)
         if(draft)update(restoreCart(draft))
         else warn('This draft has already been closed or belongs to another store.')
         window.history.replaceState(null,'','/pos')
       }
       const last=sessionStorage.getItem('billingActiveStore')
       if(last&&data.state.stores?.some((store:{id:string})=>store.id===last))chooseStore(last)
     }catch{}
   }
   setState(data.state);setVersion(data.version);setOrders(history.map((r:{receipt:Receipt})=>r.receipt))
   setReady(true);confirm(false)
 }
 useEffect(()=>{if(!preview&&ready)try{sessionStorage.setItem('billingActiveStore',storeId)}catch{}},[ready,storeId])
 useEffect(()=>{if(!preview)load().catch(e=>warn(e.message))},[])
 async function save(command:Command,request=crypto.randomUUID() as string,rev=version){
   if(lock.current||pending&&request!==pending.request)return
   command={...command,storeId}
   lock.current=true;wait(true);warn('');say('')
   let receipt:Receipt|null=null
   try{
     if(preview){
       const result=apply(workspace,command,request,new Date().toISOString(),orders.find(r=>r.id===(command.data as Row).id))
       setState(result.state);setVersion(version+1);receipt=result.receipt
       if(receipt)setOrders([receipt,...allOrders])
       confirm(false)
     }else{
       const result=await api({action:'write',command,version:rev,request})
       receipt=result.receipt
       await load()
     }
     if(register&&command.action==='save'&&command.section==='customers'&&!(command.data as Row).id)
       update(prev=>({...prev,customer:request}))
     if(command.action==='checkout')update(prev=>({...prev,draft:request}))
     if(command.action==='createStore'){chooseStore(request);update({lines:[]});go('Home')}
     if(command.action==='settings'){window.scrollTo(0,0);pay((command.data as Settings).methods[0])}
     retry(null);pop(receipt?{type:'receipt',order:receipt}:null)
     if(['draft','sale'].includes(command.action)){update({lines:[]});confirm(false)}
     say(command.action==='draft'?'Draft saved in Orders.':preview?'Updated in this preview.':'Saved.')
     return request
   }catch(e){
     const err=e as Error&{status?:number}
     if(!preview&&(!err.status||err.status>=500)){retry({command,request,version:rev});pop(null)}
     else retry(null)
     if(command.action==='settings')window.scrollTo(0,0)
     warn(err.message)
   }finally{lock.current=false;wait(false)}
 }
 useEffect(()=>{
   if(standalone||preview)return
   const refresh=()=>{if(!lock.current&&!dirtySettings.current&&!pending&&!popup&&!cart.lines.length&&ready)void load().catch(e=>warn(e.message))}
   window.addEventListener('focus',refresh)
   return ()=>window.removeEventListener('focus',refresh)
 },[preview,standalone,pending,popup,cart,ready])
 const action=(section:Kind,row?:Row)=>{warn('');pop({type:'edit',section,row})}
 function submit(e:FormEvent<HTMLFormElement>,section:Kind,row?:Row){
   e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget))
   const data:Record<string,unknown>={...d,id:row?.id}
   for(const k of ['price','value'])if(k in d)data[k]=Math.round(Number(d[k])*100)
   if('purchasePrice' in d)data.purchasePrice=d.purchasePrice===''?null:Math.round(Number(d.purchasePrice)*100)
   if('stock' in d){data.stock=Number(d.stock);data.unlimited=d.unlimited==='on'}
   save({action:'save',section,data})
 }
 const products=s.products.filter(active),low=products.filter(p=>!p.unlimited&&p.stock<=store.threshold)
 const metric=(name:string,v:ReactNode)=><div className="metric"><p>{name}</p><strong>{v}</strong></div>
 const related=(k:Kind,id:string)=>orders.filter(r=>k==='markets'?r.market?.id===id:k==='campaigns'?r.campaign?.id===id:k==='customers'?r.customer?.id===id:r.discount?.id===id)
 const periodStart=day(new Date(Date.now()-(homeDays-1)*86400000).toISOString())
 const heading=(title:string,controls?:ReactNode)=><div className="spread heading"><h1>{title}</h1><div className="tools">{controls}</div></div>
 const empty=(text:string)=><div className="empty"><ShoppingBasket/><p>{text}</p></div>
 function history(rows:Receipt[]){
   return <div className="history">{rows.length?rows.map(r=><button key={r.id} className="record" onClick={()=>pop({type:'receipt',order:r})}>
    <div><b>{r.number} · {r.customer?.name||'Walk-in'}</b><small>{date(r.created)} · {r.method}</small>{r.reference&&<small>{r.referenceLabel} · {r.reference}</small>}{r.tags&&<small>{r.tags}</small>}</div>
    <span className="badge">{r.ref?'Return':s.returns.includes(r.id)?'Returned':'Paid'}</span><strong>{cash(r.total)}</strong><ChevronRight/>
   </button>):empty('No matching receipts.')}</div>
 }
 const tableSearch=(placeholder:string)=><label className="search"><Search/><input type="search" aria-label={placeholder} placeholder={placeholder} value={q} onChange={e=>query(e.target.value)}/></label>
 function home(){
   const cards=[
     ['Add a product','Enter a price, SKU and opening stock.','Add product',()=>action('products'),Package],
     ['Design your receipt','Set the store name, paper size and footer.','Edit receipt',()=>go('Settings','Receipts'),ReceiptText],
     ['Take a payment','Choose cash, UPI or card to record a sale.','Open counter',()=>go('Point of sale'),WalletCards],
     ['Build a customer list','Link customers to their purchase history.','Add customer',()=>action('customers'),Users],
     ['Set up discounts','Offer a fixed amount or a percentage off.','Create discount',()=>action('discounts'),BadgePercent],
     ['Review sales','Track net sales, returns and popular items.','View reports',()=>go('Analytics'),ChartColumn]
   ] as const
   const rows=orders.filter(r=>day(r.created)>=periodStart)
   return <>
    <div className="homeToolbar"><select aria-label="Dashboard period" value={homeDays} onChange={e=>range(Number(e.target.value))}>
      <option value={1}>Today</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option></select>
      <span>·</span> All channels</div>
    <div className="welcome"><h1>Welcome to BillingSys<span>Let’s set up <button className="link" onClick={()=>go('Settings')}>{store.name}</button></span></h1>
    <button className="command" onClick={searchBox}><Search/>Search products, customers and orders<kbd>Ctrl K</kbd></button></div>
    <div className="homeNumbers"><button onClick={()=>go('Analytics')}>{metric('Net sales',cash(value(rows)))}</button>
     <button onClick={()=>go('Orders')}>{metric('Orders',rows.filter(r=>!r.ref).length)}</button>
     <button onClick={()=>go('Inventory')}>{metric('Low stock now',low.length)}</button></div>
    <div className="cards">{cards.map(([title,text,cta,fn,Icon],i)=><article className="setupCard" key={title}>
      <div className={'illustration art'+i}>{i===0?<><i/><span><Plus/></span><i/></>:i===1?<><div className="miniBill">RECEIPT<hr/>₹ 300.00<hr/>Thank you</div><b>Aa</b></>:i===2?<><b>UPI</b><b>₹</b><CreditCard/></>:<Icon/>}</div>
      <div><h2>{title}</h2><p>{text}</p></div><button onClick={fn}>{cta}</button>
    </article>)}</div>
   </>
 }
 function directory(k:Kind){
   const rows=s[k].filter(r=>(filter==='Archived'?r.archived:!r.archived)&&matches(r.name,r.sku,r.category,r.phone,r.email,r.company,r.description)&&
      (filter!=='Low stock'||!r.unlimited&&r.stock<=store.threshold)&&(filter!=='Repeat buyers'||related(k,r.id).filter(o=>!o.ref&&!s.returns.includes(o.id)).length>1))
   function exportRows(){
     const keys=Object.keys(rows[0]).filter(x=>!['id','archived'].includes(x)) as (keyof Row)[]
     download([keys.map(x=>x==='price'?'price INR':x),...rows.map(r=>keys.map(x=>x==='price'||x==='value'?Number(r[x])/100:String(r[x])))],k)
   }
   return <>{heading(page,<><button disabled={!rows.length} onClick={exportRows}><Download/>Export</button><button className="primary" onClick={()=>action(k)}><Plus/>Add {labels[k]}</button></>)}
    <p>{descriptions[k]}</p>
    {k==='campaigns'&&<div className="metrics">{metric('Attributed sales',cash(value(orders.filter(o=>o.campaign))))}{metric('Campaigns',s.campaigns.filter(active).length)}{metric('Unattributed sales',cash(value(orders.filter(o=>!o.campaign))))}</div>}
    <section className="panel directory"><div className="tools">{tableSearch('Search '+page.toLowerCase())}
    <select aria-label="Filter view" value={filter} onChange={e=>choose(e.target.value)}><option>All</option>{k==='products'&&<option>Low stock</option>}{k==='customers'&&<option>Repeat buyers</option>}<option>Archived</option></select></div>
    {rows.length?rows.map(r=><div key={r.id} className="record">
      <button className="rowName" onClick={()=>action(k,r)}><b>{r.name}</b><small>{k==='products'?r.sku+' · '+(r.category||'Uncategorised'):k==='customers'?[r.company,r.phone,r.email].filter(Boolean).join(' · '):k==='discounts'?deal(r)+' off':r.description}</small></button>
      {k==='products'?<><span className={!r.unlimited&&r.stock<=store.threshold?'badge low':'badge'}>{r.unlimited?'Untracked':r.stock+' in stock'}</span><strong>{cash(r.price)}</strong></>:k==='notes'?<button disabled={r.archived||r.description.length>200} title="Footers can have up to 200 characters" onClick={()=>save({action:'settings',data:{...store,footer:r.description}})}>Use as footer</button>:<span>{cash(value(related(k,r.id)))} sales{k==='customers'&&<small>{r.points||0} loyalty points · {related(k,r.id).filter(o=>!o.ref).length} orders</small>}</span>}
      <button onClick={()=>action(k,r)}>Edit</button><button disabled={busy} onClick={()=>save({action:'archive',section:k,data:{id:r.id}})}>{r.archived?'Restore':'Archive'}</button>
    </div>):empty('No '+labels[k]+' records in this view.')}</section></>
 }
 function ordersPage(){
   const type=(d:State['drafts'][number])=>abandoned(d)?'Abandoned checkouts':d.checkout?'In progress':'Drafts'
   const visible=s.drafts.filter(d=>type(d)===orderGroup&&matches(d.reference,d.tags,d.note,d.customer?.name,d.lines.map(l=>l.name).join(' ')))
   const drafts=<div className="tools registerTabs">{['Orders','Drafts','Abandoned checkouts','In progress'].map(n=><button key={n} className={n===orderGroup?'primary':''} onClick={()=>{group(n);query('')}}>{n} · {n==='Orders'?orders.filter(o=>!o.ref).length:s.drafts.filter(d=>type(d)===n).length}</button>)}</div>
   if(orderGroup!=='Orders')return <>{heading(orderGroup)}{drafts}<section className="panel">{tableSearch('Search drafts')}
     {visible.map(d=><div className="record" key={d.id}><div><b>{d.customer?.name||'Walk-in'}</b><small>{date(d.created)} · {d.lines.length} items · {d.reference}</small></div><b>{cash(d.total)}</b>
      <button onClick={()=>{if(!preview)location.assign('/pos?draft='+encodeURIComponent(d.id));else{update(restoreCart(d));go('Point of sale')}}}>Resume</button>
      <button disabled={busy} onClick={()=>{if(window.confirm('Discard this saved cart?'))void save({action:'dropDraft',data:{id:d.id}})}}>Discard</button></div>)}
     {!visible.length&&<p>No matching carts.</p>}</section></>
   return <OrderList orders={orders} s={s} cash={cash} date={date} download={download} drafts={drafts}
    create={()=>go('Point of sale')} open={order=>pop({type:'receipt',order})}/>
 }
 function counter(){
   const [industry,defaultLabel,hint]=profileFor(store.industry)
   const prefs=s.preferences||{},fieldName=prefs.referenceLabel||defaultLabel
   let summary:Summary|undefined,issue=''
   if(cart.lines.length)try{summary=quote(s,cart);validateCheckout(s,cart,summary)}catch(e){issue=(e as Error).message}
   function adjust(item:Row|Custom,delta:number){
     const qty=(cart.lines.find(l=>l.id===item.id)?.qty||0)+delta
     if(delta>0&&qty>('stock' in item&&!item.unlimited?Math.min(9999,item.stock):9999)){warn('No more units available.');return}
     const lines=cart.lines.map(l=>l.id===item.id?{...l,qty}:l).filter(l=>l.qty>0)
     if(qty>0&&!lines.some(l=>l.id===item.id))lines.push('custom' in item?{...item,qty}:{id:item.id,qty})
     update({...cart,lines});confirm(false);warn('')
   }
   const items=products.filter(r=>matches(r.name,r.sku,r.category))
   const link=(field:'customer'|'discount'|'market'|'campaign',k:Kind,label:string)=><label>{label}<select value={cart[field]||''} onChange={e=>update({...cart,[field]:e.target.value})}><option value="">{field==='customer'?'Walk-in':'None'}</option>{s[k].filter(active).map(r=><option key={r.id} value={r.id}>{r.name}{k==='discounts'?' · '+deal(r):''}</option>)}</select></label>
   if(page==='POS overview')return <Reports orders={orders} cash={cash} download={download} pos={{
     open:()=>go('Point of sale'),units:cart.lines.reduce((n,l)=>n+l.qty,0),store:store.name,
     inventory:()=>go('Inventory'),settings:()=>go('Settings'),analytics:()=>go('Analytics'),
     quick:<div className="quickSale"><form onSubmit={e=>{
       e.preventDefault()
       const match=items.find(r=>r.sku.toLowerCase()===term)
       if(match){go('Point of sale');adjust(match,1)}
       else {go('Point of sale');query(q)}
     }}>{tableSearch('Scan SKU or search products')}</form>
     <button disabled={prefs.disableCustom} onClick={()=>{go('Point of sale');pop({type:'custom'})}}><Plus/>Custom item</button></div>
   }}/>
   return <div className="orderEditor"><button className="link" onClick={()=>go('POS overview')}>← Point of sale</button>
    {heading(cart.draft?'Edit draft':'Create order',<><button onClick={()=>go('Orders')}><ShoppingBag/>View orders</button><button onClick={()=>action('products')}><Plus/>Add product</button></>)}
    <div className="billLayout"><div className="billMain"><section><h2>Products</h2><form onSubmit={e=>{e.preventDefault();const item=items.find(r=>r.sku.toLowerCase()===term)||items[0];if(term&&item){adjust(item,1);query('')}}}>{tableSearch('Scan SKU or search products')}</form>
    <button className="customLine" disabled={prefs.disableCustom||busy||cart.lines.length>=100} onClick={()=>{warn('');pop({type:'custom'})}}><Plus/>Custom item</button> <button className="link" onClick={()=>go('Settings')}>{industry} · Change</button>
    <div className="itemGrid picker">{items.map(r=><button key={r.id} disabled={!r.unlimited&&!r.stock} onClick={()=>adjust(r,1)}><div className={'thumb '+(r.id.startsWith('item')?'sample'+r.id.slice(-1):'')}>{!r.id.startsWith('item')&&<Package/>}</div><b>{r.name}</b><span>{cash(r.price)}</span><small>{r.unlimited?'No stock limit':r.stock+' available'}</small></button>)}</div>
    {!items.length&&empty('No matching products. Add a product or a custom item.')}</section>
    <section className="panel cartBox"><div className="spread"><h2>Current sale</h2><button onClick={()=>update({lines:[]})}>Clear</button></div>
    {cart.lines.map(l=>{const item=l.custom?l:s.products.find(r=>r.id===l.id)!;return <div className="record" key={l.id}><div><b>{item.name}</b><small>{l.custom?'Custom · ':''}{cash(item.price*l.qty)}</small></div>
      <button aria-label={'Remove one '+item.name} onClick={()=>adjust(item,-1)}><Minus/></button>{
       <input className="bulkQty" type="number" aria-label={'Quantity of '+item.name} min={1} max={9999} value={l.qty} onFocus={e=>e.target.select()} onChange={e=>{
         const n=e.target.valueAsNumber
         if(Number.isInteger(n)&&n>=1&&n<=9999)adjust(item,n-l.qty)
       }}/>}<button aria-label={'Add one '+item.name} onClick={()=>adjust(item,1)}><Plus/></button><button className="bare" aria-label={'Remove line '+item.name} onClick={()=>adjust(item,-l.qty)}><X/></button></div>})}
    {!cart.lines.length&&empty('Select a product or add a custom item.')}
    <hr/><h2>Payment</h2><div className="spread">Subtotal <b>{cash(summary?.subtotal||0)}</b></div>
    <div className="two">{link('discount','discounts','Discount')}
    <label>Payment method<select value={method} onChange={e=>pay(e.target.value)}>{store.methods.map(m=><option key={m}>{m}</option>)}</select></label></div>
    {issue&&<div role="alert">{issue}</div>}
    {!!summary?.reduction&&<div className="spread">Discount <b>−{cash(summary.reduction)}</b></div>}
    <div className="spread grand">Total <strong>{cash(summary?.total||0)}</strong></div>
    <label className="check"><input type="checkbox" checked={paid} onChange={e=>confirm(e.target.checked)}/>{preview||testing?'Simulate payment received':'I confirmed payment separately.'}</label>
    <div className="tools"><button disabled={busy||!summary} onClick={()=>save({action:'draft',data:cart})}>Save draft</button>
    <button className="primary" disabled={busy||!paid||!summary||!!issue} onClick={()=>save({action:'sale',data:{...cart,method,total:summary!.total,confirmed:paid}})}>Record sale <ArrowRight/></button></div>
    <p>Non-GST receipts only. No funds are collected.</p><WhatsAppOption/></section></div>
    <section className="customerRail">    <h2>Contact details</h2><div className="contactFields">{link('customer','customers','Customer')}<button className="link" onClick={()=>action('customers')}><Plus/>New customer</button><hr/><h2>Order details</h2>{link('market','markets','Market')}{link('campaign','campaigns','Campaign')}</div>
    {prefs.contactRule&&prefs.contactRule!=='Optional'&&<small>Required at checkout · {prefs.contactRule}</small>}
    {(prefs.pickup||prefs.delivery||cart.fulfillment)&&<label>Fulfillment<select value={cart.fulfillment||'In store'} onChange={e=>update({...cart,fulfillment:e.target.value})}>
      <option>In store</option>{prefs.pickup&&<option>Pickup</option>}{prefs.delivery&&<option>Delivery</option>}</select>
      <small>{cart.fulfillment==='Pickup'?prefs.pickupNote:cart.fulfillment==='Delivery'?prefs.deliveryNote:''}</small></label>}
    <label>{fieldName}{prefs.requireReference?' *':''}<input maxLength={100} value={cart.reference||''} placeholder={hint} onChange={e=>update({...cart,reference:e.target.value})}/></label>
    <div className="orderExtras">
    <details><summary>Notes and tags{cart.note||cart.tags?' •':''}</summary>
      <label>Private note<textarea maxLength={500} value={cart.note||''} placeholder="Only visible to your shop" onChange={e=>update({...cart,note:e.target.value})}/></label>
      <label>Tags<input maxLength={200} placeholder="Pickup, wholesale" value={cart.tags||''} onChange={e=>update({...cart,tags:e.target.value})}/></label>
    </details></div>

     <hr/><small>Currency</small><b>Indian rupee (INR)</b>
    </section></div></div>
 }
 function results(){
   const find=(t:string)=>t.toLowerCase().includes(search.toLowerCase().trim())
   const links=navigation.filter(([p])=>find(p))
   const records=(Object.keys(labels) as Kind[]).flatMap(k=>s[k].filter(r=>find(r.name+' '+(r.sku||''))).slice(0,4).map(r=>({k,r})))
   const bills=orders.filter(o=>find([o.number,o.reference,o.customer?.name,o.tags,o.note,...o.lines.map(l=>l.name)].join(' '))).slice(0,6)
   return <><input autoFocus placeholder="Search BillingSys" aria-label="Search BillingSys" value={search} onChange={e=>searchAll(e.target.value)}/>
    <div className="results">{links.map(([p,I])=><button key={p} onClick={()=>go(p)}><I/>{p}</button>)}
     {records.map(({k,r})=><button key={r.id} onClick={()=>action(k,r)}>{r.name}<small>{labels[k]}</small></button>)}
     {bills.map(r=><button key={r.id} onClick={()=>pop({type:'receipt',order:r})}>{r.number} · {cash(r.total)}</button>)}
     {!links.length&&!records.length&&!bills.length&&<p>No matches.</p>}</div></>
 }
 function body(){
   if(!ready)return <p>{error?'Unable to open your shop.':'Loading your shop…'}</p>
   if(kind)return directory(kind)
   switch(page){
    case 'Home':return home()
    case 'Orders':return ordersPage()
    case 'Products':case 'Inventory':return <Catalogue key={page} s={s} cash={cash} date={date} download={download}
      edit={row=>action('products',row)} save={save} busy={busy} inventory={page==='Inventory'} transfer={()=>pop({type:'transfer'})}/>
    case 'Transfers':return <TransferList s={s} date={date} create={()=>pop({type:'transfer'})} open={selected=>pop({type:'transfer',selected})}/>
    case 'Analytics':return <Reports orders={orders} cash={cash} download={download}/>
    case 'POS overview':case 'Point of sale':return counter()
    case 'Settings':return <SettingsDesk dirtyRef={dirtySettings} s={s} section={section} navigate={n=>go('Settings',n)} account={profile} go={go} save={save} busy={busy} preview={preview} testing={testing} receipt={receiptPreview} back={()=>go(previous.current)} logout={logout}/>
   }
 }
 const nav=(entry:typeof navigation[number])=>{const [p,I]=entry;return <button key={p} title={p} aria-label={p} aria-current={page===p||p==='Point of sale'&&page==='POS overview'?'page':undefined} onClick={()=>{if(p==='Orders')group('Orders');go(p)}}><I/><span>{p}</span>{p==='Orders'&&s.drafts.length>0&&<b className="orderCount">{s.drafts.length}</b>}</button>}
 const errorBox=error&&<div role="alert">{error} {!pending&&<button onClick={()=>location.reload()}>Reload</button>}</div>
 return <div className={'admin'+(collapsed?' folded':'')+(page==='Settings'?' configuring':'')+(open?' opened':'')}>
  {register?<>{!ready?<div className="operator">{errorBox||'Opening POS…'}</div>:<Register s={s} cart={cart} update={update} orders={orders} save={save} busy={busy||!!pending} 
   alert={<>{!popup&&errorBox}{pending&&<button disabled={busy} onClick={()=>save(pending.command,pending.request,pending.version)}>Retry request</button>}</>}
   edit={action} receipt={order=>pop({type:'receipt',order})} preview={preview} testing={testing} logout={logout}
   admin={()=>preview?go('Home'):location.assign('/admin/managed')} refresh={()=>load().catch(e=>warn(e.message))} />}</>:<>
  {open&&<button className="shade" aria-label="Close navigation" onClick={()=>menu(false)}/>}
  <aside>
    <div className="spread logo"><a href="/brightbilling"><img src="/assets/brand-icon.webp" alt="Bright Group"/><b>BillingSys</b></a>
    <button className="bare fold" aria-label="Toggle sidebar" onClick={()=>fold(!collapsed)}><PanelLeft/></button></div>
    <button className="navSearch" onClick={searchBox} aria-label="Search"><Search/><span>Search</span><kbd>Ctrl K</kbd></button>
    <nav aria-label="Store">{navigation.slice(0,2).map(nav)}{page==='Orders'&&<div className="subnav">{['Drafts','Abandoned checkouts'].map(n=><button key={n} onClick={()=>{query('');group(n);menu(false)}}>{n}</button>)}</div>}{nav(navigation[2])}
    <div className="subnav">{navigation.slice(11).map(nav)}</div>
    {navigation.slice(3,9).map(nav)}
    <button className="navGroup" aria-label="Manage sales channels" onClick={()=>go('Settings','Sales channels')}><span>Sales channels</span><ChevronRight/></button>
    <button title="Online Store" onClick={()=>go('Settings','Sales channels')}><Store/><span>Online Store</span></button>
    <button title="Agentic" onClick={()=>go('Settings','Sales channels')}><Bot/><span>Agentic</span></button>
    {nav(navigation[9])}
    <button className="navGroup" aria-label="Manage apps" onClick={()=>go('Settings','Apps')}><span>Apps</span><ChevronRight/></button></nav>
    <div className="bottom">{nav(navigation[10])}
      <StoreMenu stores={stores} active={storeId} s={s} low={low.length} go={go} account={profile} preview={preview} exit={logout}
       blocked={!!cart.lines.length||busy||!!pending||!ready} dirtyRef={dirtySettings} settings={section=>go('Settings',section)}
       select={switchStore} create={()=>{menu(false);pop({type:'store'})}}/>
    </div>
  </aside>
  <main className="desk">
    <div className="topLine"><button className="bare mobileNav" aria-label="Open navigation" onClick={()=>menu(true)}><Menu/></button>
     <span className="dot"/>{testing?'Test shop · Saved separately':preview?'Preview · Changes reset on reload':busy?'Saving…':!ready?'BillingSys':store.name}
     {preview?<a href="/billingsys/create">Get started <ArrowRight/></a>:<button className="bare" onClick={()=>{if(allowDeparture())logout()}}>Log out</button>}</div>
    <div className={'content '+(page==='Home'?'home':page==='Settings'?'settingsBody':['Products','Inventory','Orders','Transfers'].includes(page)?'wideList':'')}>
    {!popup&&errorBox}
    {pending&&<div className="notice">Save status unknown. Retry this request to check it safely. <button disabled={busy} onClick={()=>save(pending.command,pending.request,pending.version)}>Retry request</button></div>}
    {message&&!popup&&<div className="success" role="status">{message}<button className="bare" aria-label="Dismiss" onClick={()=>say('')}><X/></button></div>}
    <fieldset className="work" disabled={busy||!!pending}>{body()}</fieldset>
    </div>
  </main></>}
  {popup&&<Modal title={popup.type==='store'?'Create store':popup.type==='transfer'?(popup.selected?.number||'Create transfer'):popup.type==='custom'?'Add custom item':popup.type==='edit'?(popup.row?'Edit ':'Add ')+labels[popup.section]:popup.type==='search'?'Search':popup.type==='refund'?'Return entire order':'Order details'} close={close}>
   {errorBox}
   {popup.type==='store'&&<form className="form" onSubmit={e=>{
     e.preventDefault();save({action:'createStore',data:{name:new FormData(e.currentTarget).get('storeName')}})
   }}><p>This creates an empty store with its own products, customers, orders and settings under this account.{preview?' Preview stores reset on reload.':''}</p>
     <label>Store name<input name="storeName" maxLength={80} autoFocus required/></label>
     <div className="tools"><button type="button" onClick={close}>Cancel</button><button disabled={busy} className="primary">Create store</button></div></form>}
   {popup.type==='transfer'&&<TransferForm s={s} date={date} save={save} busy={busy} selected={popup.selected}/>}
   {popup.type==='search'&&results()}
   {popup.type==='custom'&&<form className="form" onSubmit={e=>{
     e.preventDefault()
     const fields=new FormData(e.currentTarget)
     const name=String(fields.get('customName')).trim()
     if(!name){warn('Enter an item name.');return}
     const item:Custom={custom:true,id:'custom-'+crypto.randomUUID(),name,price:Math.round(Number(fields.get('customPrice'))*100),qty:Number(fields.get('customQty'))}
     update({...cart,lines:[...cart.lines,item]});close()
   }}>
    <label>Item name<input autoFocus name="customName" required maxLength={100}/></label>
    <div className="two"><label>Price (₹)<input name="customPrice" type="number" min="0.01" step="0.01" max="1000000" placeholder="0.00" required/></label>
    <label>Quantity<input name="customQty" type="number" min="1" max="9999" defaultValue="1" required/></label></div>
    <p>For this order only. Custom items don’t change stock.</p>
    <div className="tools"><button type="button" onClick={close}>Cancel</button><button className="primary">Add item</button></div>
   </form>}
   {popup.type==='edit'&&<><form className="form" onSubmit={e=>submit(e,popup.section,popup.row)}>
    {editFields(popup.section,popup.row,store.industry)}
    <button className="primary" disabled={busy}>Save {labels[popup.section]}</button></form>
    {popup.section==='customers'&&popup.row&&<><h3>Purchase history</h3>{history(related('customers',popup.row.id))}</>}</>}
   {popup.type==='receipt'&&<><Paper r={popup.order} preview={preview||testing}/>{popup.order.staff&&<p>Sold by {popup.order.staff}</p>}{popup.order.shipping&&<p>Ship to {popup.order.shipping}</p>}{popup.order.reference&&<p className="orderMeta"><b>{popup.order.referenceLabel}</b> {popup.order.reference}</p>}{popup.order.note&&<p className="orderMeta"><b>Private note</b> {popup.order.note}</p>}{popup.order.tags&&<p className="orderMeta"><b>Tags</b> {popup.order.tags}</p>}<div className="tools">
    {s.customers.find(c=>c.id===popup.order.customer?.id)?.email&&<a href={'mailto:'+encodeURIComponent(s.customers.find(c=>c.id===popup.order.customer?.id)!.email)+'?subject='+encodeURIComponent(store.name+' receipt '+popup.order.number)+'&body='+encodeURIComponent(popup.order.lines.map(l=>l.qty+' × '+l.name+' '+cash(l.qty*l.price)).join('\n')+'\nDiscount '+cash(popup.order.reduction)+'\nTax '+cash(popup.order.tax||0)+'\nTotal '+cash(popup.order.total))}>Email receipt</a>}
    <button className="primary" onClick={()=>window.print()}><Printer/>Print / PDF</button>
    {!popup.order.ref&&!s.returns.includes(popup.order.id)&&<button onClick={()=>pop({...popup,type:'refund'})}>Return order</button>}
    <button onClick={close}>Done</button></div>{!popup.order.ref&&<WhatsAppOption/>}</>}
   {popup.type==='refund'&&<form className="form" onSubmit={e=>{e.preventDefault();save({action:'return',data:{id:popup.order.id,confirmed:true,reason:new FormData(e.currentTarget).get('reason')}})}}>
    <p>Restock catalogue items from {popup.order.number} and record a refund of {cash(popup.order.total)}. This cannot be undone. No funds will be transferred.</p>
    <label>Reason<input name="reason" required maxLength={200}/></label>
    <label className="check"><input required type="checkbox"/>{preview||testing?'Simulate a full refund':'I have already refunded the customer.'}</label>
    <button className="primary" disabled={busy}>Record return</button></form>}
  </Modal>}
 </div>
}
