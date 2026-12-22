import {useEffect,useState,type ReactNode} from 'react'
import {Store,Layers,ReceiptText,Users,WalletCards,ShoppingCart,Contact,Truck,Landmark,MapPin,Blocks,PanelsTopLeft,Globe2,Activity,Bell,Database,Languages,ShieldCheck,FileText,Search,ChevronLeft,ChevronRight,ChevronDown,Plus,Trash2,Check,ArrowUpRight,Printer,Shield,UserRound,LogOut,CircleHelp,CirclePlus,Package,ArrowLeftRight,ShoppingBag} from 'lucide-react'
import type {State,Settings,Preferences,Command} from '../lib/retail.mjs'
import {mainLocation,unitsAt} from '../lib/retail.mjs'
import {PlanPanel,PlanSummary} from './plans'
import {industries,profileFor} from '../lib/industries.mjs'

const sections=[
 ['General',Store,'store business address name region contact order currency industry'],
 ['Plan',Layers,'subscription pricing features'],
 ['Billing',ReceiptText,'profile payment invoices tax address'],
 ['Users',Users,'access staff team roles security owner'],
 ['Payments',WalletCards,'payment method card upi cash gateway'],
 ['Checkout',ShoppingCart,'pos contact reference limit custom items'],
 ['Customer accounts',Contact,'customers guest walk-in'],
 ['Shipping and delivery',Truck,'pickup shipping delivery methods'],
 ['Taxes and duties',Landmark,'tax id gst country origin'],
 ['Locations',MapPin,'inventory transfer warehouses stock'],
 ['Apps',Blocks,'integrations whatsapp'],
 ['Sales channels',PanelsTopLeft,'online store point of sale agentic'],
 ['Domains',Globe2,'website address URL'],
 ['Customer events',Activity,'pixels tracking analytics'],
 ['Notifications',Bell,'alerts stock transfers drafts'],
 ['Metafields and metaobjects',Database,'custom fields reference'],
 ['Languages',Languages,'locale translation'],
 ['Customer privacy',ShieldCheck,'data receipt contact'],
 ['Policies',FileText,'return refund terms privacy shipping'],
 ['Receipts',Printer,'paper width invoice prefix print footer sku'],
 ['Billing profile',ReceiptText,'payment address tax email'],
 ['Roles',UserRound,'employees access cashier manager'],
 ['Security',Shield,'login email account permissions']
] as const
export type Section=typeof sections[number][0]
export const slug=(name:string)=>name.toLowerCase().replaceAll(' ','-')
export function currentSection():Section{
 return sections.find(([name])=>slug(name)===location.hash.split('/')[1])?.[0]||'General'
}
type Destination='Orders'|'Products'|'Customers'|'Inventory'|'Transfers'|'Analytics'|'Point of sale'|'POS overview'|'Home'
export type Account={name:string,email:string}
const support='contact.brightgroup@gmail.com'
const contact=(subject:string,body='')=>'mailto:'+support+'?subject='+encodeURIComponent('Bright Billing · '+subject)+'&body='+encodeURIComponent(body)
const initials=(name:string)=>name.trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase()||'B'
export function Tile({name}:{name:string}){return <i aria-hidden="true" className="storeTile">{initials(name)}</i>}
function Identity({account}:{account:Account}){
 return <><i className="personTile">{initials(account.name||account.email)}</i><span><b>{account.name||'Store owner'}</b><small>{account.email||'Store owner'}</small></span></>
}
type MenuProps={dirtyRef:{current:boolean},stores:{id:string,name:string}[],active:string,select:(id:string)=>void,account:Account,settings:(section:Section)=>void,exit:()=>void,create:()=>void,preview:boolean,blocked:boolean,s:State,low:number,go:(page:Destination)=>void}
export function StoreMenu({dirtyRef,stores,active,select,account,settings,exit,create,preview,blocked,s,low,go}:MenuProps){
 const [panel,show]=useState(''),name=s.settings.name,p=s.preferences||{}
 const alerts=([
  ['Inventory',p.muteStock?0:low,'low stock',Package],
  ['Orders',p.muteDrafts?0:s.drafts.length,'saved drafts',ShoppingBag],
  ['Transfers',p.muteTransfers?0:s.transfers?.filter(t=>t.status==='In transit').length||0,'transfers in transit',ArrowLeftRight]
 ] as const).filter(a=>a[1])
 useEffect(()=>{
   if(!panel)return
   const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')show('')}
   const outside=(e:Event)=>{if(!(e.target as Element).closest('.accountDock'))show('')}
   document.addEventListener('keydown',esc);document.addEventListener('pointerdown',outside)
   return ()=>{document.removeEventListener('keydown',esc);document.removeEventListener('pointerdown',outside)}
 },[panel])
 const open=(action:()=>void)=>{show('');action()}
 const workOpen=blocked||dirtyRef.current
 return <div className="accountDock">
  <button aria-label={'Store menu · '+name} title={name} className="profile" aria-expanded={panel==='store'} onClick={()=>show(panel==='store'?'':'store')}><Tile name={name}/><span>{name}</span></button>
  <button className="bellButton" aria-label="Store alerts" aria-expanded={panel==='alerts'} onClick={()=>show(panel==='alerts'?'':'alerts')}><Bell/>{!!alerts.length&&<b>{alerts.length}</b>}</button>
  {panel&&<div className="accountPop" role="group" aria-label={panel==='store'?'My Store':'Store alerts'}>
    {panel==='store'?<>
     <div className="storeChoices">{stores.map(o=><button key={o.id} className={active===o.id?'selectedStore':''} disabled={workOpen&&active!==o.id} onClick={()=>open(()=>active===o.id?settings('General'):select(o.id))}><Tile name={o.name}/><span>{o.name}</span>{active===o.id&&<Check/>}</button>)}</div>
     <button disabled={workOpen||stores.length>=10} onClick={()=>open(create)}><CirclePlus/>Create store</button>
     {workOpen&&<small>Finish or save your open work before switching stores.</small>}
     <hr/><button className="storeIdentity" onClick={()=>open(()=>settings('Users'))}><Identity account={account}/></button>
     <a href="/help.html" target="_blank" rel="noreferrer"><CircleHelp/>Help Center</a>
     <button onClick={()=>{if(!dirtyRef.current||window.confirm('Discard unsaved settings?'))open(exit)}}><LogOut/>{preview?'Exit preview':'Log out'}</button>
    </>:<>
     <div className="spread"><b>Store alerts</b><button onClick={()=>open(()=>settings('Notifications'))}>Manage</button></div>
     {alerts.length?alerts.map(([target,count,label,Icon])=><button key={target} onClick={()=>open(()=>go(target))}><Icon/>{count} {label}<ChevronRight/></button>):<p>You’re all caught up.</p>}
    </>}
  </div>}
 </div>
}

