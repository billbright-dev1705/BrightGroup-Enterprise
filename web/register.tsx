import {useEffect,useState,type ReactNode,type FormEvent} from 'react'
import {Home,ShoppingBag,Tag,Users,Ellipsis,Search,Trash2,ArrowLeft,Plus,Minus,UserRoundPlus,Truck,Mail,Gift,Percent,UserRoundCheck,Box,ChevronRight,ReceiptText,Clock3,Wallet,CreditCard,Smartphone,Check,ArrowUpRight,LogOut} from 'lucide-react'
import {profileFor} from '../lib/industries.mjs'
import {quote,validateCheckout,type State,type Sale,type Command,type Row,type Receipt,type Summary,type Kind,type Line} from '../lib/retail.mjs'
type Draft=State['drafts'][number]
export function abandoned(d:Draft){return d.checkout&&(d.abandoned||Date.now()-Date.parse(d.created)>=1800000)}
export function restoreCart(d:Draft):Sale{
 return {draft:d.id,customer:d.customer?.id,discount:d.discount?.id,manual:d.manual,reference:d.reference,fulfillment:d.fulfillment,shipping:d.shipping,
  staff:d.staff,market:d.market?.id,campaign:d.campaign?.id,note:d.note,tags:d.tags,lines:d.lines.map(l=>l.custom?l:{id:l.id,qty:l.qty})}
}
type Props={start:string,s:State,cart:Sale,update:(c:Sale)=>void,orders:Receipt[],save:(c:Command)=>Promise<string|undefined>,busy:boolean,alert:ReactNode,
 edit:(k:Kind,r?:Row)=>void,receipt:(r:Receipt)=>void,preview:boolean,testing:boolean,logout:()=>void,admin:()=>void,refresh:()=>void}
