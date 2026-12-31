import {People,Reports} from './desk/views'
import {X,AlarmClock,CalendarClock,Inbox,PauseCircle,UserRoundMinus} from 'lucide-react'
import {quickViews,orderTickets,sortModes,type Sort,outlines,insertOutline} from './desk/queue'
import {Assets,type Asset} from './desk/assets'
import {catalog,categories as cats,suggestedPriority,workTypes} from '../lib/desk-catalog.mjs'
import {Laptop,ArrowRightLeft,Pencil,ChevronRight} from 'lucide-react'
import {useEffect,useState,type ComponentType,type FormEvent} from 'react'
import {LayoutDashboard,Ticket,Columns3,Settings,Plus,LogOut,Search,ArrowRight,CheckCircle2,Star,Users,ChartNoAxesCombined,Menu} from 'lucide-react'
import {industries} from '../lib/industries.mjs'

type API=(body:object)=>Promise<any>
type CheckProps={api:API,Check:ComponentType<{siteKey:string,complete:(s:string)=>void}>}
type Event=FormEvent<HTMLFormElement>
const message=(e:unknown)=>e instanceof Error?e.message:'Try again'
const productName=(desk:boolean)=>desk?'Bright Desk':'Bright Billing'
const values=(e:Event)=>{e.preventDefault();return new FormData(e.currentTarget)}
const sectors=[...new Set([...industries.map(([n])=>n),'Software & Internet','IT services & AMC','Education','Healthcare','Financial services','Retail','Real estate & construction','Transportation & logistics','Telecommunications','Government','Energy & utilities','Agriculture','Food & hospitality','E-commerce','Automotive','Fashion & footwear','Media & entertainment','Professional services','Travel','Nonprofit','Other'])]
export function Intro({desk,signup}:{desk:boolean,signup:boolean}){
 const points=desk?['See overdue and urgent issues first','Assign work and track every resolution','Review the status of each repair']:['Look up products and check stock','Take payments and issue receipts','Track daily sales across your stores']
 return <div className="entryIntro"><a href={desk?'/brightdesk':'/brightbilling'}><img width="34" height="34" alt="Elloling" src="/assets/elloling-el.svg"/>{productName(desk)}</a>
 <h2>{signup?'Set up your workspace':desk?'Every issue in one place.':'Your shop at a glance.'}</h2>
 {points.map(x=><p key={x}><CheckCircle2 size={17}/>{x}</p>)}
 <div className="miniDesk"><b>{desk?'Service overview':'Sales overview'}</b><small>Sample workspace</small>
 {(desk?['Printer offline','Install new workstation','Update completed']:['Order #1027','Order #1026','Order #1025']).map((name,i)=><div key={name}><i/>{name}<em>{(desk?['Urgent','Open','Resolved']:['Pending','Paid','Paid'])[i]}</em></div>)}</div>
 {!desk&&<p>Plus · ₹399 per month</p>}</div>
}
export function Recovery({api,Check,link,code,reset}:CheckProps&{link:string,code:string|null,reset:boolean}){
 const [key,set]=useState(''),[token,complete]=useState(''),[busy,wait]=useState(false),[error,warn]=useState(''),[done,finish]=useState(false),[attempt,retry]=useState(0)
 useEffect(()=>{if(!reset)api({action:'providers'}).then(r=>set(r.siteKey)).catch(()=>set(''))},[])
 async function submit(e:Event){
   const f=values(e)
   if(reset&&f.get('password')!==f.get('confirm'))return warn('Passwords must match.')
   wait(true);warn('')
   try{
     await api(reset?{action:'reset',code,password:f.get('password')}:{action:'recover',email:f.get('email'),captcha:token,consent:true})
     finish(true)
   }catch(e){warn(message(e));complete('');retry(x=>x+1)}finally{wait(false)}
 }
 return <main className="access"><section className="authPanel"><h1>{reset?'Choose a new password':'Forgot password?'}</h1>
 {done?<p>{reset?'Password changed. Sign in again.':'If eligible, a link will be sent to the registered email. Open it in this browser.'}</p>:
 reset&&!code?<a href={link+'?forgot=1'}>Request a new link</a>:<form onSubmit={submit} method="post">
 {reset?<>{['password','confirm'].map(k=><label key={k}>{k==='confirm'?'Confirm password':'New password'}<input type="password" name={k} autoComplete="new-password" minLength={12} maxLength={72} required/></label>)}</>:<>
 <label>Registered email<input type="email" name="email" required/></label>
 <Check key={attempt} siteKey={key} complete={complete}/></>}
 <button disabled={busy||(!reset&&!token)} className="primary">{reset?'Save password':'Send reset link'}</button></form>}
 <p role="alert">{error}</p><a href={link}>Return to login</a></section></main>
}
type Profile={first:string,last:string,company:string,phone:string,industry:string,size:string,focus:string[]}
export function Setup({api,desk,email,done,start,profile}:{api:API,desk:boolean,email:string,done:()=>void,start?:boolean,profile?:Profile}){
 const [step,next]=useState(1),[error,warn]=useState(''),[busy,wait]=useState(false)
 const options=desk?['IT service management','IT asset management','IT operations','IT project management','Change management','Enterprise services','Customer support','Field service & AMC','Other']:['Point of sale','Inventory','Invoices','Customer loyalty','Other']
 async function submit(e:Event){
  const data=values(e)
  if(step===1)return next(2)
  const focus=data.getAll('focus')
  if(!focus.length)return warn('Select at least one area of work.')
  wait(true)
  try{
   if(start)await api({action:'start'})
   await api({action:'desk',data:{op:'profile',details:{...Object.fromEntries(data),focus}}})
   done()
  }catch(e){warn(message(e));wait(false)}
 }
 return <main className="helpDesk setup"><form onSubmit={submit} className="sheet">
 <strong>{productName(desk)} · {step} of 2</strong><h1>{step===1?'Set up your workspace':'Tell us about your team'}</h1>
 <p>{email}</p>
 <div hidden={step!==1}><div className="pair">{([['first','First name'],['last','Last name'],['company','Company name'],['phone','Phone (optional)']] as const).map(([key,label])=><label key={key}>{label}<input name={key} defaultValue={profile?.[key]} type={key==='phone'?'tel':'text'} pattern={key==='phone'?'[ +()0-9\\-]{0,24}':undefined} maxLength={key==='phone'?24:100} required={key!=='phone'}/></label>)}</div>
 {start&&<p>Finishing setup starts a 7-day trial. The monthly plan costs {desk?'₹499':'₹399'}. Unpaid trials lock after seven days. {desk?'Enterprise is exempt.':'Eligible accounts are deleted ten days later unless payment is under review.'}</p>}</div>
 <fieldset disabled={step!==2} hidden={step!==2}><legend>What will you use {productName(desk)} for?</legend>
 <div className="choices">{options.map(x=><label key={x}><input type="checkbox" name="focus" value={x} defaultChecked={profile?.focus.includes(x)}/>{x}</label>)}</div>
 <h3>How many employees do you have?</h3>
 <div className="sizes">{['1–50','51–250','251–500','501–1000','1001–5000','5000+'].map(x=><label key={x}><input required type="radio" name="size" value={x} defaultChecked={profile?.size===x}/>{x}</label>)}</div>
 <label>Which industry do you work in?<select name="industry" defaultValue={profile?.industry||''} required><option value="">Select industry</option>{sectors.map(x=><option key={x}>{x}</option>)}</select></label></fieldset>
 <p role="alert">{error}</p><div className="line">{step===2&&<button type="button" onClick={()=>next(1)}>Back</button>}<button className="solid" disabled={busy}>{step===1?'Continue':start?'Create workspace':'Save workspace'} <ArrowRight size={16}/></button></div></form></main>
}
export function Portal({api,Check}:CheckProps){
 const site=new URLSearchParams(location.search).get('site')
 const [brand,set]=useState<{company:string,siteKey:string,logo?:string}>(),[token,complete]=useState(''),[id,saved]=useState(0),[busy,wait]=useState(false),[error,warn]=useState(''),[attempt,reset]=useState(0)
 useEffect(()=>{api({action:'portal',data:{site}}).then(set).catch(e=>warn(message(e)))},[])
 async function submit(e:Event){
  const f=values(e);wait(true);warn('')
  try{const result=await api({action:'portal',consent:true,captcha:token,data:{site,report:Object.fromEntries(f)}});saved(result.id)}
  catch(e){warn(message(e));complete('');reset(n=>n+1)}finally{wait(false)}
 }
 return <main className="helpDesk setup"><form className="sheet" onSubmit={submit} method="post">
 {brand&&<>{brand.logo&&<img width="60" alt="" src={brand.logo}/>}<h1>{brand.company} support</h1>
 {id?<p role="status">Request #INC-{id} received. Keep this reference for follow-up.</p>:<>
 <label>Your email<input type="email" name="requester" required/></label><label>Subject<input name="subject" maxLength={160} required/></label>
 <label>What happened?<textarea name="description" required maxLength={4000}/></label>
 <p>Leave out passwords, card details and sensitive information.</p><label className="inline"><input type="checkbox" required/>Share this request and my email with {brand.company} for support.</label>
 <Check siteKey={brand.siteKey} key={attempt} complete={complete}/><button className="solid" disabled={busy||!token}>Submit request</button></>}</>}
 <p role="alert">{error}</p></form></main>
}
const states=['Open','Pending','Resolved','Closed'],levels=['Low','Medium','High','Urgent']
const colors:Record<string,string>={Open:'#2363da',Pending:'#9958c5',Resolved:'#07826a',Closed:'#637387',Low:'#15867f',Medium:'#3675ce',High:'#c86b13',Urgent:'#cf354f'}
const priorityText:Record<string,string>={Urgent:'P1 · Critical',High:'P2 · High',Medium:'P3 · Medium',Low:'P4 · Low'}
export const stages=['Ticket Created','Assigned','Diagnosis','Awaiting Approval','In Progress','Awaiting Spare Parts','Awaiting Customer Response','On Hold','Quality Check','Resolved','Closed','Reopened','Cancelled']
const types=['IND','RET','SMB','STP','COR','MFG','AMC']
export const priorities=['P1 – Critical','P2 – High','P3 – Medium','P4 – Low']
const modes=['On-site','Remote','Workshop','Pickup and delivery']
const bills=['Chargeable','AMC Covered','Warranty','Complimentary','Quotation Required'];
export function bucket(stage:string){
 if(stage==='Resolved')return 'Resolved'
 if(stage==='Cancelled'||stage==='Closed')return 'Closed'
 return stage.startsWith('Awaiting')||stage==='On Hold'?'Pending':'Open'
}
const stageFor:Record<string,string>={Open:'In Progress',Pending:'On Hold',Resolved:'Resolved',Closed:'Closed'}
export const initial=()=>({asset:'',subcategory:'',item:'',customer:'',phone:'',email:'',customer_type:'IND',mode:'On-site',billing:'Chargeable',cost:'0',invoice:'',stage:'Ticket Created',subject:'',requester:'',description:'',status:'Open',priority:'Medium',category:cats[0],type:'Incident',agent:'',group:'',department:'',source:'Phone',urgency:'Low',impact:'Low',tags:'',resolution:'',watch:false,due:new Date(Date.now()+86400000).toISOString(),tasks:[] as {name:string,done:boolean}[]})
export type Details=ReturnType<typeof initial>
type History={by?:string,at:string,note?:string,status:string,agent:string,priority:string,resolution?:string}
export type Item={number?:string,id:number|string,revision:number,created:string,modified:string,details:Details,history:History[]}
type Model={brand?:{company:string,logo:string},assets:Asset[],settingsPanel:React.ReactNode,tools:React.ReactNode,personal:boolean,label:string,staff:{name:string}[],manager:boolean,workspace:{details:{company:string}},tickets:Item[]}
const stamp=(value:string)=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})
const finished=(d:Details)=>states.slice(2).includes(d.status)
const late=(d:Details)=>!finished(d)&&Date.parse(d.due)<Date.now()
function Badge({value}:{value:string}){return <span className="pill" data-tone={value}><i/>{priorityText[value]||value}</span>}
function Chart({title,options,items,field,filter}:{title:string,options:string[],items:Item[],field:'status'|'priority'|'category',filter:(v:string)=>void}){
 const counts=options.map(x=>items.filter(t=>t.details[field]===x).length)
 let arc=0
 return <section className="panel"><h3>{title}</h3><div className="graph">
 {field!=='category'&&<div className="ring"><svg aria-hidden="true" viewBox="0 0 100 100"><circle cx={50} cy={50} r={43} fill="none" stroke="#edf0f8" strokeWidth={13}/>{counts.map((n,i)=>{
   const start=arc,part=100*n/(items.length||1)
   arc+=part
   return n?<circle key={options[i]} cx={50} cy={50} r={43} fill="none" stroke={colors[options[i]]} strokeWidth={13} pathLength={100} strokeDasharray={part+' '+(100-part)} strokeDashoffset={-start} transform="rotate(-90 50 50)"/>:null
 })}</svg><b>{items.length}<small>Tickets</small></b></div>}
 <div>{!options.length&&<p>Categories appear as tickets come in.</p>}{options.map((x,i)=><button className="legend" key={x} onClick={()=>filter(x)}>
 {field==='category'?<><span>{x}</span><progress value={counts[i]} max={Math.max(...counts,1)}/></>:<Badge value={x}/>}<b>{counts[i]}</b></button>)}</div></div></section>
}
const numberOf=(item:Item)=>item.number||'#INC-'+item.id
function PrivateNote({note,change}:{note:string,change:(value:string)=>void}){
 return <div className="noteBox">
  <label>Private note<textarea placeholder="For your team only" value={note} onChange={e=>change(e.target.value)} maxLength={1000}/></label>
  <div className="noteRow"><select aria-label="Insert note template" value="" onChange={e=>change(insertOutline(note,e.target.value))}>
   <option value="" disabled>Insert template…</option>
   {Object.keys(outlines).map(k=><option key={k} disabled={insertOutline(note,k)===note}>{k}</option>)}
  </select><small>{note.length}/1000</small></div>
 </div>
}
function Editor({agents,item,save,cancel,busy,assets,link,progress}:{assets:Asset[],link:string,progress?:boolean,agents:string[],item?:Item,save:(details:Details,note:string)=>void,cancel:()=>void,busy:boolean}){
 const [d,set]=useState(item?.details||{...initial(),asset:link}),[task,write]=useState(''),[note,comment]=useState('')
 const device=assets.find(a=>a.id===d.asset)
 const recommended=suggestedPriority(d.impact,d.urgency)
 const sub=catalog[d.category]||{}
 const parts=sub[d.subcategory]||[]
 const patch=(p:Partial<Details>)=>set({...d,...p,...(p.stage?{status:bucket(p.stage)}:p.status?{stage:stageFor[p.status]}:{})})
 const contact=d.customer.trim()||d.email.trim()||d.phone.trim()
 const local=new Date(Date.parse(d.due)-new Date(d.due).getTimezoneOffset()*60000).toISOString().slice(0,16)
 const field=(k:Exclude<keyof Details,'tasks'|'watch'>,label:string,options?:string[])=><label>{label}{options?
 <select value={d[k]} onChange={e=>{const value=e.target.value
  if(k==='category')patch({category:value,subcategory:'',item:''})
  else if(k==='subcategory')patch({subcategory:value,item:''})
  else if(k==='agent')patch({agent:value,...(value&&d.stage==='Ticket Created'?{stage:'Assigned'}:!value&&d.stage==='Assigned'?{stage:'Ticket Created'}:{})})
  else patch({[k]:value})
 }}>{options.map(x=><option key={x} value={x}>{k==='priority'?priorityText[x]:x||(k==='agent'?'Unassigned':'Select…')}</option>)}</select>:
 <input list={k==='agent'?'desk-agents':undefined} type="text" placeholder={k==='requester'?'Enter a name, phone number or email':undefined} maxLength={k==='subject'?180:k==='email'?254:k==='phone'?22:k==='invoice'?80:120} required={k==='subject'||k==='requester'} value={d[k]} onChange={e=>patch({[k]:e.target.value})}/>}</label>
 if(progress&&item)return <form className="caseGrid" onSubmit={e=>{e.preventDefault();save(d,note)}}>
  <section className="panel"><small>{numberOf(item)} · {d.requester}</small><h2>{d.subject}</h2>
   <Badge value={d.priority}/> <Badge value={d.status}/><p>{d.description}</p><p>{d.email} {d.phone}</p><p>{d.category} · {d.mode} · {d.agent}</p>
   {device&&<p className="linkedAsset"><Laptop size={18}/>{device.tag} · {device.name} · {device.location}</p>}
   <p>Due {stamp(d.due)}</p>{d.tasks.map((t,i)=><p key={i}>{t.done?'✓':'○'} {t.name}</p>)}<p>{d.resolution}</p>
   <h3>Activity</h3>{item.history.slice().reverse().map((h,i)=><div className="log" key={i}><small>{stamp(h.at)}</small><p>{h.note}</p></div>)}</section>
  <aside className="panel"><h3>Update progress</h3>{field('stage','Service stage',stages)}
   <PrivateNote note={note} change={comment}/>
   <div className="line"><button type="button" onClick={cancel}>Back</button><button disabled={busy||item.details.stage===d.stage&&!note.trim()} className="solid">Save progress</button></div></aside></form>
 return <form className="caseGrid ticketEdit" onSubmit={e=>{e.preventDefault();save(d,note)}}>
 <div className="panel"><div className="line"><h2>{item?'Edit ticket · '+numberOf(item):'New ticket'}</h2><button type="button" onClick={()=>patch({watch:!d.watch})}><Star size={16} fill={d.watch?'#eeb42a':'none'}/>{d.watch?'Watching':'Watch'}</button></div>
 {field('subject','Subject')}
 <label>Description<textarea required maxLength={3000} value={d.description} onChange={e=>patch({description:e.target.value})}/></label>
 <h3>Requester</h3><p className="deskHint">A name, phone number or email is enough.</p>
 {field('customer','Customer name')}<div className="pair">{field('phone','Phone')}{field('email','Email')}</div>
 <h3>Service details</h3>
 <div className="pair">{field('type','Work type',workTypes)}{field('category','Category',cats)}
 {field('subcategory','Subcategory',['',...Object.keys(sub)])}{field('item','Item',['',...parts])}</div>
 <label>Affected asset<select value={d.asset} onChange={e=>patch({asset:e.target.value})}>
 <option value="">No linked asset</option>{assets.filter(a=>a.state!=='Retired'||a.id===item?.details.asset).map(a=><option key={a.id} value={a.id!}>{a.tag} · {a.name}</option>)}</select></label>
 {device&&<p className="linkedAsset"><Laptop size={18}/>{device.state} · {device.location||'No location'} · {device.custodian||'Unassigned'}</p>}
 <details className="deskFold" open={d.tasks.length>0}><summary>Tasks · {d.tasks.filter(t=>t.done).length}/{d.tasks.length}</summary>
 {d.tasks.map((t,i)=><label key={i} className="inline"><input type="checkbox" checked={t.done} onChange={()=>patch({tasks:d.tasks.map((v,j)=>i===j?{...v,done:!v.done}:v)})}/>{t.name}</label>)}
 <div className="line"><input aria-label="New task" placeholder="Add a task" value={task} maxLength={200} onChange={e=>write(e.target.value)}/><button type="button" disabled={!task.trim()||d.tasks.length>=60} onClick={()=>{patch({tasks:[...d.tasks,{name:task.trim(),done:false}]});write('')}}>Add</button></div>
 </details>
 {item&&<PrivateNote note={note} change={comment}/>}
 <label>Resolution note {finished(d)&&'· Required'}<textarea placeholder="What fixed the issue?" maxLength={3000} required={finished(d)} value={d.resolution} onChange={e=>patch({resolution:e.target.value})}/></label>
 {item&&<><h3>Activity</h3>{item.history.slice().reverse().map((h,i)=><div className="log" key={i}><small>{stamp(h.at)}{h.by&&" · "+h.by}</small><p>{h.note||h.resolution}</p></div>)}<small>Created {stamp(item.created)}</small></>}</div>
 <aside className="panel">
 <h3>Assignment</h3>
 {field('agent','Assigned technician',Array.from(new Set(['',...agents,d.agent])))}
 {item&&item.details.agent!==d.agent&&<p className="linkedAsset"><ArrowRightLeft size={16}/>{item.details.agent||'Unassigned'} → {d.agent||'Unassigned'}</p>}
 {!agents.length&&<p className="deskHint">Invite your first technician in Settings.</p>}
 <div className="deskShortcuts">{['Open','Pending','Resolved','Closed'].map(status=><button type="button" key={status} aria-pressed={status===d.status} onClick={()=>patch({status})}><Badge value={status}/></button>)}</div>
 <div className="pair">{field('stage','Service stage',stages)}{field('priority','Priority',[...levels].reverse())}</div>
 <label>Resolution due<input required type="datetime-local" value={local} onChange={e=>{if(e.target.value)patch({due:new Date(e.target.value).toISOString()})}}/></label>
 <h3>Impact and urgency</h3>
 <div className="pair">{field('impact','Impact',levels)}{field('urgency','Urgency',levels)}</div>
 <div className="recommend"><span>Suggested <Badge value={recommended}/></span>{recommended!==d.priority&&<button type="button" onClick={()=>patch({priority:recommended})}>Apply</button>}</div>
 <details className="deskFold"><summary>Routing and service charges</summary>
 <div className="pair">{field('source','Source',['Phone','Email','Portal','Walk-in','Chat'])}{field('group','Group')}{field('department','Department')}{field('tags','Tags')}
 {field('customer_type','Customer type',types)}{field('mode','Service mode',modes)}</div>{field('billing','Billing',bills)}
 <div className="pair">{field('invoice','Invoice reference')}<label>Cost (₹)<input type="number" min="0" step="0.01" max="99999999" required value={d.cost} onChange={e=>patch({cost:e.target.value})}/></label></div></details>
 {finished(d)&&d.tasks.some(t=>!t.done)&&<p role="alert">Finish all tasks before closing.</p>}
 <div className="line"><button type="button" onClick={cancel}>Cancel</button>{!contact&&<small>Add a customer name, phone or email.</small>}<button disabled={busy||!contact||finished(d)&&d.tasks.some(t=>!t.done)} className="solid">{busy?'Saving…':item?'Save changes':'Create ticket'}</button></div></aside></form>
}
type Props={first:Model,api:API,logout:()=>void,demo?:boolean}
export function Desk({first,api,logout,demo}:Props){
 const [data,set]=useState<Model>(first),[view,select]=useState(!demo&&typeof location!=='undefined'&&location.hash==='#settings'?'Settings':'Dashboard'),[search,find]=useState(''),[filter,choose]=useState('All'),[editor,edit]=useState<Item|null>(),[error,warn]=useState(''),[notice,say]=useState(''),[busy,wait]=useState(false),[menu,toggle]=useState(false),[linked,link]=useState(''),[owner,assign]=useState('')
 const [sort,order]=useState<Sort>('Recently updated')
 const [now,tick]=useState(()=>Date.now())
 useEffect(()=>{const timer=setInterval(()=>tick(Date.now()),60000);return ()=>clearInterval(timer)},[])
 function go(v:string,f='All'){if(!demo)history.replaceState(null,'',v==='Settings'?'#settings':location.pathname);select(v);choose(f);find('');edit(undefined);toggle(false);warn('');say('');link('');assign('');window.scrollTo(0,0)}
 const send=(payload:object)=>api({action:'desk',data:payload})
 async function load(){set(await send({op:'load'}))}
 const ws=data.workspace,tickets=data.tickets,manager=data.manager
 const chartCats=Array.from(new Set(tickets.map(t=>t.details.category))).sort()
 const openTicket=(ticket:Item|null,asset='')=>{
  if(!ticket||!['Tickets','Board'].includes(view))go('Tickets')
  else{warn('');say('');toggle(false);window.scrollTo(0,0)}
  link(asset);edit(ticket)
 }
 const backToQueue=()=>{edit(undefined);link('');warn('');window.scrollTo(0,0)}
 const assets=new Map(data.assets.map(a=>[a.id,a]))
 const tests:Record<string,(t:Item)=>boolean>={
 'Overdue':t=>late(t.details),'Due today':t=>!finished(t.details)&&new Date(t.details.due).toDateString()===new Date().toDateString(),
 Open:t=>t.details.status==='Open',Pending:t=>t.details.status==='Pending',Unassigned:t=>!t.details.agent&&!finished(t.details),Watching:t=>t.details.watch}
 const quick=quickViews(now)
 const queues={...tests,...quick}
 const matching=tickets.filter(t=>(!owner||t.details.agent===owner)&&(numberOf(t)+' '+Object.values(t.details).join(' ')+' '+t.history.map(h=>h.note).join(' ')+' '+(assets.get(t.details.asset)?.tag||'')).toLowerCase().includes(search.trim().toLowerCase()))
 const items=orderTickets(matching.filter(t=>filter==='All'||(Object.hasOwn(queues,filter)?queues[filter](t):
  [t.details.priority,t.details.status,t.details.category,t.details.type,t.details.stage].includes(filter))),sort)
 async function save(payload:any){
  if(busy)return
  wait(true);warn('')
  try{
     const saved=await send(payload)
     try{await load()}catch{location.reload();return}
     if(payload.op==='edit')backToQueue()
     else go('Tickets')
     say((saved?.number?saved.number+' · ':'')+'Ticket saved'+(saved?.notification?' · Assignment email '+saved.notification:''))
  }catch(e){warn(message(e));window.scrollTo(0,0)}finally{wait(false)}
 }
 useEffect(()=>{
  if(!menu)return
  const drawer=document.getElementById('deskNav')!,opener=document.getElementById('deskToggle')
  const media=matchMedia('(max-width:960px)')
  const close=()=>toggle(false)
  const keys=(e:KeyboardEvent)=>{
   if(e.key==='Escape')close()
   if(e.key==='Tab'){
    const controls=drawer.querySelectorAll('button'),first=controls[0],last=controls[controls.length-1]
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
   }
  }
  drawer.querySelector('button')?.focus()
  media.addEventListener('change',close);document.addEventListener('keydown',keys)
  return ()=>{media.removeEventListener('change',close);document.removeEventListener('keydown',keys);opener?.focus({preventScroll:true})}
 },[menu])
 const nav=[['Dashboard',LayoutDashboard],['Tickets',Ticket],['Board',Columns3],['Assets',Laptop],['People',Users],['Reports',ChartNoAxesCombined],['Settings',Settings]] as const
 const filterBy=(name:string)=>go('Tickets',name)
 const row=(t:Item)=><button key={t.id} className="issue" onClick={()=>openTicket(t)}><div><small>{numberOf(t)} · {t.details.requester}</small><b>{t.details.subject}</b><small>{t.details.type} · {t.details.stage}{t.details.asset&&assets.get(t.details.asset)?' · '+assets.get(t.details.asset)?.tag:''}</small></div>
 <Badge value={t.details.priority}/><Badge value={t.details.status}/><span>{t.details.agent||'Unassigned'}</span>
 <small className={late(t.details)?'past':''}>{late(t.details)?'Overdue · ':finished(t.details)?'Updated · ':'Due · '}{stamp(finished(t.details)?t.modified:t.details.due)}</small>{manager?<Pencil aria-label="Edit ticket" size={15}/>:<ChevronRight size={16}/>}</button>
 const metricIcons=[AlarmClock,CalendarClock,Inbox,PauseCircle,UserRoundMinus,Star]
 const agents=data.staff.map(x=>x.name)
 const brand=data.brand
 const subtitle:Record<string,string>={Dashboard:'Service overview',Tickets:'Search, prioritize and assign work',Board:'Track progress by status',People:'Contacts and ticket history',Assets:'Equipment, warranty and service history',Reports:'Workload and completion trends',Settings:'Workspace and access'}
 return <div className="helpDesk deskApp">{menu&&<button className="deskShade" aria-label="Close navigation" tabIndex={-1} onClick={()=>toggle(false)}/>}<nav id="deskNav" aria-label="Desk navigation" className={menu?'expanded':''}>
 <strong><img width="30" height="30" src={brand?.logo||'/assets/elloling-el.svg'} alt=""/><span>{brand?.company||'Bright Desk'}</span>
 <button className="drawerX" aria-label="Close menu" onClick={()=>toggle(false)}><X size={17}/></button></strong>
 {nav.map(([n,Icon])=><button key={n} aria-current={view===n?'page':undefined} className={view===n?'selected':''} onClick={()=>go(n)}><Icon size={17}/>{n}</button>)}
 <button onClick={logout}><LogOut size={17}/>{demo?'Exit demo':'Log out'}</button></nav>
 <main inert={menu}><header><button id="deskToggle" aria-controls="deskNav" aria-expanded={menu} aria-label="Menu" className="menuDesk" onClick={()=>toggle(!menu)}><Menu/></button><b>{brand?.logo&&<img width="26" height="26" src={brand.logo} alt=""/>}{brand?.company||ws.details.company}</b>
 <label><Search size={16}/><input aria-label="Search tickets" placeholder="Search tickets, people or keywords" value={search} onChange={e=>{select('Tickets');edit(undefined);find(e.target.value)}}/></label>
 {manager&&<button className="solid" onClick={()=>{openTicket(null)}}><Plus size={16}/>New ticket</button>}</header>
 <div className="inside">{demo&&<p className="noticeDesk">Demo · Fictional data only. Changes reset on refresh. <a href="/brightdesk">Back to Desk</a></p>}
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {editor!==undefined?<Editor assets={data.assets} link={linked} progress={data.personal||!manager} agents={Array.from(new Set(data.staff.map(m=>m.name)))} key={editor?.id||'new'} item={editor||undefined} busy={busy} cancel={backToQueue} save={(details,note)=>save(editor?{op:'edit',id:editor.id,revision:editor.revision,details,note}:{op:'create',details})}/>:<>
 <div className="line viewTitle"><div><h1>{view}</h1><small>{subtitle[view]}</small></div>{data.tools}{['Board','Tickets'].includes(view)?<select aria-label="Filter" value={filter} onChange={e=>choose(e.target.value)}>{Array.from(new Set(['All',...Object.keys(queues),...states,...levels,...workTypes,...chartCats,...stages])).map(x=><option value={x} key={x}>{priorityText[x]||x}</option>)}</select>:<span>{data.label}</span>}</div>
 {view==='Assets'&&<Assets rows={data.assets} manager={manager} tickets={tickets} open={openTicket} save={async asset=>{const result=await send({op:'asset',asset});await load();return result.id}}/>}
 {['Tickets','Board'].includes(view)&&<>
 <div className="deskQueues" role="group" aria-label="Quick ticket views">
 {Object.entries(quick).map(([name,pred])=><button key={name} aria-pressed={filter===name} onClick={()=>choose(filter===name?'All':name)}>{name}<strong>{matching.filter(pred).length}</strong></button>)}
 </div>
 <div className="line queueTools">
 {manager&&<label>Technician <select value={owner} onChange={e=>assign(e.target.value)}><option value="">All technicians</option>{data.staff.map(s=><option key={s.name}>{s.name}</option>)}</select></label>}
 <label>Sort by <select value={sort} onChange={e=>order(e.target.value as Sort)}>{sortModes.map(x=><option key={x}>{x}</option>)}</select></label>
 {manager&&<button aria-pressed={filter==='Unassigned'} onClick={()=>{assign('');choose('Unassigned')}}>Unassigned</button>}<button onClick={()=>go(view)}>Clear filters</button></div></>}
 {view==='Dashboard'&&!tickets.length&&<section className="panel welcomeDesk"><div><h2>{data.personal?'Your queue is ready':'Set up your service desk'}</h2><p>{data.personal?'Tickets assigned to you appear here.':'Start with a ticket or register the device you’re servicing.'}</p></div>
 {manager&&<div className="line"><button onClick={()=>go('Settings')}>Invite technicians</button><button onClick={()=>go('Assets')}>Register assets</button></div>}</section>}
 {view==='Reports'&&<Reports tickets={tickets} agents={agents}/>}
 {view==='Dashboard'&&<>
 <div className="metrics">{Object.entries(tests).map(([label,pred],i)=>{const Icon=metricIcons[i];return <button key={label} onClick={()=>filterBy(label)}><Icon size={18}/>{label}<strong>{tickets.filter(pred).length}</strong></button>})}</div>
 <div className="charts"><Chart title="Tickets by status" field="status" items={tickets} options={states} filter={filterBy}/><Chart title="Tickets by category" field="category" items={tickets} options={chartCats} filter={filterBy}/><Chart title="Unresolved by priority" field="priority" items={tickets.filter(t=>!finished(t.details))} options={levels} filter={filterBy}/></div>
 <div className="panel recent"><div className="line"><h3>Recently updated</h3><button onClick={()=>go('Tickets')}>View tickets <ArrowRight size={15}/></button></div>{[...tickets].sort((a,b)=>b.modified.localeCompare(a.modified)).slice(0,6).map(row)}{!tickets.length&&<p>{data.personal?'Your assigned tickets will appear here.':'No tickets yet.'}</p>}</div></>}
 {view==='Tickets'&&<div className="panel"><h3>{items.length} {items.length===1?'ticket':'tickets'}</h3>{items.length>0&&<div className="ticketLabels"><span>Ticket / requester</span><span>Priority</span><span>Status</span><span>Technician</span><span>Timeline</span></div>}{items.map(row)}{!items.length&&<p>No tickets match this view.</p>}</div>}
 {view==='Board'&&<div className="board">{states.map(x=>{const lane=items.filter(t=>t.details.status===x);return <div key={x} className="lane"><h3><Badge value={x}/> <span>{lane.length}</span></h3>{lane.map(row)}{!lane.length&&<small>No tickets</small>}</div>})}</div>}
 {view==='People'&&<People tickets={tickets} agents={agents} show={openTicket} manage={manager?()=>go('Settings'):undefined}/>} 
 {view==='Settings'&&data.settingsPanel}
 </>}
 </div></main></div>
}
