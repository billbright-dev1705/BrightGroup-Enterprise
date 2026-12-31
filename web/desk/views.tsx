import {useState} from 'react'
import {ArrowUpRight, Users, UserRoundCog, Clock3, CheckCheck, Timer, Inbox} from 'lucide-react'
import type {Item} from '../desk'
const active=(t:Item)=>['Open','Pending'].includes(t.details.status)
type Team={tickets:Item[],agents:string[]}
function group(tickets:Item[],field:'requester'|'agent',agents:string[]=[]){
 const map=new Map<string,Item[]>(agents.map(name=>[name,[]]))
 for(const t of tickets){
  const name=t.details[field]||(field==='agent'?'Unassigned':'No contact')
  if(!map.has(name))map.set(name,[])
  map.get(name)!.push(t)
 }
 return Array.from(map,([name,rows])=>({name,rows,count:rows.filter(active).length})).sort((a,b)=>b.count-a.count||b.rows.length-a.rows.length||a.name.localeCompare(b.name))
}
export function People({tickets,agents,show,manage}:{show:(t:Item)=>void,manage?:()=>void}&Team){
 const [staff,toggle]=useState(false),[query,search]=useState(''),[person,open]=useState('')
 const list=group(tickets,staff?'agent':'requester',staff?agents:[]).filter(x=>!staff||x.name!=='Unassigned')
 const focus=list.find(x=>x.name===person)
 const visible=list.filter(x=>x.name.toLowerCase().includes(query.trim().toLowerCase()))
 return <section className="panel directory">
 <div className="line"><div className="viewTabs">{['Requesters','Technicians'].map((name,i)=><button key={name} aria-pressed={staff===!!i} onClick={()=>{toggle(!!i);open('');search('')}}>{i?<UserRoundCog size={16}/>:<Users size={16}/>} {name}</button>)}</div>
 {manage&&<button onClick={manage}>Manage team <ArrowUpRight size={15}/></button>}</div>
 {focus?<><button onClick={()=>open('')}>← All {staff?'technicians':'requesters'}</button>
 <h2>{focus.name}</h2><p>{focus.count} unresolved · {focus.rows.length} total</p>
 {focus.rows.map(t=><button key={t.id} className="assetLink" onClick={()=>show(t)}><span><small>{t.number} · {t.details.stage}</small><b>{t.details.subject}</b></span><ArrowUpRight size={16}/></button>)}</>:
 <><input type="search" aria-label="Search directory" placeholder={staff?'Find a technician':'Find a requester'} value={query} onChange={e=>search(e.target.value)}/>
 <div className="peopleList">{visible.map(({name,rows,count})=><button key={name} onClick={()=>open(name)}>
 <span className="face">{name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}</span><span><b>{name}</b><small>{count} open · {rows.length} total</small></span><ArrowUpRight size={15}/></button>)}</div>
 {!visible.length&&<p>{query?'No matches.':staff?'No technicians yet.':'Requesters appear here when a ticket is created.'}</p>}</>}
 </section>
}
export function Reports({tickets,agents}:Team){
 const [period,change]=useState(0)
 const now=Date.now(),rows=tickets.filter(t=>!period||Date.parse(t.created)>=now-period*86400000)
 const open=rows.filter(active),closed=rows.filter(t=>!active(t)&&t.details.stage!=='Cancelled')
 const elapsed=closed.map(t=>Math.max(0,Date.parse(t.modified)-Date.parse(t.created))).filter(Number.isFinite)
 const average=elapsed.length?Math.round(elapsed.reduce((n,t)=>n+t,0)/elapsed.length/60000):null
 const stats=[
  ['Tickets created',rows.length,Inbox],['Still open',open.length,Clock3],['Resolved or closed',closed.length,CheckCheck],
  ['Overdue',open.filter(t=>Date.parse(t.details.due)<now).length,Timer]
 ] as const
 const team=group(rows,'agent',agents)
 return <><div className="line reportControls"><label>Created <select value={period} onChange={e=>change(Number(e.target.value))}><option value={0}>All time</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></label></div>
 <section className="reportStats">{stats.map(([label,count,Icon])=><article className="panel" key={label}><Icon size={18}/><small>{label}</small><strong>{count}</strong></article>)}</section>
 <div className="reportGrid"><section className="panel"><h3>Technician workload</h3><p>Unresolved / total assigned</p>
 {team.map(x=><div className="loadBar" key={x.name}><span>{x.name}</span><progress value={x.count} max={Math.max(1,...team.map(y=>y.rows.length))}/><b>{x.count} / {x.rows.length}</b></div>)}
 {!team.length&&<p>No work recorded in this period.</p>}</section>
 <section className="panel"><h3>Resolution overview</h3><strong className="bigNumber">{rows.length?Math.round(closed.length/rows.length*100)+'%':'—'}</strong>
 <p>Resolved or closed, excluding cancellations from the completed count.</p><hr/><h3>Average resolution time</h3>
 <b>{average===null?'No completed tickets':Math.floor(average/60)+'h '+average%60+'m'}</b><p>Estimate from creation to last update on completed tickets.</p></section></div></>
}