const cash=(v:number)=>(v/100).toLocaleString('en-IN',{style:'currency',currency:'INR'})
const stamp=(s:string)=>new Date(s).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'})
const tabs=[['Home',Home],['Orders',ShoppingBag],['Discounts',Tag],['Customers',Users],['More',Ellipsis]] as const
const tiles=[['Add custom sale',Box],['Apply discount',Percent],['Ship all items',Truck],['Attribute sale',UserRoundCheck],['Email to customer',Mail],['Add gift card',Gift]] as const
const initials=(n:string)=>n.split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase()
const active=(r:Row)=>!r.archived
export function Register({start,s,cart,update,orders,save,busy,alert,edit,receipt,preview,testing,logout,admin,refresh}:Props){
 const scanning=start.startsWith('search:')
 const [page,setPage]=useState(scanning?'Search':start==='custom'?'Add custom sale':'Home'),[query,search]=useState(scanning?start.slice(7):''),[menu,more]=useState(false),[issue,warn]=useState(''),[message,tell]=useState('')
 const [filter,choose]=useState('Sales'),[method,pay]=useState(s.settings.methods[0]),[received,tender]=useState(''),[card,gift]=useState('')
 const [percent,unit]=useState(false),[mobileCart,expand]=useState(false)
 const {settings:shop}=s,lines=cart.lines,customer=s.customers.find(r=>r.id===cart.customer),code=s.discounts.find(r=>r.id===cart.discount)
 const count=lines.reduce((n,l)=>n+l.qty,0),key=query.trim().toLowerCase()
 const match=(...v:(string|undefined)[])=>v.some(x=>x?.toLowerCase().includes(key))
 const products=s.products.filter(r=>active(r)&&match(r.sku,r.name))
 const customers=s.customers.filter(r=>active(r)&&(match(r.name,r.phone,r.email)||!!r.phone&&!!key.replace(/\D/g,'')&&r.phone.includes(key.replace(/\D/g,'').slice(-10))))
 const deals=s.discounts.filter(r=>active(r)&&match(r.name))
 const sales=orders.filter(o=>!o.ref),net=orders.reduce((n,r)=>n+r.total,0)
 const draft=s.drafts.find(d=>d.id===cart.draft)
 const isGift=lines.some(l=>l.custom&&l.gift)
 let summary:Summary|undefined,problem=''
 try{if(count)summary=quote(s,cart)}catch(e){problem=(e as Error).message}
 const total=summary?.total||0
 const change=(patch:Partial<Sale>)=>{update({...cart,...patch});warn('');tell('')}
 function go(next:string){setPage(next);more(false);search('');expand(false);warn('');tell('')}
 function clear(){update({lines:[]});go('Home')}
 function quantity(id:string,d:number){
   const product=s.products.find(r=>r.id===id),line=lines.find(l=>l.id===id)
   const qty=(line?.qty||0)+d
   if(line?.custom&&line.gift&&qty>1){warn('Sell one gift card at a time.');return}
   if(qty>9999||product&&!product.unlimited&&qty>product.stock){warn('No more stock available.');return}
   if(!line&&(isGift||lines.length>=100)){warn('Complete the current cart first.');return}
   change({lines:line?lines.map(l=>l.id===id?{...l,qty}:l).filter(l=>l.qty>0):[...lines,{id,qty}]})
 }
 function openOrders(view:string){choose(view);go('Orders')}
 async function keep(){
   if(!summary)return
   expand(false);more(false)
   if(await save({action:'draft',data:cart})){openOrders('Drafts');tell('Saved as a draft.')}
 }
 async function checkout(){
   if(!summary)return
   try{validateCheckout(s,cart,summary)}catch(e){expand(false);warn((e as Error).message);return}
   expand(false)
   if(await save({action:'checkout',data:cart})){
    pay(shop.methods[0]);tender('');gift('');go('Checkout')
   }
 }
 async function back(){
   if(page==='Checkout'&&draft?.checkout&&!(await save({action:'abandon',data:{id:draft.id}})))return
   go('Home')
 }
 async function finish(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   if(!summary||!draft?.checkout)return
   if(await save({action:'sale',data:{...cart,total,method,confirmed:true,card}}))go('Home')
 }
 useEffect(()=>{
   const before=(e:BeforeUnloadEvent)=>{if(count&&!draft?.checkout){e.preventDefault();e.returnValue=true}}
   window.addEventListener('beforeunload',before)
   return ()=>window.removeEventListener('beforeunload',before)
 },[count,draft])
 useEffect(()=>{if(!count&&page==='Checkout')go('Home')},[count])
 useEffect(()=>{if(customer&&page==='Add customer')go('Home')},[cart.customer])
 const empty=(label:string)=><p className="tillEmpty">{label}</p>
 const field=(placeholder:string)=><label className="tillSearch"><Search/><input autoFocus type="search" aria-label={placeholder} value={query} placeholder={placeholder} onChange={e=>search(e.target.value)} onKeyDown={e=>{
    if(e.key==='Enter'&&page==='Search'){
     const item=products.find(r=>r.sku.toLowerCase()===key)||(products.length===1?products[0]:undefined)
     if(item){quantity(item.id,1);search('')}
    }
 }}/></label>
 const name=(l:Line)=>l.custom?l.name:s.products.find(r=>r.id===l.id)?.name||'Unavailable'
 const value=(l:Line)=>(l.custom?l.price:s.products.find(r=>r.id===l.id)?.price||0)*l.qty
 const locked=page==='Checkout'
 const ordersFor=(id:string)=>sales.filter(r=>r.customer?.id===id&&!s.returns.includes(r.id)).length
 const customerRow=(r:Row)=><><i className="tillAvatar">{initials(r.name)}</i><span><b>{r.name}</b><small>{[r.phone,r.email].filter(Boolean).join(' · ')}</small><small>{ordersFor(r.id)} {ordersFor(r.id)===1?'order':'orders'} · {r.points||0} {r.points===1?'point':'points'}</small></span></>
 const moneyForm=(e:FormEvent<HTMLFormElement>)=>{
   e.preventDefault()
   const fields=new FormData(e.currentTarget),amount=Math.round(Number(fields.get('amount'))*100)
   if(page==='Apply discount'){
    if(percent&&amount>10000||!percent&&summary&&amount>summary.subtotal){warn('Discount exceeds the sale amount.');return}
    change({manual:{kind:percent?'Percent':'Fixed',value:amount},discount:undefined})
   }else{
    const gift=page==='Add gift card'
    change({lines:[...lines,{custom:true,id:'custom-'+crypto.randomUUID(),qty:1,price:amount,name:gift?'Gift card':String(fields.get('name')).trim(),gift}]})
   }
   go('Home')
 }
 function details(){
  switch(page){
  case 'Home':return <>
    <button className="tillSearch" onClick={()=>go('Search')}><Search/>Search products by name or SKU</button>
    <div className="tillTiles">{tiles.map(([label,Icon])=><button key={label} onClick={()=>go(label)}><Icon/><span>{label}</span></button>)}</div>
   </>
  case 'Search':return <>{field('Search by name or SKU')}<div className="tillList">{products.map(r=>
    <button key={r.id} onClick={()=>quantity(r.id,1)} disabled={!r.unlimited&&!r.stock}><i className="tillAvatar"><Box/></i><span><b>{r.name}</b><small>{r.sku} · {r.unlimited?'Untracked':r.stock+' available'}</small></span><b>{cash(r.price)}</b><Plus/></button>)}
    {!products.length&&empty('No matching products. Add products in the admin workspace.')}</div></>
  case 'Customers':case 'Add customer':return <>
    {field('Search by phone, name or email')}
    <button className="tillBlue" onClick={()=>edit('customers')}><UserRoundPlus/>Create customer</button>
    <small>One point per purchase over ₹200 after discounts, before taxes. Points have no cash value.</small>
    <div className="tillList">{customers.map(r=><div className="tillPerson" key={r.id}><button className={customer?.id===r.id?'picked':''} onClick={()=>{change({customer:r.id});go('Home')}}>{customerRow(r)}<ChevronRight/></button>
     {page==='Customers'&&<button onClick={()=>edit('customers',r)}>Edit</button>}</div>)}
     {!customers.length&&empty('No matching customers.')}</div></>
  case 'Orders':{
    const visible=orders.filter(r=>match(r.number,r.customer?.name,r.reference,r.method,r.staff))
    const drafts=s.drafts.filter(d=>(filter==='Drafts'?!d.checkout:filter==='In progress'?d.checkout&&!abandoned(d):abandoned(d))&&match(d.customer?.name||'Walk-in',d.reference,...d.lines.map(l=>l.name)))
    return <><div className="tillMetrics"><span>Orders<b>{sales.length}</b></span><span>Returns<b>{orders.length-sales.length}</b></span><span>Net sales<b>{cash(net)}</b></span></div>
     <div className="tillPills">{['Sales','Drafts','Abandoned checkouts','In progress'].map(n=><button key={n} className={filter===n?'on':''} onClick={()=>{choose(n);search('')}}>{n}</button>)}</div>
     {field('Find orders or customers')}
     <div className="tillList">{filter==='Sales'?visible.length?visible.map(r=><button key={r.id} onClick={()=>receipt(r)}><ReceiptText/><span><b>{r.number} · {r.customer?.name||'Walk-in'}</b><small>{stamp(r.created)} · {r.method} · {r.ref?'Return':s.returns.includes(r.id)?'Returned':'Paid'}</small></span>{cash(r.total)}<ChevronRight/></button>):empty('No orders yet.'):
      drafts.length?drafts.map(d=><button key={d.id} onClick={()=>{if(count&&cart.draft!==d.id){warn('Save or clear your cart first.');return}update(restoreCart(d));go('Home')}}><Clock3/><span><b>{d.customer?.name||'Walk-in'}</b><small>{stamp(d.created)} · {d.lines.length} {d.lines.length===1?'item':'items'}</small></span>{cash(d.total)}<ChevronRight/></button>):empty('No matching carts.')}</div></>
   }
  case 'Add custom sale':case 'Add gift card':{
    const gift=page==='Add gift card'
    if(s.preferences?.disableCustom)return empty('Custom items are disabled in Checkout settings.')
    if(gift&&count||isGift)return empty('Gift cards are sold separately. Finish this cart first.')
    return <form className="tillForm" onSubmit={moneyForm}>{gift?<p>Sell a store gift card. Its code appears on the paid receipt and can be used at checkout in this store.</p>:<label>Item name<input autoFocus required maxLength={100} name="name" pattern=".*\S.*"/></label>}
     <label>{gift?'Gift card value':'Price'} (₹)<input type="number" min=".01" max="1000000" step=".01" required name="amount"/></label><button className="tillBlue">Add to cart</button></form>
   }
  case 'Discounts':case 'Apply discount':return <>
   {page==='Discounts'?<>{field('Search discount codes')}<button className="tillBlue" onClick={()=>edit('discounts')}><Plus/>Create discount</button><button onClick={()=>go('Apply discount')}>Manual discount</button></>:
    <form className="tillForm" onSubmit={moneyForm}>
     <div className="tillPills"><button type="button" className={!percent?'on':''} onClick={()=>unit(false)}>Amount (₹)</button><button type="button" className={percent?'on':''} onClick={()=>unit(true)}>Percentage (%)</button></div>
     <label>{percent?'Percentage (%)':'Amount (₹)'}<input type="number" min=".01" step=".01" name="amount" required max={percent?100:1000000}/></label><button className="tillBlue">Apply discount</button>
    </form>}
   {(cart.discount||cart.manual)&&<button onClick={()=>{change({discount:undefined,manual:undefined});go('Home')}}>Remove discount</button>}
   <div className="tillList">{deals.map(d=><button key={d.id} onClick={()=>{change({discount:d.id,manual:undefined});go('Home')}}><Tag/><span>{d.name}</span>{d.kind==='Percent'?d.value/100+'%':cash(d.value)}<ChevronRight/></button>)}</div></>
  case 'Ship all items':return s.preferences?.delivery?<form className="tillForm" onSubmit={e=>{e.preventDefault();change({shipping:String(new FormData(e.currentTarget).get('address')),fulfillment:'Delivery'});go('Home')}}>
    <label>Delivery address<textarea required name="address" maxLength={350} defaultValue={cart.shipping}/></label><small>Records delivery instructions for the store. No courier is booked.</small><button className="tillBlue">Ship all items</button><button type="button" onClick={()=>{change({shipping:'',fulfillment:'In store'});go('Home')}}>Switch to in-store</button></form>:empty('Enable Local delivery in Settings → Shipping and delivery first.')
  case 'Attribute sale':case 'Cart details':return <form className="tillForm" onSubmit={e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);change({staff:String(f.get('staff')),reference:String(f.get('reference')),note:String(f.get('note')),tags:String(f.get('tags')),market:String(f.get('market')||''),campaign:String(f.get('campaign')||'')});go('Home')
   }}>
    <label>Sold by<input maxLength={80} placeholder="Staff name" list="cashiers" name="staff" defaultValue={cart.staff}/><datalist id="cashiers">{s.preferences?.staff?.map(m=><option key={m.email}>{m.email}</option>)}</datalist></label>
    <label>{s.preferences?.referenceLabel||profileFor(shop.industry)[1]||'Order reference'}<input name="reference" maxLength={100} defaultValue={cart.reference}/></label>
    <label>Market<select name="market" defaultValue={cart.market||''}><option value="">None</option>{s.markets.filter(active).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <label>Campaign<select name="campaign" defaultValue={cart.campaign||''}><option value="">None</option>{s.campaigns.filter(active).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <label>Tags<input name="tags" maxLength={200} defaultValue={cart.tags}/></label>
    <label>Private note<textarea name="note" maxLength={500} defaultValue={cart.note}/></label><button className="tillBlue">Save details</button></form>
  case 'Email to customer':return !customer?.email?<><p>Select a customer with an email address.</p><button className="tillBlue" onClick={()=>go('Add customer')}>Add customer</button></>:!summary?empty('Add items first.'):<> <p>Review the cart in your email app before sending to {customer.email}.</p>
    <a className="tillBlue" href={'mailto:'+encodeURIComponent(customer.email)+'?subject='+encodeURIComponent(shop.name+' · Cart summary')+'&body='+encodeURIComponent(summary.lines.map(l=>l.qty+' × '+l.name+' '+cash(l.price*l.qty)).join('\n')+'\nDiscount '+cash(summary.reduction)+'\nTaxes '+cash(summary.tax||0)+'\nTotal '+cash(total))}>Open email draft <ArrowUpRight/></a></>
  case 'Checkout':return <form className="tillForm" onSubmit={finish}>
    <small>Amount due</small><strong>{cash(total)}</strong>
    {[...shop.methods,...(!isGift&&s.giftCards?.some(c=>c.balance)?['Gift card']:[])].map(m=><button key={m} className={method===m?'tillMethod on':'tillMethod'} type="button" onClick={()=>{pay(m);tender('')}}>{m==='Cash'?<Wallet/>:m==='UPI'?<Smartphone/>:m==='Card'?<CreditCard/>:<Gift/>}{m}{method===m&&<Check/>}</button>)}
    {method==='Cash'?<><label>Cash received (₹)<input type="number" min={total/100} step=".01" value={received} placeholder={String(total/100)} onChange={e=>tender(e.target.value)}/></label><p>Change {cash(Math.max(0,Math.round(Number(received)*100)-total))}</p></>:method==='Gift card'?<label>Store gift card code<input required maxLength={16} minLength={16} value={card} onChange={e=>gift(e.target.value.trim().toUpperCase())}/></label>:<p>Verify the {method} payment on your own device first. This register records the payment only.</p>}
    <label className="tillConfirm" key={method}><input type="checkbox" required/>{testing||preview?'Simulate payment':method==='Gift card'?'Redeem this balance':'I received '+cash(total)+' by '+method}</label>
    <button disabled={busy||!draft||!summary} className="tillBlue">Complete sale · {cash(total)}</button>
   </form>
  case 'More':return <div className="tillList"><h2>{shop.name}</h2><button onClick={()=>openOrders('Drafts')}><Clock3/>Load draft order</button>
   <button onClick={()=>openOrders('Abandoned checkouts')}><ShoppingBag/>Abandoned checkouts</button>
   <button onClick={()=>{if(!preview)refresh();tell(preview?'Preview uses sample data.':'Refresh requested.')}}><ReceiptText/>Refresh store</button>
   <button onClick={admin}><ArrowUpRight/>Back to admin</button><button onClick={logout}><LogOut/>{preview?'Exit preview':'Log out'}</button></div>
  }
 }
 return <div className={'till'+(mobileCart?' seeCart':'')}>
  <nav aria-label="POS">{tabs.map(([n,I])=><button key={n} aria-label={n} title={n} disabled={busy||locked} aria-current={n===page?'page':undefined} onClick={()=>go(n)}><I/><span>{n}</span></button>)}
   <button className="tillStore" title={shop.name} aria-label="Store menu" disabled={locked} onClick={()=>go('More')}>{shop.logo?<img src={shop.logo} alt=""/>:initials(shop.name)}</button>
  </nav>
  <main className="tillMain" key={page}>
   {page!=='Home'&&<div className="tillHeading"><button aria-label="Back" onClick={back} disabled={busy}><ArrowLeft/></button><h1>{page}</h1></div>}
   {alert}{(issue||problem)&&<div role="alert">{issue||problem}</div>}{message&&<p role="status">{message}</p>}
   <fieldset disabled={busy} key={page}>{details()}</fieldset>
  </main>
  <section className="tillCart" aria-label="Cart">
   <header><button className="tillBack" aria-label="Back to items" onClick={()=>expand(false)}><ArrowLeft/></button><h2>Cart {count>0&&'· '+count}</h2>
    <button disabled={locked||busy} aria-label="Cart options" aria-expanded={menu} onClick={()=>more(!menu)}><Ellipsis/></button>
    <button disabled={!count||locked||busy} aria-label="Clear cart" onClick={()=>{if(window.confirm('Clear the cart? Saved drafts will remain in Orders.'))clear()}}><Trash2/></button>
    {menu&&<div className="tillMenu"><button disabled={!summary||busy} onClick={keep}>Save this cart as draft</button><button onClick={()=>openOrders('Drafts')}>Load draft order</button><button onClick={()=>go('Cart details')}>Cart details</button><button onClick={()=>go('Apply discount')}>Apply discount</button><button onClick={()=>go('Email to customer')}>Email to customer</button></div>}
   </header>
   <fieldset disabled={locked||busy}>
    {customer?<div className="tillChosen"><button onClick={()=>go('Add customer')}>{customerRow(customer)}</button><button aria-label="Remove customer" onClick={()=>change({customer:undefined})}><Minus/></button></div>:<button className="tillCustomer" onClick={()=>go('Add customer')}><UserRoundPlus/>Add customer</button>}
    <div className="tillLines">{lines.map(l=><div className="tillLine" key={l.id}><b>{name(l)}</b><b>{cash(value(l))}</b>
      <div><button aria-label={'Remove one '+name(l)} onClick={()=>quantity(l.id,-1)}><Minus/></button>{l.qty}<button aria-label={'Add one '+name(l)} onClick={()=>quantity(l.id,1)}><Plus/></button></div><small>{cash(value(l)/l.qty)} each</small></div>)}
      {!count&&empty('Search for a product or add a custom sale.')}
    </div>
    {(cart.staff||cart.reference||cart.note)&&<button className="tillInfo" onClick={()=>go('Cart details')}>{[cart.staff,cart.reference,cart.note].filter(Boolean).join(' · ')}</button>}
    {cart.fulfillment==='Delivery'&&<button className="tillInfo" onClick={()=>go('Ship all items')}>Delivery · {cart.shipping}</button>}
    {s.preferences?.requireReference&&!cart.reference&&<button onClick={()=>go('Cart details')}>Add required reference</button>}
    <div className="tillSum"><span>Subtotal</span><b>{cash(lines.reduce((n,l)=>n+value(l),0))}</b></div>
    <button className="tillSum" onClick={()=>go('Apply discount')}><span>{code?.name||'Discount'}{cart.manual?.kind==='Percent'?' · '+cart.manual.value/100+'%':''}</span><b>−{cash(summary?.reduction||0)}</b></button>
    <div className="tillSum"><span>Taxes{summary?.taxRate?' · '+summary.taxRate/100+'%':''}</span><b>{cash(summary?.tax||0)}</b></div>
    {mobileCart&&problem&&<small role="alert">{problem}</small>}
    <button className="tillBlue" disabled={!summary||busy||locked} onClick={checkout}>{locked?'Total':'Checkout'} {cash(total)}</button>
   </fieldset>
  </section>
  {!locked&&<button className="tillMobile" onClick={()=>expand(true)}><ShoppingBag/>Cart · {count} <b>{cash(total)}</b></button>}
 </div>
}
