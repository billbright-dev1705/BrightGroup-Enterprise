import {Staff,type Member} from './staff'
import {useEffect,useState,type ComponentType,type FormEvent} from 'react'
import {LayoutDashboard,Ticket,Columns3,Settings,Plus,LogOut,Search,ArrowRight,CheckCircle2,Clock,Star,Users,ChartNoAxesCombined,Menu} from 'lucide-react'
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
const categories=['Hardware','Software','Network','Consumables','Accounts','Service','General']
const colors:Record<string,string>={Open:'#2363da',Pending:'#9958c5',Resolved:'#07826a',Closed:'#637387',Low:'#15867f',Medium:'#3675ce',High:'#c86b13',Urgent:'#cf354f'}
const priorityText:Record<string,string>={Urgent:'P1 · Critical',High:'P2 · High',Medium:'P3 · Medium',Low:'P4 · Low'}
export const stages=['Ticket Created','Assigned','Diagnosis','Awaiting Approval','In Progress','Awaiting Spare Parts','Awaiting Customer Response','On Hold','Quality Check','Resolved','Closed','Reopened','Cancelled']
const cats=['HW – Hardware','SW – Software','NW – Networking','PR – Printer','DR – Data recovery','DM – Data migration','CL – Cloud','OS – OS installation','RM – Remote','PM – Preventive maintenance','IN – Installation','WA – Warranty']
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
export const initial=()=>({customer:'',phone:'',email:'',customer_type:'IND',mode:'On-site',billing:'Chargeable',cost:'0',invoice:'',stage:'Ticket Created',subject:'',requester:'',description:'',status:'Open',priority:'Medium',category:'General',type:'Incident',agent:'',group:'',department:'',source:'Phone',urgency:'Low',impact:'Low',tags:'',resolution:'',watch:false,due:new Date(Date.now()+86400000).toISOString(),tasks:[] as {name:string,done:boolean}[]})
export type Details=ReturnType<typeof initial>
type History={by?:string,at:string,note?:string,status:string,agent:string,priority:string,resolution?:string}
export type Item={number?:string,id:number|string,revision:number,created:string,modified:string,details:Details,history:History[]}
type Workspace={details:Profile,logo:string|null,key:string,published:boolean}
type Model={settingsPanel?:React.ReactNode,tools?:React.ReactNode,personal?:boolean,label?:string,staff:Member[],manager:boolean,staffName?:string,workspace:Workspace|null,tickets:Item[],plus:boolean}
const stamp=(value:string)=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})
const finished=(d:Details)=>states.slice(2).includes(d.status)
const late=(d:Details)=>!finished(d)&&Date.parse(d.due)<Date.now()
function Badge({value}:{value:string}){return <span className="pill" data-tone={value}><i/>{priorityText[value]||value}</span>}
function sample():Model{
 const now=Date.now()
 return {plus:false,manager:true,staff:[{id:'demo',name:'Priya',email:'priya@example.invalid',state:'Active'}],workspace:{details:{first:'Demo',last:'Agent',company:'Sample workspace',industry:'IT services & AMC',phone:'',size:'1–50',focus:['IT operations']},logo:null,key:'',published:false},
 tickets:['Network unavailable at reception','Set up a new workstation','Replace printer cartridge','Invoice export fails','Repair scanner cable','Install security update','Reset access to the portal','Display flickers after startup'].map((subject,i)=>{
 const created=new Date(now-36e5*(40+i)).toISOString(),modified=new Date(now-36e5*i).toISOString()
 return {id:108-i,revision:1,created,modified,history:[],details:{...initial(),subject,description:'Sample issue for the Desk walkthrough.',requester:'team'+i+'@example.invalid',agent:i%3?'Priya':'',priority:levels[[3,1,0,2,2,0,1,0][i]],category:categories[(i+2)%6],status:states[[0,0,1,0,2,3,1,0][i]],watch:i===1,due:new Date(now+(i*5-3)*36e5).toISOString()}}
 })}
}
function Chart({title,options,items,field,filter}:{title:string,options:string[],items:Item[],field:'status'|'priority'|'category',filter:(v:string)=>void}){
 const counts=options.map(x=>items.filter(t=>t.details[field]===x).length)
 let arc=0
 return <section className="panel"><h3>{title}</h3><div className="graph">
 {field!=='category'&&<div className="ring"><svg aria-hidden="true" viewBox="0 0 100 100"><circle cx={50} cy={50} r={43} fill="none" stroke="#edf0f8" strokeWidth={13}/>{counts.map((n,i)=>{
   const start=arc,part=100*n/(items.length||1)
   arc+=part
   return n?<circle key={options[i]} cx={50} cy={50} r={43} fill="none" stroke={colors[options[i]]} strokeWidth={13} pathLength={100} strokeDasharray={part+' '+(100-part)} strokeDashoffset={-start} transform="rotate(-90 50 50)"/>:null
 })}</svg><b>{items.length}<small>Tickets</small></b></div>}
 <div>{options.map((x,i)=><button className="legend" key={x} onClick={()=>filter(x)}>
 {field==='category'?<><span>{x}</span><progress value={counts[i]} max={Math.max(...counts,1)}/></>:<Badge value={x}/>}<b>{counts[i]}</b></button>)}</div></div></section>
}
const numberOf=(item:Item)=>item.number||'#INC-'+item.id
function Editor({agents,item,save,cancel,busy,live,progress}:{live:boolean,progress?:boolean,agents:string[],item?:Item,save:(details:Details,note:string)=>void,cancel:()=>void,busy:boolean}){
 const [d,set]=useState(item?.details||{...initial(),category:live?cats[0]:'General'}),[task,write]=useState(''),[note,comment]=useState('')
 const patch=(p:Partial<Details>)=>set({...d,...p,...(p.stage?{status:bucket(p.stage)}:p.status?{stage:stageFor[p.status]}:{})})
 const contact=d.customer.trim()||d.email.trim()||d.phone.trim()
 const local=new Date(Date.parse(d.due)-new Date(d.due).getTimezoneOffset()*60000).toISOString().slice(0,16)
 const field=(k:Exclude<keyof Details,'tasks'|'watch'>,label:string,options?:string[])=><label>{label}{options?
 <select value={d[k]} onChange={e=>patch({[k]:e.target.value})}>{options.map(x=><option key={x} value={x}>{k==='priority'?priorityText[x]:x||'Unassigned'}</option>)}</select>:
 <input list={k==='agent'?'desk-agents':undefined} type="text" placeholder={k==='requester'?'Enter a name, phone number or email':undefined} maxLength={k==='subject'?180:k==='email'?254:k==='phone'?22:k==='invoice'?80:120} required={k==='subject'||k==='requester'} value={d[k]} onChange={e=>patch({[k]:e.target.value})}/>}</label>
 if(progress&&item)return <form className="caseGrid" onSubmit={e=>{e.preventDefault();save(d,note)}}>
  <section className="panel"><small>{numberOf(item)} · {d.requester}</small><h2>{d.subject}</h2>
   <Badge value={d.priority}/> <Badge value={d.status}/><p>{d.description}</p><p>{d.email} {d.phone}</p><p>{d.category} · {d.mode} · {d.agent}</p>
   <p>Due {stamp(d.due)}</p>{d.tasks.map((t,i)=><p key={i}>{t.done?'✓':'○'} {t.name}</p>)}<p>{d.resolution}</p>
   <h3>Activity</h3>{item.history.slice().reverse().map((h,i)=><div className="log" key={i}><small>{stamp(h.at)}</small><p>{h.note}</p></div>)}</section>
  <aside className="panel"><h3>Update progress</h3>{field('stage','Service stage',stages)}
   <label>Private note<textarea value={note} onChange={e=>comment(e.target.value)} maxLength={1000}/></label>
   <div className="line"><button type="button" onClick={cancel}>Back</button><button disabled={busy||item.details.stage===d.stage&&!note.trim()} className="solid">Save progress</button></div></aside></form>
 return <form className="caseGrid" onSubmit={e=>{e.preventDefault();save(d,note)}}>
 <div className="panel"><div className="line"><h2>{item?numberOf(item):'New ticket'}</h2><button type="button" onClick={()=>patch({watch:!d.watch})}><Star size={16} fill={d.watch?'#eeb42a':'none'}/>{d.watch?'Watching':'Watch'}</button></div>
 {live?<><p className="deskHint">Enter a name, phone number or email to identify the customer.</p>
 {field('customer','Customer name')}<div className="pair">{field('phone','Phone')}{field('email','Email')}</div></>:field('requester','Customer name, phone or email')}{field('subject','Subject')}
 <label>Description<textarea required maxLength={live?3000:4000} value={d.description} onChange={e=>patch({description:e.target.value})}/></label>
 <h3>Tasks</h3>{d.tasks.map((t,i)=><label key={i} className="inline"><input type="checkbox" checked={t.done} onChange={()=>patch({tasks:d.tasks.map((v,j)=>i===j?{...v,done:!v.done}:v)})}/>{t.name}</label>)}
 <div className="line"><input aria-label="New task" placeholder="Add a task" value={task} maxLength={200} onChange={e=>write(e.target.value)}/><button type="button" disabled={!task.trim()||d.tasks.length>=60} onClick={()=>{patch({tasks:[...d.tasks,{name:task.trim(),done:false}]});write('')}}>Add</button></div>
 {item&&<label>Private note<textarea value={note} onChange={e=>comment(e.target.value)} maxLength={1000}/></label>}
 <label>Resolution note {finished(d)&&'· Required'}<textarea placeholder="What fixed the issue?" maxLength={3000} required={finished(d)} value={d.resolution} onChange={e=>patch({resolution:e.target.value})}/></label>
 {item&&<><h3>Activity</h3>{item.history.slice().reverse().map((h,i)=><div className="log" key={i}><small>{stamp(h.at)}{h.by&&" · "+h.by}</small> {!live&&<>{h.status} · {h.priority} · {h.agent||'Unassigned'}</>}<p>{h.note||h.resolution}</p></div>)}<small>Created {stamp(item.created)}</small></>}</div>
 <aside className="panel"><h3>Properties</h3>
 <div className="deskShortcuts">{['Open','Pending','Resolved','Closed'].map(status=><button type="button" key={status} aria-pressed={status===d.status} onClick={()=>patch({status})}><Badge value={status}/></button>)}</div>
 <p className="deskHint">{finished(d)?'Add a resolution note and save to finish.':'Choose a status, set a priority and assign an agent. Save to update the queue.'}</p><div className="pair">{live?field('stage','Service stage',stages):field('status','Status',states)}{field('priority','Priority',[...levels].reverse())}{field('impact','Impact',levels)}{field('urgency','Urgency',levels)}</div>
 {field('type','Type',['Incident','Service request','Problem','Change','Major incident','Release'])}{field('source','Source',['Phone','Email','Portal','Walk-in','Chat'])}{field('category','Category',live?Array.from(new Set([...cats,d.category])):categories)}
 <datalist id="desk-agents">{agents.map(a=><option value={a} key={a}/>)}</datalist>{field('agent','Assigned technician',live?Array.from(new Set(['',...agents,d.agent])):undefined)}
 {live&&<><div className="pair">{field('customer_type','Customer type',types)}{field('mode','Service mode',modes)}</div>{field('billing','Billing',bills)}
 <div className="pair">{field('invoice','Invoice reference')}<label>Cost (₹)<input type="number" min="0" step="0.01" max="99999999" required value={d.cost} onChange={e=>patch({cost:e.target.value})}/></label></div></>}{field('group','Group')}{field('department','Department')}{field('tags','Tags')}
 <label>Resolution due<input required type="datetime-local" value={local} onChange={e=>{if(e.target.value)patch({due:new Date(e.target.value).toISOString()})}}/></label>
 {finished(d)&&d.tasks.some(t=>!t.done)&&<p role="alert">Finish all tasks before closing.</p>}
 <div className="line"><button type="button" onClick={cancel}>Cancel</button>{live&&!contact&&<small>Add a customer name, phone or email.</small>}<button disabled={busy||live&&!contact||finished(d)&&d.tasks.some(t=>!t.done)} className="solid">{item?'Update':'Create ticket'}</button></div></aside></form>
}
function Subscribe({current}:{api:API,current:any}){
 return <section className="panel"><h2>Bright Desk · ₹499 per month</h2>
 {current?.until&&<p>Paid through {stamp(current.until)}</p>}
 <a href="/desk/login">Open your workspace to manage your subscription</a></section>
}
function Branding({ws,save,busy}:{ws:Workspace,save:(data:object)=>void,busy:boolean}){
 const [logo,set]=useState(ws.logo),[error,warn]=useState(''),[published,publish]=useState(ws.published)
 const url=location.origin+'/support?site='+ws.key
 async function upload(file?:File){
  if(!file)return
  try{
   if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>2000000)throw Error()
   const image=await createImageBitmap(file),canvas=document.createElement('canvas')
   const scale=Math.min(1,240/image.width,140/image.height)
   canvas.width=Math.max(1,image.width*scale);canvas.height=Math.max(1,image.height*scale)
   canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height);image.close()
   const value=canvas.toDataURL('image/webp',0.8)
   if(value.length>47000)throw Error()
   set(value);warn('')
  }catch{warn('Choose a smaller PNG, JPEG or WebP under 2 MB.')}
 }
 return <section className="panel"><h2>Website & logo</h2>
 {logo&&<><img alt="Logo preview" width="90" src={logo}/><button onClick={()=>set(null)}>Remove logo</button></>}
 <label>Company logo<input type="file" accept="image/png,image/webp,image/jpeg" onChange={e=>upload(e.target.files?.[0])}/></label>
 <label className="inline"><input type="checkbox" checked={published} onChange={e=>publish(e.target.checked)}/>Publish a customer support form with your company name and logo</label>
 <button className="solid" disabled={busy} onClick={()=>save({op:'branding',logo,published})}>Save portal settings</button><p role="alert">{error}</p>
 {ws.published&&<><a href={url} target="_blank" rel="noopener">Preview support form</a>
 <label>Paste this link in your website navigation<input readOnly value={url} onFocus={e=>e.target.select()}/></label>
 <label>HTML for your website<textarea readOnly onFocus={e=>e.target.select()} value={'<a href="'+url+'">Contact support</a>'}/></label></>}</section>
}
type Props={api:API,email:string,logout:()=>void,demo?:boolean,plan?:any,workspace?:string}
export function Desk({api,email,logout,demo,plan,workspace}:Props){
 const [data,set]=useState<Model|undefined>(demo?sample():undefined),[view,select]=useState(!demo&&location.hash==='#settings'?'Settings':'Dashboard'),[search,find]=useState(''),[filter,choose]=useState('All'),[editor,edit]=useState<Item|null>(),[error,warn]=useState(''),[notice,say]=useState(''),[busy,wait]=useState(false),[menu,toggle]=useState(false),[settings,change]=useState(false)
 function go(v:string,f='All'){if(!demo)history.replaceState(null,'',v==='Settings'?'#settings':location.pathname);select(v);choose(f);find('');edit(undefined);toggle(false);warn('');say('');change(false)}
 const send=(payload:object)=>api({action:'desk',data:{...payload,...(workspace?{workspace}:{})}})
 async function load(){
   let result=await send({op:'load'}),page=result.tickets
   while(workspace&&page.length===500){page=(await send({op:'load',before:page.at(-1).id})).tickets;result.tickets=result.tickets.concat(page)}
   set(result)
 }
 useEffect(()=>{if(!demo&&(!plan||plan.active))load().catch(e=>warn(message(e)))},[])
 useEffect(()=>{
   if(!workspace)return
   let mounted=true
   const check=()=>{if(!document.hidden)api({action:'desk',data:{op:'teams'}}).then(result=>{
     if(mounted&&!result.teams.some((t:{key:string,pending:boolean})=>t.key===workspace&&!t.pending))location.replace('/desk')
   }).catch(()=>{if(mounted)location.replace('/desk')})}
   const timer=window.setInterval(check,60000)
   document.addEventListener('visibilitychange',check)
   return ()=>{mounted=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',check)}
 },[workspace])
 if(plan?.unstarted)return <Setup api={api} email={email} desk start done={()=>location.reload()}/>
 if(plan&&!plan.active)return <main className="helpDesk setup"><div className="sheet"><Subscribe api={api} current={plan}/><button onClick={logout}>Log out</button></div></main>
 if(!data)return <main className="helpDesk setup">{error||'Loading Desk…'}{error&&<button onClick={()=>location.reload()}>Retry</button>}</main>
 if(workspace&&!data.workspace)return <a href="/desk">Return to workspaces</a>
 if(!data.workspace||settings)return <Setup api={api} email={email} desk profile={data.workspace?.details} done={()=>location.reload()}/>
 const ws=data.workspace,tickets=data.tickets
 const chartCats=demo?categories:Array.from(new Set(tickets.map(t=>t.details.category))).sort()
 const manager=data.manager===true&&!workspace
 const tests:Record<string,(t:Item)=>boolean>={
 'Overdue':t=>late(t.details),'Due today':t=>!finished(t.details)&&new Date(t.details.due).toDateString()===new Date().toDateString(),
 Open:t=>t.details.status==='Open',Pending:t=>t.details.status==='Pending',Unassigned:t=>!t.details.agent&&!finished(t.details),Watching:t=>t.details.watch}
 const items=tickets.filter(t=>(filter==='All'||(tests[filter]?.(t)??[t.details.priority,t.details.status,t.details.category].includes(filter)))&&
 (numberOf(t)+' '+Object.values(t.details).join(' ')+' '+t.history.map(h=>h.note).join(' ')).toLowerCase().includes(search.trim().toLowerCase()))
 async function save(payload:any){
  if(busy)return
  wait(true);warn('')
  try{
   if(demo){
     const now=new Date().toISOString()
     const row:Item={id:editor?.id??Math.max(...tickets.map(t=>Number(t.id)),0)+1,created:editor?.created||now,modified:now,revision:(editor?.revision||0)+1,details:payload.details,history:[...(editor?.history||[]),{...payload.details,at:now,note:payload.note}]}
     set({...data!,tickets:[row,...tickets.filter(t=>t.id!==row.id)]})
   }else{
     const saved=await send(payload)
     try{await load()}catch{location.reload();return}
     go('Tickets')
     say((saved?.number?saved.number+' · ':'')+'Ticket saved'+(saved?.notification?' · Assignment email '+saved.notification:''))
     return
   }
   if(payload.op!=='branding')go('Tickets')
   say(payload.op==='branding'?'Portal settings saved.':'Ticket saved · '+payload.details.status)
  }catch(e){warn(message(e))}finally{wait(false)}
 }
 const nav=[['Dashboard',LayoutDashboard],['Tickets',Ticket],['Board',Columns3],['People',Users],['Reports',ChartNoAxesCombined],['Settings',Settings]] as const
 const filterBy=(name:string)=>go('Tickets',name)
 const row=(t:Item)=><button key={t.id} className="issue" onClick={()=>{edit(t);say('')}}><div><small>{numberOf(t)} · {t.details.requester}</small><b>{t.details.subject}</b></div>
 <Badge value={t.details.priority}/><Badge value={t.details.status}/><span>{t.details.agent||'Unassigned'}</span>
 <small className={late(t.details)?'past':''}>{late(t.details)?'Overdue · ':finished(t.details)?'Updated · ':'Due · '}{stamp(finished(t.details)?t.modified:t.details.due)}</small></button>
 const closed=tickets.filter(t=>finished(t.details))
 return <div className="helpDesk deskApp"><nav className={menu?'expanded':''}>
 <strong>{ws.logo?<img width="34" src={ws.logo} alt=""/>:<img width="34" height="34" src="/assets/elloling-el.svg" alt="Elloling"/>} Bright Desk</strong>
 {nav.map(([n,Icon])=><button key={n} className={view===n?'selected':''} onClick={()=>go(n)}><Icon size={17}/>{n}</button>)}
 <button onClick={logout}><LogOut size={17}/>{demo?'Exit demo':'Log out'}</button></nav>
 <main><header><button aria-label="Menu" className="menuDesk" onClick={()=>toggle(!menu)}><Menu/></button><b>{ws.details.company}</b>
 <label><Search size={16}/><input aria-label="Search tickets" placeholder="Search tickets, people or keywords" value={search} onChange={e=>{select('Tickets');edit(undefined);find(e.target.value)}}/></label>
 {!data.personal&&<button className="solid" onClick={()=>{go('Tickets');edit(null)}}><Plus size={16}/>New ticket</button>}</header>
 <div className="inside">{demo&&<p className="noticeDesk">Use fictional data only. Refresh to clear changes. <a href="/brightdesk">Back to Desk</a></p>}
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {editor!==undefined?<Editor live={!demo} progress={data.personal||!manager} agents={Array.from(new Set(data.staff.filter(m=>!demo||m.state==='Active').map(m=>m.name)))} key={editor?.id||'new'} item={editor||undefined} busy={busy} cancel={()=>go('Tickets')} save={(details,note)=>save(editor?{op:'edit',id:editor.id,revision:editor.revision,details,note}:{op:'create',details})}/>:<>
 <div className="line"><h1>{view}</h1>{data.tools}{['Board','Tickets'].includes(view)?<select aria-label="Filter" value={filter} onChange={e=>choose(e.target.value)}>{Array.from(new Set(['All',...Object.keys(tests),...states,...levels,...chartCats])).map(x=><option value={x} key={x}>{priorityText[x]||x}</option>)}</select>:<span>{data.label?data.label:demo?'Demo':manager?data.plus?'Desk Subscription':'Desk trial':'Staff'}</span>}</div>
 {['Dashboard','Reports'].includes(view)&&<>
 <div className="metrics">{Object.entries(tests).map(([label,pred])=><button key={label} onClick={()=>filterBy(label)}>{label}<strong>{tickets.filter(pred).length}</strong></button>)}</div>
 <div className="charts"><Chart title="Tickets by status" field="status" items={tickets} options={states} filter={filterBy}/><Chart title="Tickets by category" field="category" items={tickets} options={chartCats} filter={filterBy}/><Chart title="Unresolved by priority" field="priority" items={tickets.filter(t=>!finished(t.details))} options={levels} filter={filterBy}/></div>
 {view==='Reports'&&<div className="panel"><h3><Clock size={18}/> Average resolution time</h3>{closed.length?Math.round(closed.reduce((a,t)=>a+(Date.parse(t.history.find(h=>states.slice(2).includes(h.status))?.at||t.modified)-Date.parse(t.created)),0)/closed.length/60000)+' minutes':'No resolutions yet'}</div>}
 <div className="panel"><h3>Recently updated</h3>{[...tickets].sort((a,b)=>b.modified.localeCompare(a.modified)).slice(0,6).map(row)}{!tickets.length&&<p>{data.personal?'Your assigned tickets will appear here.':'Create your first ticket to start tracking requests.'}</p>}</div></>}
 {view==='Tickets'&&<div className="panel"><h3>{items.length} tickets</h3>{items.map(row)}{!items.length&&<p>No tickets match this view.</p>}</div>}
 {view==='Board'&&<div className="board">{states.map(x=><div key={x}><h3><Badge value={x}/> {items.filter(t=>t.details.status===x).length}</h3>{items.filter(t=>t.details.status===x).map(row)}</div>)}</div>}
 {view==='People'&&<div className="panel"><h3>Requesters</h3>{Array.from(new Set(tickets.map(t=>t.details.requester))).map(x=><button className="legend" key={x} onClick={()=>{go('Tickets');find(x)}}>{x}<b>{tickets.filter(t=>t.details.requester===x).length}</b></button>)}<h3>Agents</h3>{Array.from(new Set(tickets.map(t=>t.details.agent).filter(Boolean))).map(x=><button className="legend" key={x} onClick={()=>{go('Tickets');find(x)}}>{x}<b>{tickets.filter(t=>t.details.agent===x).length}</b></button>)}</div>}
 {view==='Settings'&&data.settingsPanel}
 {view==='Settings'&&!data.settingsPanel&&<div className="caseGrid">
 {manager&&<Staff members={data.staff} owner={email} demo={!!demo} change={async change=>{
   if(!demo){await send(change);await load();return}
   const staff=change.op==='add-staff'
    ?[...data.staff,{id:crypto.randomUUID(),name:change.name,email:change.email,state:'Pending' as const}]
    :data.staff.filter(m=>m.id!==change.id)
   set({...data,staff})
 }}/>}
 <section className="panel"><h2>Account information</h2><p>{email}</p><p>{manager?ws.details.first+' '+ws.details.last:data.staffName} · {ws.details.company}</p>
 <p>{manager?'Workspace administrator':'Staff'}</p>
 {manager&&<p>{ws.details.industry} · {ws.details.size} employees</p>}
 {!demo&&<>{manager&&<button onClick={()=>change(true)}>Edit profile</button>} <a href="/desk/login?forgot=1">Reset password</a> · <a href="/desk">Switch workspace</a></>}<p>Assigning a name on a ticket does not grant access.</p></section>
 {manager&&(!demo&&data.plus?<Branding ws={ws} save={save} busy={busy}/>:<div className="panel"><h3>Business logo & website</h3><p>Planned for Desk Subscription. This demo uses fictional data.</p></div>)}
 {manager&&!demo&&plan&&<Subscribe current={plan} api={api}/>}</div>}</>}
 </div></main></div>
}
