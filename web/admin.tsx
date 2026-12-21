import {Reports} from './reports'
import {useEffect,useState,useRef, type ReactNode,type FormEvent} from 'react'
import {Catalogue,OrderList,TransferList,TransferForm,WhatsAppOption} from './commerce'
import type {Transfer} from '../lib/retail.mjs'
import {Boxes,ArrowLeftRight,Home,ShoppingBag,Tag,Users,Gauge,BadgePercent,Files,Globe2,ChartColumn,Settings as Gear,Search,Store,Bot,LockKeyhole,PanelLeft,ChevronRight,LogOut,Plus,Minus,Printer,X,ArrowRight,CreditCard,ReceiptText,Package,WalletCards,ShoppingBasket,Download,Menu,ScanBarcode} from 'lucide-react'
import {apply,initial,sampleStore,quote,type Kind,type Custom,type Row,type Sale,type Receipt,type State,type Command,type Settings,type Summary} from '../lib/retail.mjs'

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
const current=():Page=>location.hash==='#pos-overview'?'POS overview':navigation.find(([p])=>p.toLowerCase().replaceAll(' ','-')===location.hash.slice(1))?.[0]||'Home'
const seed=()=>sampleStore(new URLSearchParams(location.search).get('industry')||'')
function download(rows:(string|number)[][],name:string){
 const csv=rows.map(row=>row.map(v=>'"'+(typeof v==='string'&&/^\s*[=+@-]/.test(v)?"'":'')+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')
 const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8;'}))
 const a=document.createElement('a');a.href=url;a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function Paper({r,preview}:{r:Receipt,preview:boolean}){
 return <div className={'paperReceipt '+(r.shop.width==='58 mm'?'smallPaper':r.shop.width==='A4'?'a4':'')}>
  {preview&&<b>PREVIEW · SAMPLE ONLY</b>}
  <h2>{r.shop.name}</h2><p>{r.shop.address}<br/>{r.shop.phone}</p>
  <b>{r.ref?'Return':'Receipt'} {r.number}</b><p>{date(r.created)} IST</p>
  {r.ref&&<p>Against {r.ref} · {r.reason}</p>}
  {r.customer&&<p>{r.customer.name}</p>}
  <hr/>{r.lines.map(l=><div key={l.id} className="spread"><span>{l.name}{r.shop.showSku&&l.sku?' · '+l.sku:''}<br/>{l.qty} × {cash(l.price)}</span><strong>{cash(l.qty*l.price*(r.ref?-1:1))}</strong></div>)}<hr/>
  <div className="spread">Subtotal <b>{cash(r.subtotal)}</b></div>
  {r.discount&&<div className="spread">{r.discount.name}<b>{cash(-r.reduction)}</b></div>}
  <div className="spread"><b>Total · {r.method}</b><b>{cash(r.total)}</b></div>
  <p>{r.shop.footer}</p><small>Non-GST receipt · Not a tax invoice</small>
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
function SettingsForm({s,save,busy}:{s:Settings,save:(x:Settings)=>void,busy:boolean}){
 const [v,set]=useState(s)
 const field=(key:'name'|'address'|'phone'|'footer'|'prefix',label:string,max:number)=><label>{label}<input maxLength={max} value={v[key]} required={key==='name'||key==='prefix'} onChange={e=>set({...v,[key]:e.target.value})}/></label>
 const sample={shop:v,number:v.prefix+'-00001',method:v.methods[0],created:new Date().toISOString(),lines:[{name:'Sample item',sku:'SKU001',price:10000,qty:2,id:'example'}],subtotal:20000,total:20000,reduction:0,id:'sample'}
 return <div className="posLayout"><form className="panel form" onSubmit={e=>{e.preventDefault();save(v)}}>
 <h2>Store details</h2>
 <label>Industry<select value={v.industry||industries[0][0]} onChange={e=>set({...v,industry:e.target.value})}>{industries.map(([name])=><option key={name}>{name}</option>)}</select></label>
 <small>{profileFor(v.industry)[3]}</small>{field('name','Store name',80)}{field('address','Address',240)}{field('phone','Contact mobile',16)}
 <div className="two"><label>Currency<input readOnly value="INR · India"/></label><label>Low stock alert<input type="number" min={0} max={10000} value={v.threshold} onChange={e=>set({...v,threshold:Number(e.target.value)})}/></label></div>
 <hr/><h2>Receipt builder</h2>
 <div className="two">{field('prefix','Receipt prefix',8)}<label>Paper width<select value={v.width} onChange={e=>set({...v,width:e.target.value})}><option>58 mm</option><option>80 mm</option><option>A4</option></select></label></div>
 {field('footer','Footer message',200)}
 <label className="check"><input type="checkbox" checked={v.showSku} onChange={e=>set({...v,showSku:e.target.checked})}/>Show SKU on receipts</label>
 <hr/><h2>Payment records</h2><p>Record funds received separately. No payment gateway is connected.</p>
 <div className="tools">{['Cash','UPI','Card'].map(m=><label className="check" key={m}><input type="checkbox" checked={v.methods.includes(m)} onChange={e=>set({...v,methods:e.target.checked?[...v.methods,m]:v.methods.filter(t=>t!==m)})}/>{m}</label>)}</div>
 <button className="primary" disabled={busy||!v.methods.length}>Save settings</button></form>
 <div className="panel previewPane"><h2>Receipt preview</h2><Paper r={sample} preview/></div></div>
}
type Props={testing?:boolean,preview:boolean,api:(x:object)=>Promise<any>,logout:()=>void}
type Popup={type:'transfer',selected?:Transfer}|{type:'edit',section:Kind,row?:Row}|{type:'receipt'|'refund',order:Receipt}|{type:'search'|'custom'}
export function Admin({testing=false,preview,api,logout}:Props){
 const [page,setPage]=useState<Page>(current),[s,setState]=useState<State>(preview?seed:initial)
 const [version,setVersion]=useState(0),[orders,setOrders]=useState<Receipt[]>([])
 const [busy,wait]=useState(false),[ready,setReady]=useState(preview),[error,warn]=useState(''),[message,say]=useState('')
 const [popup,pop]=useState<Popup|null>(null),[collapsed,fold]=useState(false),[open,menu]=useState(false)
 const [q,query]=useState(''),[search,searchAll]=useState(''),[filter,choose]=useState('All')
 const [cart,update]=useState<Sale>({lines:[]}),[method,pay]=useState('Cash'),[paid,confirm]=useState(false)
 const [pending,retry]=useState<{command:Command,request:string,version:number}|null>(null)
 const lock=useRef(false)
 const {settings:store}=s, kind=sections[page], term=q.trim().toLowerCase()
 const matches=(...values:unknown[])=>values.join(' ').toLowerCase().includes(term)
 function close(){if(!lock.current){pop(null);warn('')}}
 function go(p:Page){pageRef.current=p;confirm(false);menu(false);pop(null);location.hash=p.toLowerCase().replaceAll(' ','-');setPage(p);query('');choose('All');warn('');say('');window.scrollTo(0,0)}
 const pageRef=useRef(page)
 pageRef.current=page
 function searchBox(){searchAll('');pop({type:'search'})}
 useEffect(()=>{
   const route=()=>{if(current()===pageRef.current)return;confirm(false);setPage(current());query('');choose('All');pop(null);menu(false)}
   const key=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!document.querySelector('dialog[open]'))searchBox()}}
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
   setState(data.state);setVersion(data.version);setOrders(history.map((r:{receipt:Receipt})=>r.receipt))
   setReady(true);pay(data.state.settings.methods[0]);confirm(false)
 }
 useEffect(()=>{if(!preview)load().catch(e=>warn(e.message))},[])
 async function save(command:Command,request=crypto.randomUUID() as string,rev=version){
   if(lock.current||pending&&request!==pending.request)return
   lock.current=true;wait(true);warn('');say('')
   let receipt:Receipt|null=null
   try{
     if(preview){
       const result=apply(s,command,request,new Date().toISOString(),orders.find(r=>r.id===(command.data as Row).id))
       setState(result.state);setVersion(version+1);receipt=result.receipt
       if(receipt)setOrders([receipt,...orders])
       if(command.action==='settings')pay(result.state.settings.methods[0]);confirm(false)
     }else{
       const result=await api({action:'write',command,version:rev,request})
       receipt=result.receipt
       await load()
     }
     if(page==='Point of sale'&&command.action==='save'&&command.section==='customers'&&!(command.data as Row).id)
       update(prev=>({...prev,customer:request}))
     retry(null);pop(receipt?{type:'receipt',order:receipt}:null)
     if(['draft','sale'].includes(command.action)){update({lines:[]});confirm(false)}
     say(command.action==='draft'?'Draft saved in Orders.':preview?'Updated in this preview.':'Saved.')
   }catch(e){
     const err=e as Error&{status?:number}
     if(!preview&&(!err.status||err.status>=500)){retry({command,request,version:rev});pop(null)}
     else retry(null)
     warn(err.message)
   }finally{lock.current=false;wait(false)}
 }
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
 const today=orders.filter(r=>day(r.created)===day(new Date().toISOString()))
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
     ['Design your receipt','Set the store name, paper size and footer.','Edit receipt',()=>go('Settings'),ReceiptText],
     ['Take a payment','Choose cash, UPI or card to record a sale.','Open counter',()=>go('Point of sale'),WalletCards],
     ['Build a customer list','Link customers to their purchase history.','Add customer',()=>action('customers'),Users],
     ['Set up discounts','Offer a fixed amount or a percentage off.','Create discount',()=>action('discounts'),BadgePercent],
     ['Review sales','Track net sales, returns and popular items.','View reports',()=>go('Analytics'),ChartColumn]
   ] as const
   return <>
    <div className="welcome"><h1>Welcome to BillingSys<br/>Let’s set up <button className="link" onClick={()=>go('Settings')}>{store.name}</button></h1>
    <button className="command" onClick={searchBox}><Search/>Search products, customers and orders<kbd>Ctrl K</kbd></button></div>
    {!!orders.length&&<div className="metrics">{metric('Sales today',cash(value(today)))}{metric('Orders today',today.filter(r=>!r.ref).length)}{metric('Low stock',low.length)}</div>}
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
      {k==='products'?<><span className={!r.unlimited&&r.stock<=store.threshold?'badge low':'badge'}>{r.unlimited?'Untracked':r.stock+' in stock'}</span><strong>{cash(r.price)}</strong></>:k==='notes'?<button disabled={r.archived||r.description.length>200} title="Footers can have up to 200 characters" onClick={()=>save({action:'settings',data:{...store,footer:r.description}})}>Use as footer</button>:<span>{cash(value(related(k,r.id)))} sales</span>}
      <button onClick={()=>action(k,r)}>Edit</button><button disabled={busy} onClick={()=>save({action:'archive',section:k,data:{id:r.id}})}>{r.archived?'Restore':'Archive'}</button>
    </div>):empty('No '+labels[k]+' records in this view.')}</section></>
 }
 function ordersPage(){
   const drafts=s.drafts.length>0&&(<section className="panel"><h2>Drafts</h2>{tableSearch('Search drafts')}{s.drafts.filter(d=>matches(d.reference,d.tags,d.note,d.customer?.name,d.lines.map(l=>l.name).join(' '))).map(d=><div key={d.id} className="record"><div>{d.customer?.name||'Walk-in'}<small>{date(d.created)}</small>{d.reference&&<small>{d.referenceLabel} · {d.reference}</small>}{d.tags&&<small>{d.tags}</small>}</div><b>{cash(d.total)}</b>
     <button disabled={!!cart.lines.length} onClick={()=>{update({draft:d.id,reference:d.reference,note:d.note,tags:d.tags,lines:d.lines.map(l=>l.custom?l:{id:l.id,qty:l.qty}),customer:d.customer?.id,discount:d.discount?.id,campaign:d.campaign?.id,market:d.market?.id});go('Point of sale')}}>Resume</button>
     <button disabled={busy||cart.draft===d.id} onClick={()=>save({action:'dropDraft',data:{id:d.id}})}>Discard</button></div>)}
     {!!cart.lines.length&&<p>Finish or clear the open sale before resuming another draft.</p>}</section>)
   return <OrderList orders={orders} s={s} cash={cash} date={date} download={download} drafts={drafts}
    create={()=>go('Point of sale')} open={order=>pop({type:'receipt',order})}/>
 }
 function counter(){
   const [industry,fieldName,hint]=profileFor(store.industry)
   let summary:Summary|undefined,issue=''
   if(cart.lines.length)try{summary=quote(s,cart)}catch(e){issue=(e as Error).message}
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
     <button onClick={()=>{go('Point of sale');pop({type:'custom'})}}><Plus/>Custom item</button></div>
   }}/>
   return <div className="orderEditor"><button className="link" onClick={()=>go('POS overview')}>← Point of sale</button>
    {heading(cart.draft?'Edit draft':'Create order',<><button onClick={()=>go('Orders')}><ShoppingBag/>View orders</button><button onClick={()=>action('products')}><Plus/>Add product</button></>)}
    <div className="billLayout"><div className="billMain"><section><h2>Products</h2><form onSubmit={e=>{e.preventDefault();const item=items.find(r=>r.sku.toLowerCase()===term)||items[0];if(term&&item){adjust(item,1);query('')}}}>{tableSearch('Scan SKU or search products')}</form>
    <button className="customLine" disabled={busy||cart.lines.length>=100} onClick={()=>{warn('');pop({type:'custom'})}}><Plus/>Custom item</button> <button className="link" onClick={()=>go('Settings')}>{industry} · Change</button>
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
    <button className="primary" disabled={busy||!paid||!summary} onClick={()=>save({action:'sale',data:{...cart,method,total:summary!.total,confirmed:paid}})}>Record sale <ArrowRight/></button></div>
    <p>Non-GST receipts only. No funds are collected.</p><WhatsAppOption/></section></div>
    <section className="customerRail">    <h2>Contact details</h2><div className="contactFields">{link('customer','customers','Customer')}<button className="link" onClick={()=>action('customers')}><Plus/>New customer</button><hr/><h2>Order details</h2>{link('market','markets','Market')}{link('campaign','campaigns','Campaign')}</div>
    <label>{fieldName}<input maxLength={100} value={cart.reference||''} placeholder={hint} onChange={e=>update({...cart,reference:e.target.value})}/></label>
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
    case 'Settings':return <>{heading('Settings')}<SettingsForm s={store} busy={busy} save={data=>save({action:'settings',data})}/></>
   }
 }
 const nav=(entry:typeof navigation[number])=>{const [p,I]=entry;return <button key={p} title={p} aria-label={p} aria-current={page===p||p==='Point of sale'&&page==='POS overview'?'page':undefined} onClick={()=>go(p==='Point of sale'?'POS overview':p)}><I/><span>{p}</span></button>}
 const errorBox=error&&<div role="alert">{error} {!pending&&<button onClick={()=>location.reload()}>Reload</button>}</div>
 return <div className={'admin'+(collapsed?' folded':'')+(open?' opened':'')}>
  {open&&<button className="shade" aria-label="Close navigation" onClick={()=>menu(false)}/>}
  <aside>
    <div className="spread logo"><a href="/brightbilling"><img src="/assets/brand-icon.webp" alt="Bright Group"/><b>BillingSys</b></a>
    <button className="bare fold" aria-label="Toggle sidebar" onClick={()=>fold(!collapsed)}><PanelLeft/></button></div>
    <button className="navSearch" onClick={searchBox} aria-label="Search"><Search/><span>Search</span><kbd>Ctrl K</kbd></button>
    <nav aria-label="Store">{navigation.slice(0,3).map(nav)}
    <div className="subnav">{navigation.slice(11).map(nav)}</div>
    {navigation.slice(3,9).map(nav)}
    <small>Sales channels</small>{nav(navigation[9])}
    <button disabled title="Coming later"><Store/><span>Online Store</span><LockKeyhole/></button>
    <button disabled title="Coming later"><Bot/><span>Agentic</span><LockKeyhole/></button></nav>
    <div className="bottom">{nav(navigation[10])}<button className="profile" onClick={logout} title={preview?'Exit preview':'Log out'}><i>{store.name.slice(0,2).toUpperCase()}</i><span>{store.name}</span><LogOut/></button></div>
  </aside>
  <main className="desk">
    <div className="topLine"><button className="bare mobileNav" aria-label="Open navigation" onClick={()=>menu(true)}><Menu/></button>
     <span className="dot"/>{testing?'Test shop · Saved separately':preview?'Preview · Changes reset on reload':busy?'Saving…':!ready?'BillingSys':products.some(p=>p.unlimited||p.stock)?'Ready to bill':'Add stock to start billing'}
     {preview?<a href="/billingsys/create">Get started <ArrowRight/></a>:<button className="bare" onClick={logout}>Log out</button>}</div>
    <div className={'content '+(page==='Home'?'home':['Products','Inventory','Orders','Transfers'].includes(page)?'wideList':'')}>
    {!popup&&errorBox}
    {pending&&<div className="notice">Save status unknown. Retry this request to check it safely. <button disabled={busy} onClick={()=>save(pending.command,pending.request,pending.version)}>Retry request</button></div>}
    {message&&!popup&&<div className="success" role="status">{message}<button className="bare" aria-label="Dismiss" onClick={()=>say('')}><X/></button></div>}
    <fieldset className="work" disabled={busy||!!pending}>{body()}</fieldset>
    </div>
  </main>
  {popup&&<Modal title={popup.type==='transfer'?(popup.selected?.number||'Create transfer'):popup.type==='custom'?'Add custom item':popup.type==='edit'?(popup.row?'Edit ':'Add ')+labels[popup.section]:popup.type==='search'?'Search':popup.type==='refund'?'Return entire order':'Order details'} close={close}>
   {errorBox}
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
   {popup.type==='receipt'&&<><Paper r={popup.order} preview={preview||testing}/>{popup.order.reference&&<p className="orderMeta"><b>{popup.order.referenceLabel}</b> {popup.order.reference}</p>}{popup.order.note&&<p className="orderMeta"><b>Private note</b> {popup.order.note}</p>}{popup.order.tags&&<p className="orderMeta"><b>Tags</b> {popup.order.tags}</p>}<div className="tools">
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