type DeskProps={dirtyRef:{current:boolean},s:State,section:Section,navigate:(n:Section)=>void,account:Account,go:(n:Destination)=>void,save:(cmd:Command)=>void,busy:boolean,preview:boolean,testing:boolean,receipt:(s:Settings)=>ReactNode,back:()=>void,logout:()=>void}
function Group({title,info,children}:{title:string,info?:string,children:ReactNode}){
 return <section className="configSection"><h2>{title}</h2>{info&&<p>{info}</p>}<div className="configCard">{children}</div></section>
}
function Row({label,children}:{label:string,children:ReactNode}){
 return <div className="configRow"><span>{label}</span><div>{children}</div></div>
}
const status=(text:string,active=false)=><span className={'configStatus'+(active?' live':'')}>{text}</span>
export function SettingsDesk({dirtyRef,s,section,navigate,account,go,save,busy,preview,testing,receipt,back,logout}:DeskProps){
 const [v,set]=useState(s.settings),[p,change]=useState<Preferences>(s.preferences||{})
 const [search,query]=useState(''),[mobile,open]=useState(false)
 const [locationName,place]=useState(''),[staffEmail,person]=useState(''),[role,assign]=useState('Cashier')
 const [key,fieldName]=useState(''),[value,fieldValue]=useState('')
 const dirty=JSON.stringify(v)!==JSON.stringify(s.settings)||JSON.stringify(p)!==JSON.stringify(s.preferences||{})
 const update=(patch:Partial<Preferences>)=>change({...p,...patch})
 const [logoError,logoWarn]=useState('')
 async function upload(file?:File){
  if(!file)return
  logoWarn('')
  try{
   if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5000000)throw Error()
   const bitmap=await createImageBitmap(file)
   const ratio=Math.min(1,200/bitmap.width,160/bitmap.height)
   const canvas=document.createElement('canvas')
   canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio))
   canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close()
   const logo=canvas.toDataURL('image/webp',0.78)
   if(logo.length>24576)throw Error()
   set(prev=>({...prev,logo}))
  }catch{logoWarn('Choose a smaller PNG, JPEG or WebP logo up to 5 MB.')}
 }
 const reset=()=>{set(s.settings);change(s.preferences||{})}
 useEffect(reset,[s])
 useEffect(()=>{dirtyRef.current=dirty;return ()=>{dirtyRef.current=false}},[dirty,dirtyRef])
 useEffect(()=>{
   if(!dirty)return
   const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
   window.addEventListener('beforeunload',warn)
   return ()=>window.removeEventListener('beforeunload',warn)
 },[dirty])
 const select=(n:Section)=>{navigate(n);open(false);query('');window.scrollTo(0,0)}
 
 const field=(k:'name'|'phone'|'address'|'prefix'|'footer',label:string,max=80)=><label>{label}<input value={v[k]} maxLength={max} required={k==='name'||k==='prefix'} onChange={e=>set({...v,[k]:e.target.value})}/></label>
 const text=(k:keyof Preferences,label:string,max=150,placeholder='')=><label>{label}{max>=200?
  <textarea rows={max>300?4:2} maxLength={max} value={String(p[k]||'')} onChange={e=>update({[k]:e.target.value})}/>:
  <input type={k==='billingEmail'||k==='contact'?'email':'text'} placeholder={placeholder} value={String(p[k]||'')} maxLength={max} onChange={e=>update({[k]:e.target.value})}/>}</label>
 const toggle=(k:keyof Preferences,label:string,help='',inverse=false)=><label className="configToggle"><span>{label}{help&&<small>{help}</small>}</span><input type="checkbox" role="switch" checked={Boolean(p[k])!==inverse} onChange={e=>update({[k]:e.target.checked!==inverse})}/></label>
 const link=(label:string,fn:()=>void,hint='')=><button className="configLink" type="button" onClick={fn}><span>{label}{hint&&<small>{hint}</small>}</span><ChevronRight/></button>
 const next=(n:Section,hint='')=>link(n,()=>select(n),hint)
 const jump=(n:Destination,label:string=n)=>link(label,()=>go(n))
 const mail=(label:string,body='')=><a className="configMail" href={contact(label,body)}>{label}<ArrowUpRight/></a>
 const staff=p.staff||[],fields=p.fields||[]
 const locations=[...new Set([mainLocation,...(p.locations||[]),...(s.transfers||[]).flatMap(t=>[t.from,t.to])])]
 const match=search.trim().toLowerCase()
 const visible=sections.filter(([name,,keywords])=>{
   if(match)return (name+' '+keywords).toLowerCase().includes(match)
   if(['Roles','Security'].includes(name))return ['Users','Roles','Security'].includes(section)
   if(name==='Billing profile')return ['Billing profile','Billing'].includes(section)
   return true
 })
 const navItem=([name,Icon]:typeof sections[number])=><button type="button" key={name} className={['Billing profile','Roles','Security'].includes(name)?'configSub':''} aria-current={name===section?'page':undefined} onClick={()=>select(name)}><Icon/>{name}</button>
 const identifier=v.name||s.settings.name
 const contactRule=<Group title="Customer contact method" info="Choose what a cashier needs to complete a sale.">
   {['Optional','Phone or email','Email','Phone'].map(rule=><label className="configChoice" key={rule}><input type="radio" name="contactRule" checked={(p.contactRule||'Optional')===rule} onChange={()=>update({contactRule:rule})}/>{rule==='Optional'?'Optional · allow walk-in sales':rule}</label>)}
 </Group>
 const threshold=<label>Low stock alert<input type="number" min={0} max={10000} required value={v.threshold} onFocus={e=>e.target.select()} onChange={e=>set({...v,threshold:Number(e.target.value)})}/></label>
 const tax=text('taxId','Business tax ID',30)
 const rules=()=>{switch(section){
 case 'General':return <>
  <PlanSummary open={()=>navigate('Plan')}/>
  <Group title="Store logo" info="Appears on your POS and new receipts.">
   {v.logo&&<div className="spread"><img width="88" src={v.logo} alt="Current store logo"/><button type="button" onClick={()=>set({...v,logo:''})}>Remove logo</button></div>}
   <label>Upload logo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>void upload(e.target.files?.[0])}/></label>
   {logoError&&<p role="alert">{logoError}</p>}</Group>
  <Group title="Business details"><div className="configFields two">{text('legalName','Legal business name',100)}
   <label>Industry<select value={v.industry} onChange={e=>set({...v,industry:e.target.value})}>{industries.map(([name])=><option key={name}>{name}</option>)}</select></label>
   </div><p>{profileFor(v.industry)[3]}</p></Group>
  <Group title="Store contact details"><div className="configFields two">{field('name','Store name')}{text('contact','Store email')}{field('phone','Contact mobile',16)}{field('address','Address',240)}</div></Group>
  <Group title="Store defaults"><Row label="Currency">Indian rupee (INR)</Row><Row label="Time zone">India Standard Time (UTC +05:30)</Row>{threshold}</Group>
  <Group title="Order ID format"><div className="configFields two">{field('prefix','Receipt prefix',8)}<div><small>Next order</small><b>{v.prefix.toUpperCase()}-{String(s.next).padStart(5,'0')}</b></div></div>{next('Receipts','Paper size, footer and receipt preview')}{next('Checkout','Order rules and contact details')}</Group>
 </>
 case 'Plan':return <PlanPanel/>
 case 'Billing':return <>
   <PlanPanel billing/>
   <Group title="Related settings">{next('Plan')}{next('Billing profile','Billing email, address and tax ID')}{next('Payments','Payment methods accepted at the counter')}</Group>
  </>
 case 'Billing profile':return <>
   <Group title="Address and currency">{text('billingEmail','Billing email')}{text('billingAddress','Billing address',240)}<Row label="Currency">INR</Row></Group>
   <Group title="Tax ID">{tax}</Group><Group title="Payment methods"><p>Billing details are private store records. Bright Billing does not collect card or bank details here.</p>{next('Billing')}</Group>
 </>
 case 'Users':return <>
   <Group title="Store owner"><div className="ownerLine"><Identity account={account}/>{status(preview?'Preview':'Owner',true)}</div>{text('ownerName','Display name',80,account.name||'Store owner')}</Group>
   <Group title="Staff access" info="Prepare a staff request for Bright Group. Saving this list does not send invitations or grant access.">
    {staff.map((u,i)=><Row key={i} label={u.email}>{u.role} · Draft <button type="button" className="bare" aria-label={'Remove '+u.email} onClick={()=>update({staff:staff.filter((_,j)=>j!==i)})}><Trash2/></button></Row>)}
    <div className="configAdd"><label>Staff email<input type="email" value={staffEmail} onChange={e=>person(e.target.value)}/></label>
    <label>Requested role<select value={role} onChange={e=>assign(e.target.value)}>{['Cashier','Inventory','Manager'].map(r=><option key={r}>{r}</option>)}</select></label>
    <button type="button" disabled={!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(staffEmail.trim())||staff.length>=50||staff.some(u=>u.email.toLowerCase()===staffEmail.trim().toLowerCase())} onClick={()=>{update({staff:[...staff,{email:staffEmail.trim(),role}]});person('')}}><Plus/>Add to list</button></div>
    {!!staff.length&&mail('Draft access request',identifier+'\n'+staff.map(u=>u.email+' — '+u.role).join('\n'))}
   </Group><Group title="Access management">{next('Roles')}{next('Security')}</Group>
 </>
 case 'Roles':return <Group title="Role guide" info="Use these responsibilities when preparing a staff access request.">
   <Row label="Owner">Store settings and all merchant tools</Row><Row label="Manager">Sales, returns and reporting</Row><Row label="Cashier">Checkout and receipts</Row><Row label="Inventory">Stock counts and transfers</Row>{next('Users')}</Group>
 case 'Security':return <Group title="Account security"><Row label="Account">{account.email||'Preview'}</Row>
   <Row label="Sign-in options">Verified email or Google</Row><Row label="Merchant session">Up to one hour</Row>
   <a href="/help.html#privacy" target="_blank" rel="noreferrer">Get account help <ArrowUpRight/></a>
   {link(preview?'Leave preview':'Sign out on this device',()=>{if(!dirty||window.confirm('Discard unsaved settings?'))logout()})}</Group>

 case 'Payments':return <>
   <Group title="Payment providers"><Row label="Online payment gateway">{status('Not connected')}</Row><p>Collect funds separately before recording payment at the counter.</p></Group>
   <Group title="Manual payment methods" info="Choose at least one method. The first one is selected at checkout.">
   {['Cash','UPI','Card'].map(m=><label key={m} className="configToggle"><span>{m}</span><input type="checkbox" role="switch" checked={v.methods.includes(m)} onChange={e=>set({...v,methods:e.target.checked?[...v.methods,m]:v.methods.filter(a=>a!==m)})}/></label>)}
   {!v.methods.length?<p role="alert">Enable at least one payment method.</p>:<label>Default payment method<select value={v.methods[0]} onChange={e=>set({...v,methods:[e.target.value,...v.methods.filter(m=>m!==e.target.value)]})}>{v.methods.map(m=><option key={m}>{m}</option>)}</select></label>}
   </Group><Group title="Payment configuration">{next('Checkout')}{next('Receipts')}</Group>
 </>
 case 'Checkout':return <>
   <Group title="Configurations"><Row label={identifier+' · Point of sale'}>{status('Active',true)}</Row>{jump('Point of sale','Open register')}</Group>{contactRule}
   <Group title="Checkout rules">{toggle('requireReference','Require an order reference',p.referenceLabel||profileFor(v.industry)[1])}
    {toggle('disableCustom','Allow custom items','Applies to one-off items at checkout.',true)}
    <label>Maximum units per item<input type="number" min={1} max={9999} required value={p.limit??9999} onFocus={e=>e.target.select()} onChange={e=>update({limit:Number(e.target.value)})}/></label>
   </Group><Group title="Customer information">{next('Customer privacy')}{next('Shipping and delivery')}{next('Receipts')}</Group>
 </>
 case 'Customer accounts':return <>
  <Group title="Customer profiles"><Row label="Active customer records">{s.customers.filter(c=>!c.archived).length}</Row><Row label="Customer sign-in">{status('Staff-managed profiles')}</Row>
  <p>Cashiers can link customers and review purchase history. Customers do not have a separate login.</p>{jump('Customers','Manage customers')}</Group>{contactRule}</>
 case 'Shipping and delivery':return <>
   <Group title="Delivery methods" info="Offer these choices at the register. They record how the customer will receive the order.">
   {toggle('pickup','Pickup in store')}{p.pickup&&text('pickupNote','Pickup instructions for staff',200)}
   {toggle('delivery','Local delivery')}{p.delivery&&text('deliveryNote','Delivery instructions for staff',200)}</Group>
   <Group title="Fulfillment"><Row label="Dispatch location">Main store</Row><Row label="Carrier accounts">{status('Not connected')}</Row>{next('Locations')}{next('Policies')}</Group></>
 case 'Taxes and duties':return <>
   <Group title="Sales tax" info="Added after discounts. Set to zero to leave prices unchanged.">
    <label>Tax rate (%)<input type="number" step="0.01" min="0" max="100" defaultValue={(v.taxRate||0)/100} onChange={e=>set({...v,taxRate:Math.round(Number(e.target.value)*100)})}/></label></Group>
   <Group title="Tax service"><Row label="Receipt type">{status('Non-GST')}</Row><p>Tax IDs are for your records only. The register does not calculate GST or customs duties.</p>{tax}</Group>
   <Group title="Customs information">{text('origin','Default country of origin',60)}</Group></>
 case 'Locations':return <>
   <Group title="All locations">{locations.map(name=><Row key={name} label={name}>{s.products.filter(a=>!a.archived&&!a.unlimited).reduce((n,item)=>n+unitsAt(item,name),0)} units {name===mainLocation&&status('Default',true)}</Row>)}
    <div className="configAdd"><label>New location<input value={locationName} maxLength={60} onChange={e=>place(e.target.value)}/></label>
    <button type="button" disabled={!locationName.trim()||locations.some(z=>z.toLowerCase()===locationName.trim().replace(/\s+/g,' ').toLowerCase())} onClick={()=>{update({locations:[...p.locations||[],locationName.trim().replace(/\s+/g,' ')]});place('')}}><Plus/>Add location</button></div>
    <small>Save to make a location available for inventory and transfers. Saved locations are permanent.</small></Group>
   <Group title="Stock management">{jump('Inventory')}{jump('Transfers')}</Group></>
 case 'Apps':return <>
   <Group title="Connected tools"><Row label="Supabase">Merchant sign-in</Row><Row label="Google">Account sign-in</Row><Row label="WhatsApp bills">{status('Coming soon')}</Row></Group>
   <Group title="Merchant tools">{jump('POS overview','Point of Sale')}{jump('Analytics')}{next('Sales channels')}</Group></>
 case 'Sales channels':return <Group title="Sales channels">{jump('POS overview','Point of Sale · Active')}<Row label="Online Store">{status('Not connected')}</Row><Row label="Agentic">{status('Not connected')}</Row>{next('Domains')}</Group>
 case 'Domains':return <Group title="Store website"><Row label="Billing workspace">{location.hostname}</Row>{text('website','External website',240)}
   <p>Enter an HTTPS website for your store records. This does not change DNS or your login address.</p>
   {s.preferences?.website&&/^https:\/\//i.test(s.preferences.website)&&<a href={s.preferences.website} target="_blank" rel="noreferrer">Visit store website <ArrowUpRight/></a>}</Group>
 case 'Customer events':return <>
   <Group title="Pixels"><Row label="Third-party advertising pixels">{status('None installed')}</Row><p>Customer information is excluded from merchant page analytics.</p></Group>
   <Group title="Sales activity">{jump('Orders','View order history')}{jump('Analytics','View sales reports')}</Group></>
 case 'Notifications':return <>
   <Group title="Store alerts" info="Choose which updates appear under the bell in your sidebar.">{toggle('muteStock','Low stock','',true)}{threshold}
    {toggle('muteDrafts','Saved orders','',true)}{toggle('muteTransfers','Transfers in transit','',true)}</Group>
   <Group title="Email notifications"><Row label="Sign-in and email verification">Managed by Bright Billing</Row><Row label="Automatic customer receipts">{status('Not connected')}</Row>{next('Receipts')}</Group></>
 case 'Metafields and metaobjects':return <>
   <Group title="Order reference">{text('referenceLabel','Custom reference label',48,profileFor(v.industry)[1])}<p>Shown on new orders. Clear this to use the industry default.</p></Group>
   <Group title="Store metafields" info="Keep private details such as a branch code or business region here.">
    {fields.map((f,i)=><Row key={i} label={f.name}>{f.value} <button type="button" className="bare" aria-label={'Remove '+f.name} onClick={()=>update({fields:fields.filter((_,j)=>j!==i)})}><Trash2/></button></Row>)}
    <div className="configAdd"><label>Field name<input maxLength={50} value={key} onChange={e=>fieldName(e.target.value)}/></label>
    <label>Value<input maxLength={150} value={value} onChange={e=>fieldValue(e.target.value)}/></label>
    <button type="button" disabled={!key.trim()||!value.trim()||fields.length>=25} onClick={()=>{update({fields:[...fields,{name:key,value}]});fieldName('');fieldValue('')}}><Plus/>Add field</button></div>
   </Group></>
 case 'Languages':return <Group title="Store language"><Row label="English (India)">{status('Default',true)}</Row><p>Use your preferred language in product names, order notes and the receipt footer.</p>{next('Receipts')}</Group>
 case 'Customer privacy':return <>
   <Group title="Printed receipts">{toggle('hideCustomer','Show customer name','Applies to new sales only.',true)}{toggle('hideContact','Show store address and phone','',true)}{next('Receipts')}</Group>
   <Group title="Privacy settings">{next('Policies')}<a href="/help.html#privacy" target="_blank" rel="noreferrer">Bright Group privacy notice <ArrowUpRight/></a></Group></>
 case 'Policies':return <>
   <Group title="Returns and exchanges">{text('refundPolicy','Return and refund policy',2000)}{toggle('printPolicy','Print return policy on new receipts')}</Group>
   <Group title="Written policies" info="These documents are stored privately for staff reference.">{text('privacyPolicy','Privacy policy',2000)}{text('terms','Terms of service',2000)}{text('shippingPolicy','Shipping policy',2000)}</Group></>
 case 'Receipts':return <>
   <Group title="Receipt builder"><div className="two">{field('prefix','Receipt prefix',8)}
    <label>Paper width<select value={v.width} onChange={e=>set({...v,width:e.target.value})}>{['58 mm','80 mm','A4'].map(w=><option key={w}>{w}</option>)}</select></label></div>
    {field('footer','Footer message',200)}<label className="configToggle">Show SKU on receipts<input type="checkbox" role="switch" checked={v.showSku} onChange={e=>set({...v,showSku:e.target.checked})}/></label>{next('Customer privacy')}</Group>
   <Group title="Receipt preview"><div className="configSample">{receipt({...v,...(p.hideContact?{address:'',phone:''}:{}),hideCustomer:p.hideCustomer,policy:p.printPolicy?p.refundPolicy:''})}</div></Group></>
 }}
 const list=visible.slice().sort(([a],[b])=>{
   const rank=(n:Section)=>n==='Billing profile'?2.5:n==='Roles'?3.2:n==='Security'?3.4:sections.findIndex(x=>x[0]===n)
   return rank(a)-rank(b)
 })
 return <div className="config">
  <button aria-label="Browse settings" className="mobileSettings" onClick={()=>open(!mobile)} aria-expanded={mobile}>Settings <ChevronDown/></button>
  <div className={'configRail'+(mobile?' expanded':'')}>
   <button aria-label="Back to admin" className="configBack" onClick={back}><ChevronLeft/>Settings</button>
   <label className="configSearch"><Search/><input type="search" aria-label="Search settings" placeholder="Search settings" value={search} onChange={e=>query(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&list[0])select(list[0][0])}}/></label>
   <button className="railShop" onClick={()=>select('General')}><span>{s.settings.name}<small>{location.hostname}</small></span><Tile name={s.settings.name}/></button>
   <nav aria-label="Settings sections">{list.map(navItem)}{!list.length&&<small>No settings found.</small>}</nav>
   <button className="storeIdentity" onClick={()=>select('Users')}><Identity account={account}/></button>
  </div>
  <form onSubmit={e=>{e.preventDefault();if(v.methods.length)save({action:'settings',data:{...v,preferences:p}})}}>
    <div className="configHeading"><h1>{section==='General'?<><Tile name={identifier}/>{identifier}</>:section}</h1>
     <div className="tools">{dirty&&<button type="button" onClick={reset}>Discard</button>}
     {(dirty||section==='General')&&<button className="primary" disabled={!dirty||busy||!v.methods.length}>Save settings</button>}</div>
    </div>
    {dirty&&<div className="configPending" role="status">{v.methods.length?'Unsaved changes':'Select at least one method in Payments.'}</div>}
    {rules()}
  </form>
 </div>
}
