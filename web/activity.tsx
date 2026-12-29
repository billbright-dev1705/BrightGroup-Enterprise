import {useState} from 'react'
import {Boxes,Headset,UsersRound,TicketCheck} from 'lucide-react'

type Team={id:string,name:string,status:string,paid_until?:string,trial_end?:string,users:number,technicians:number,tickets:number,outstanding:number}
export type Activity={teams:Team[],catalog:{actor:string,products:number,archived:number}[]}
type Company={actor:string,access?:string,enabled:boolean,last_login:string|null}
const live=(t:Team)=>['Enterprise','Paid','Trial'].includes(t.status)
const count=(n:number)=>n.toLocaleString('en-IN')
const date=(d:string)=>new Date(d).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'})

export function ActivityPanel({activity,companies}:{activity:Activity,companies:Company[]}){
 const [term,search]=useState('')
 const [filter,choose]=useState('All')
 const {teams,catalog}=activity
 const products=catalog.reduce((a,c)=>a+c.products,0),archived=catalog.reduce((a,c)=>a+c.archived,0)
 const seats=teams.filter(live).reduce((n,t)=>n+t.users,0)
 const signed=companies.filter(c=>c.last_login&&Date.parse(c.last_login)>Date.now()-7*86400000).length
 const enabled=companies.filter(c=>c.enabled&&['Trial','Plus'].includes(c.access||'')).length
 const visible=teams.filter(t=>(filter==='All'||filter===t.status)&&t.name.toLowerCase().includes(term.trim().toLowerCase()))
 return <section className="platformActivity" aria-label="Current product activity">
  <div className="activityStrip">
   <article><UsersRound/><span>Billing · Active users</span><strong>{count(enabled)}</strong><small>{count(signed)} signed in over 7 days</small></article>
   <article><Boxes/><span>Billing · Products added</span><strong>{count(products)}</strong><small>{count(products-archived)} active · {count(archived)} archived</small></article>
   <article><Headset/><span>Desk · Active users</span><strong>{count(seats)}</strong><small>{teams.filter(live).length} active workspaces</small></article>
   <article><TicketCheck/><span>Desk · Tickets</span><strong>{count(teams.reduce((n,t)=>n+t.tickets,0))}</strong><small>{count(teams.reduce((n,t)=>n+t.outstanding,0))} still open</small></article>
  </div>
  <div className="deskBox activityTeams">
   <div className="spread"><h2>Bright Desk <small>{teams.length} workspaces</small></h2>
    <div className="teamSearch">
     <input type="search" aria-label="Search Desk workspaces" value={term} placeholder="Find a workspace" onChange={e=>search(e.target.value)}/>
     <select aria-label="Desk access" value={filter} onChange={e=>choose(e.target.value)}>
       {['All','Paid','Trial','Enterprise','Locked','Disabled','Not started'].map(v=><option key={v} value={v}>{v==='All'?'All plans':v}</option>)}
     </select>
    </div>
   </div>
   {!visible.length&&<p>{teams.length?'No matching workspaces.':'No Desk workspaces yet.'}</p>}
   {visible.map(t=><div className="activityRow" key={t.id}>
     <b>{t.name}</b>
     <span className={'deskBadge '+(t.status==='Trial'?'deskUnrecorded':live(t)?'deskPaid':'deskUnpaid')}>{t.status}</span>
     <span>{count(t.users)} enabled users<small>{count(t.technicians)} technicians</small></span>
     <span>{count(t.tickets)} tickets<small>{count(t.outstanding)} open</small></span>
     <span>{t.status==='Enterprise'?'Enterprise agreement':t.paid_until?'Paid through '+date(t.paid_until):t.trial_end?'Trial ends '+date(t.trial_end):'No payment on record'}</span>
   </div>)}
   <p className="activityHint">Current access across both products. Active users have enabled accounts and valid access. Billing excludes test shops. Desk shows subscription dates only. Its charges are excluded from Billing revenue.</p>
  </div>
 </section>
}
