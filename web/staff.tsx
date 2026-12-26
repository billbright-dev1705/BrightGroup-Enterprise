import {useEffect,useState,type FormEvent,type ReactNode} from 'react'
import {Users,UserPlus,Trash2,ArrowRight,ShieldCheck} from 'lucide-react'

export type Member={id:string,name:string,email:string,state:'Active'|'Pending'|'Expired'}
type Change={op:'add-staff',name:string,email:string}|{op:'remove-staff',id:string}
type Team={key:string,invitation:string,pending:boolean,company:string}
type API=(body:object)=>Promise<any>
const message=(e:unknown)=>e instanceof Error?e.message:'Please try again.'

export function Staff({members,owner,demo,change}:{members:Member[],owner:string,demo:boolean,change:(c:Change)=>Promise<void>}){
 const [confirm,ask]=useState(''),[busy,wait]=useState(false),[error,warn]=useState(''),[notice,say]=useState('')
 async function commit(c:Change,form?:HTMLFormElement){
   if(busy)return
   wait(true);warn('');say('')
   try{
     if(c.op==='add-staff'){
       if(!c.name)throw Error('Enter a full name.')
       if(c.email===owner.toLowerCase())throw Error('You already administer this workspace.')
       if(members.some(m=>m.email===c.email))throw Error('This email is already listed.')
     }
     await change(c)
     form?.reset();ask('')
     say(c.op==='add-staff'?(demo?'Sample staff added. No invitation was sent.':'Staff entry created. Share the Desk login link with your teammate.'):'Workspace access removed. Ticket history is unchanged.')
   }catch(e){warn(message(e))}finally{wait(false)}
 }
 function add(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   const f=new FormData(e.currentTarget)
   void commit({op:'add-staff',name:String(f.get('name')).trim(),email:String(f.get('email')).trim().toLowerCase()},e.currentTarget)
 }
 return <section className="panel deskTeam">
   <div className="line"><h2><Users size={19}/> Staff access</h2><span>{members.length} listed</span></div>
   <p>Staff can view and update all tickets in this Desk. Only the workspace administrator can manage access.</p>
   <div className="teamOwner"><ShieldCheck size={18}/><b>{owner}</b><span>Administrator</span></div>
   <form onSubmit={add} method="post" className="staffFields">
     <label>Full name<input name="name" required maxLength={80} autoComplete="off" placeholder="Teammate’s name"/></label>
     <label>Work email<input name="email" type="email" required maxLength={254} autoComplete="off" placeholder="name@example.com"/></label>
     <button className="solid" disabled={busy}><UserPlus size={16}/>Add staff</button>
   </form>
   {demo?<p>Demo only. Use made-up email addresses. Refresh to clear changes.</p>:
     <p>Share <a href="/desk/login">{location.origin}/desk/login</a> directly. Your teammate must verify the email above and join within 7 days. No invitation email is sent automatically.</p>}
   {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
   {members.map(m=><article className="staffRow" key={m.id}>
     <div><b>{m.name}</b><small>{m.email}</small></div>
     <span className={'staffState '+m.state}>{m.state}</span>
     {confirm!==m.id?<button type="button" disabled={busy} aria-label={'Remove '+m.name} onClick={()=>{ask(m.id);say('');warn('')}}><Trash2 size={15}/>Remove</button>:
     <div role="group" aria-label="Confirm removal" className="removeStaff">
       <b>Remove {m.email} from this Desk?</b><p>Access ends immediately. Existing tickets and other workspaces are preserved.</p>
       <button disabled={busy} onClick={()=>ask('')}>Cancel</button>
       <button className="danger" disabled={busy} onClick={()=>commit({op:'remove-staff',id:m.id})}>Remove access</button>
     </div>}
   </article>)}
 </section>
}

export function Workspaces({api,logout,email,children}:{api:API,logout:()=>void,email:string,children:(workspace?:string)=>ReactNode}){
 const [teams,set]=useState<Team[]>(),[error,warn]=useState(''),[busy,wait]=useState(false)
 const current=new URLSearchParams(location.search).get('team')
 useEffect(()=>{api({action:'desk',data:{op:'teams'}}).then(r=>set(r.teams)).catch(e=>warn(message(e)))},[])
 async function join(team:Team){
   if(busy)return
   warn('');wait(true)
   try{
     if(team.pending)await api({action:'desk',data:{op:'accept',workspace:team.key,invitation:team.invitation}})
     location.assign('/desk?team='+encodeURIComponent(team.key))
   }catch(e){warn(message(e));wait(false)}
 }
 const selected=teams?.find(t=>t.key===current&&!t.pending)
 if(selected)return <>{children(selected.key)}</>
 if(teams&&((!teams.length&&!current)||current==='personal'))return <>{children()}</>
 return <main className="helpDesk setup"><section className="sheet deskChooser">
   <div className="line"><h1>Bright Desk</h1><button onClick={logout}>Log out</button></div>
   <p>{email}</p>
   <h2>{teams?'Choose a workspace':'Opening your workspaces…'}</h2>
   {current&&current!=='personal'&&teams&&<p role="alert">This workspace is unavailable. Ask the administrator to check your access.</p>}
   {error&&<p role="alert">{error}</p>}
   {teams?.map(team=><button className="teamChoice" key={team.key} disabled={busy} onClick={()=>join(team)}>
     <span><b>{team.company}</b><small>{team.pending?'Invitation · Staff access':'Staff workspace'}</small></span>
     <span>{team.pending?'Join':'Open'} <ArrowRight size={15}/></span>
   </button>)}
   {teams&&<a href="/desk?team=personal">Manage my own Desk</a>}
   {!teams&&error&&<button onClick={()=>location.reload()}>Retry</button>}
 </section></main>
}
