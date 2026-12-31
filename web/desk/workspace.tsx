import {useState,type FormEvent} from 'react'
import {createRoot} from 'react-dom/client'
import {Desk,initial,bucket,priorities,type Details,type Item} from '../desk'

type Request=(action:string,data?:object)=>Promise<any>
type Person={name:string,email:string,phone:string,joined:boolean}
type Ticket=Pick<Details,'subject'|'customer'|'phone'|'email'|'customer_type'|'mode'|'billing'|'invoice'|'category'|'description'|'priority'|'status'> & {
 asset_id?:string|null,id:string,number:string,technician:string,cost:number,revision:number,desk_details:Partial<Details>,created_at:string,modified?:string,notes:{at:string,text:string}[]
}
const levels=['Urgent','High','Medium','Low']
function ticket(t:Ticket):Item{
 const raw=t.desk_details||{},defaults=initial()
 const m=Object.fromEntries(Object.entries(raw).filter(([k,v])=>typeof v==='string'&&['type','source','group','department','tags','subcategory','item','impact','urgency','resolution'].includes(k)))
 const tasks=Array.isArray(raw.tasks)?raw.tasks.filter(x=>x&&typeof x.name==='string'&&typeof x.done==='boolean').slice(0,60):[]
 const due=typeof raw.due==='string'&&Number.isFinite(Date.parse(raw.due))?new Date(raw.due).toISOString():new Date(Date.parse(t.created_at)+86400000).toISOString()
 const details:Details={...defaults,...m,asset:t.asset_id||"",tasks,watch:raw.watch===true,subject:t.subject,requester:t.customer||t.phone||t.email,
   customer:t.customer||'',phone:t.phone||'',email:t.email||'',customer_type:t.customer_type,category:t.category,
   mode:t.mode,billing:t.billing,cost:String(t.cost),invoice:t.invoice||'',description:t.description,agent:t.technician||'',
   status:bucket(t.status),stage:t.status,priority:levels[priorities.indexOf(t.priority)]||'Medium',due}
 return {id:t.id,revision:t.revision,number:t.number,created:t.created_at,modified:t.modified||t.created_at,details,
   history:t.notes.map(n=>({at:n.at,note:n.text,status:'',agent:'',priority:''}))}
}
function exportRows(rows:Ticket[]){
 const cells=(values:string[])=>values.map(v=>'"'+String(v??'').replace(/^\s*[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"').join(',')
 const csv=['Ticket,Customer,Issue,Technician,Status,Priority,Created',...rows.map(t=>cells([t.number,t.customer||t.phone||t.email,t.subject,t.technician,t.status,t.priority,t.created_at]))].join('\r\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='desk-tickets.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
async function makeLogo(file:File){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>2_000_000)throw Error()
 const bitmap=await createImageBitmap(file)
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>16000000)throw Error()
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=160
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#fff';ctx.fillRect(0,0,160,160)
  const scale=152/Math.max(bitmap.width,bitmap.height)
  const w=bitmap.width*scale,h=bitmap.height*scale
  ctx.drawImage(bitmap,(160-w)/2,(160-h)/2,w,h)
  for(const quality of [.9,.74,.55,.36]){
   const result=canvas.toDataURL('image/jpeg',quality)
   if(result.length<=23000)return result
  }
  throw Error()
 }finally{bitmap.close()}
}
function Settings({team,session,plan,link,request,demo}:{request:Request,demo:boolean,team:any,session:any,plan:string,link:string}){
 const [busy,wait]=useState(false),[notice,say]=useState(''),[member,select]=useState<Person>()
 const [logo,setLogo]=useState<string>(team.brand?.logo||''),[company,rename]=useState<string>(team.brand?.company||session.organization)
 const [problem,report]=useState('')
 async function run(action:string,data:object={}){
   if(demo){say("Account changes are disabled in this demo.");return}
   if(busy)return
   wait(true);say('')
   try{
    const res=await request(action,data)
    if(action==='desk-checkout'){if(!res.url)throw Error();location.assign(res.url);return}
    if(action==='require-mfa'&&!team.required){await request('logout');location.replace(link);return}
    location.replace('/desk/#settings');location.reload()
   }catch(e:any){say(action==='technician'?'Check the email, domain, phone and temporary password. Names and email addresses must be unique.':e.message||'Try again later.');wait(false)}
 }
 function invite(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   const form=e.currentTarget,f=new FormData(form),text=(key:string)=>String(f.get(key)||'').trim()
   const email=text('email').toLowerCase(),gmail_approved=f.has('gmail')
   if(email.endsWith('@gmail.com')!==gmail_approved){say('Approve Gmail only for a Gmail address.');return}
   void run('technician',{name:text('name'),phone:text('phone'),email,gmail_approved,starter:f.get('starter')})
   form.querySelector<HTMLInputElement>('input[name=starter]')!.value=''
 }
 return <div className="caseGrid"><section className="panel">
 <h2>{team.brand?.company||session.organization}</h2><p>{session.email} · {session.role}</p>
 {demo?<p>Demo account · Sign-in links and invitations are available in your own workspace.</p>:<><label>Workspace sign-in link<input readOnly value={link} onFocus={e=>e.target.select()}/></label>
 <button onClick={async()=>{try{await navigator.clipboard.writeText(link);say('Link copied.')}catch{say('Select the link to copy it.')}}}>Copy login link</button>
 <p><a href="/desk/login?forgot=1">Set or reset password</a>{!team.dedicated&&<> · <a href="/employees.html">Account settings</a></>}</p></>}
 <h3>{plan}</h3>
 {team.admin&&session.checkout&&session.deskState!=='enterprise'&&<button disabled={busy} onClick={()=>run('desk-checkout')}>Pay ₹499 with Razorpay</button>}
 {!demo&&team.admin&&!session.checkout&&session.deskState!=='enterprise'&&<p>Online payments are paused. <a href="mailto:contact@elloling.com">Contact Elloling</a></p>}
 {team.admin&&<section className="brandSettings"><h3>Workspace branding</h3>
 {team.branded&&!demo?<form onSubmit={e=>{e.preventDefault();void run('save-brand',{company:company.trim(),logo})}}>
 <div className="brandSample"><img alt="" src={logo||'/assets/elloling-el.svg'}/><strong>{company||'Bright Desk'}</strong></div>
 <label>Company display name<input value={company} onChange={e=>rename(e.target.value)} maxLength={70} minLength={2} required/></label>
 <label>Company logo<input type="file" disabled={busy} accept="image/jpeg,image/png,image/webp" onChange={async e=>{
  const file=e.target.files?.[0];if(!file)return
  e.target.value='';wait(true);report('')
  try{setLogo(await makeLogo(file))}catch{report('Select a valid PNG, JPEG or WebP up to 2 MB and 16 megapixels.')}finally{wait(false)}
 }}/></label><small>PNG, JPEG or WebP · 2 MB maximum. Shown in your Desk workspace.</small>
 {problem&&<p role="alert">{problem}</p>}
 <div className="line">{logo&&<button type="button" disabled={busy} onClick={()=>{setLogo('');report('')}}>Remove logo</button>}
 <button className="solid" disabled={busy||company.trim().length<2}>Save branding</button></div>
 </form>:<p>Paid and Enterprise admins can replace the Desk name and logo for their team.</p>}</section>}
 <h3>Authenticator · {team.required?'Required':'Optional'}</h3>
 {team.admin&&team.dedicated&&<><p>Enabling signs you out for setup. Enrolled accounts always need their authenticator.</p>
 <button disabled={busy} onClick={()=>run('require-mfa',{required:!team.required})}>{team.required?'Make optional for new members':'Require for everyone'}</button></>}
 {team.admin&&<><h3>Company domain</h3>{team.domain?<p>@{team.domain}</p>:<form onSubmit={e=>{e.preventDefault();void run('domain',{domain:new FormData(e.currentTarget).get('domain')})}}>
 <p>Add this DNS TXT value at _brightdesk. Once verified the domain cannot be changed here.</p><code>{team.record}</code>
 <label>Domain<input name="domain" required placeholder="example.com"/></label><button disabled={busy}>Verify domain</button></form>}
 <h3>Technicians</h3>{team.team.map((x:Person)=><div className="log" key={x.email}><b>{x.name}</b><p>{x.email} · {x.phone}</p>{x.joined?'Active':<button onClick={()=>{select(x);say('')}}>Reissue temporary password</button>}</div>)}</>}
 </section>
 <aside className="panel">{notice&&<p role="status">{notice}</p>}
 {team.admin?<form key={member?.email||'new'} onSubmit={invite}><h2>{member?'Replace invitation':'Invite a technician'}</h2>
 <p>Use your company domain or explicitly approve Gmail. Give the technician the workspace link and temporary password separately.</p>
 <fieldset disabled={demo}><label>Full name<input name="name" required readOnly={!!member} defaultValue={member?.name} maxLength={120}/></label>
 <label>Work email<input type="email" name="email" required readOnly={!!member} defaultValue={member?.email}/></label>
 <label>Phone<input type="tel" name="phone" required defaultValue={member?.phone} maxLength={22}/></label>
 <label className="inline"><input type="checkbox" name="gmail"/>I approve this Gmail address</label>
 <label>Temporary password<input type="password" name="starter" autoComplete="new-password" minLength={14} maxLength={72} required/></label>
 <p>Use 14–72 characters with uppercase, lowercase, a number and a symbol. Valid once for 48 hours or five failed attempts.</p>
 <button className="solid" disabled={busy}>{member?'Replace password':'Create invitation'}</button> {member&&<button type="button" onClick={()=>select(undefined)}>Cancel</button>}</fieldset></form>:<p>Ask your workspace admin about access or assignments.</p>}</aside>
 </div>
}
export async function workspace(request:Request,demo:boolean,origin:string){
 const session=await request('session')
 if(!session.desk){location.replace('/desk/login');return}
 const plan=await request('open-desk')
 const remaining=Date.parse(plan.until)-Date.parse(plan.serverTime)
 if(remaining>0&&remaining<2147483000)setTimeout(()=>location.replace('/desk/login'),remaining+100)
 const label=demo?'Demo workspace':plan.state==='enterprise'?'Enterprise':(plan.state==='trial'?'Trial':'Subscription')+(plan.until?' until '+new Date(plan.until).toLocaleDateString('en-IN'):'')
 const link=origin+'/desk/login?workspace='+encodeURIComponent(session.workspaceId)
 let rows:Ticket[]=[],admin=false
 async function api(body:any){
   const {op,id,revision,note='',details}=body.data
   if(op==='asset')return request('save-asset',body.data.asset)
   if(op==='load'){
    const team=await request('desk')
    rows=team.tickets;admin=team.admin
    return {brand:team.brand,assets:team.assets||[],manager:admin,personal:team.personal,label,staff:team.roster.map((name:string)=>({name,state:'Active'})),
     tickets:rows.map(ticket),workspace:{details:{company:session.organization}},plus:plan.state!=='trial',
     settingsPanel:<Settings request={request} demo={demo} team={team} link={link} session={session} plan={label}/>,
     tools:<div className="deskTools"><button onClick={()=>location.reload()}>Refresh</button>{admin&&<button onClick={()=>exportRows(rows)}>Export CSV</button>}</div>}
   }
   const d:Details=details
   try{
    if(id&&!admin)return await request('progress',{id,from:rows.find(r=>r.id===id)?.status,status:d.stage,note})
    const {type,subcategory,item,source,group,department,tags,impact,urgency,watch,due,tasks,resolution}=d
    return await request('save-ticket',{id:id||null,asset_id:d.asset||null,revision:revision||0,note,subject:d.subject,description:d.description,
     customer:d.customer.trim(),phone:d.phone.trim(),email:d.email.trim(),customer_type:d.customer_type,category:d.category,
     mode:d.mode,billing:d.billing,invoice:d.invoice,cost:Number(d.cost),technician:d.agent,priority:priorities[levels.indexOf(d.priority)],
     status:d.stage==='Ticket Created'&&d.agent?'Assigned':d.stage,
     desk_details:{type,subcategory,item,source,group,department,tags,impact,urgency,watch,due,tasks,resolution}})
   }catch(e:any){
     if(e.status===409)throw Error('This ticket changed while you were editing. Reload to review the latest version.')
     if(e.status===400)throw Error('Check the contact details, technician, service fields and resolution.')
     throw e
   }
 }
 const first=await api({data:{op:'load'}})
 return <Desk first={first} demo={demo} api={api} logout={async()=>{if(demo){location.assign("/brightdesk");return}await request('logout');location.replace(link)}}/>
}
export async function mount(request:Request,demo=false){
 const root=createRoot(document.getElementById('desk')!)
 try{root.render(await workspace(request,demo,location.origin))}
 catch{root.render(<main className="helpDesk setup"><a href="/desk/login">Return to Desk sign-in</a></main>)}
}
