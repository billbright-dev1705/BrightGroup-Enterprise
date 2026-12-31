import {useState} from 'react'
import {Laptop,Search,Plus,ArrowLeft,ArrowUpRight,Boxes} from 'lucide-react'
import {kinds,conditions} from '../../lib/desk-catalog.mjs'
import type {Item} from '../desk'

export type Asset={id:string|null,tag:string,name:string,kind:string,state:string,serial:string,location:string,custodian:string,warranty:string|null,revision:number}
const blank:Asset={id:null,tag:'',name:'',kind:kinds[0],state:'In stock',serial:'',location:'',custodian:'',warranty:null,revision:0}
type Props={rows:Asset[],tickets:Item[],manager:boolean,open:(ticket:Item|null,asset:string)=>void,save:(asset:Asset)=>Promise<string>}
export function Assets({rows,tickets,manager,open,save}:Props){
 const [warranty,renew]=useState('all'),[query,find]=useState(''),[state,filter]=useState(''),[id,select]=useState(''),[draft,set]=useState<Asset>(),[error,warn]=useState(''),[busy,wait]=useState(false)
 const asset=rows.find(x=>x.id===id)
 const linked=tickets.filter(t=>t.details.asset===id)
 const counts=new Map<string,number>()
 for(const t of tickets)counts.set(t.details.asset,(counts.get(t.details.asset)||0)+1)
 const today=new Date().toLocaleDateString('sv-SE'),soon=new Date(Date.now()+30*86400000).toLocaleDateString('sv-SE')
 const visible=rows.filter(a=>(warranty==='all'||(a.warranty&&(warranty==='expired'?a.warranty<today:a.warranty>=today&&a.warranty<=soon)))&&(!state||a.state===state)&&[a.tag,a.name,a.kind,a.custodian,a.location,a.serial].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 if(manager&&draft){
  const text=(k:'tag'|'name'|'serial'|'custodian'|'location',label:string)=><label>{label}
   <input required={k==='tag'||k==='name'} maxLength={k==='tag'?40:k==='serial'?100:120} value={draft[k]} onChange={e=>set({...draft,[k]:e.target.value})}/></label>
  return <form className="panel assetForm" onSubmit={async e=>{
    e.preventDefault();if(busy)return
    if(!/^[a-z0-9][a-z0-9._/-]{0,39}$/i.test(draft.tag.trim())||!draft.name.trim()){warn('Enter a name and a unique tag such as IT-104. Start the tag with a letter or number.');return}
    wait(true);warn('')
    try{const value=await save({...draft,tag:draft.tag.trim().toUpperCase(),name:draft.name.trim()});select(value);set(undefined)}
    catch(e:any){warn(e.status===409?'This tag already exists or the asset changed. Check the register before retrying.':e.message)}
    finally{wait(false)}
   }}>
   <h2>{draft.id?'Edit asset':'Register an asset'}</h2><p>Use a unique tag for each item. Keep passwords and licence keys out of this register.</p>
   <div className="pair">{text('name','Asset name')}{text('tag','Asset tag')}
   <label>Kind<select value={draft.kind} onChange={e=>set({...draft,kind:e.target.value})}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label>
   <label>Lifecycle<select value={draft.state} onChange={e=>set({...draft,state:e.target.value})}>{conditions.map(k=><option key={k}>{k}</option>)}</select></label>
   {text('serial','Serial number')}{text('custodian','Assigned to')}{text('location','Location')}
   <label>Warranty ends<input type="date" value={draft.warranty||''} onChange={e=>set({...draft,warranty:e.target.value||null})}/></label></div>
   {error&&<p role="alert">{error}</p>}
   <div className="line"><button type="button" disabled={busy} onClick={()=>{set(undefined);warn('')}}>Cancel</button>
   <button className="solid" disabled={busy}>{busy?'Saving…':'Save asset'}</button></div>
  </form>
 }
 if(asset)return <><button onClick={()=>select('')}><ArrowLeft size={16}/> All assets</button>
   <div className="caseGrid assetDetail"><article className="panel"><span className="assetState" data-state={asset.state}>{asset.state}</span>
   <h2>{asset.name}</h2><p>{asset.tag} · {asset.kind}</p>
   <dl>{[['Serial number',asset.serial],['Assigned to',asset.custodian],['Location',asset.location],['Warranty ends',asset.warranty&&new Date(asset.warranty+'T00:00:00').toLocaleDateString('en-IN',{dateStyle:'medium'})]].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value||'—'}</dd></div>)}</dl>
   {manager&&<button onClick={()=>set(asset)}>Edit asset</button>}</article>
   <section className="panel"><div className="line"><h3>Ticket history</h3>{manager&&asset.state!=='Retired'&&<button className="solid" onClick={()=>open(null,id)}><Plus size={16}/>Create linked ticket</button>}</div>
    {!linked.length&&<p>No tickets linked yet.</p>}{linked.map(t=><button className="assetLink" key={t.id} onClick={()=>open(t,id)}><span><small>{t.number} · {t.details.stage}</small><b>{t.details.subject}</b></span><ArrowUpRight size={16}/></button>)}</section></div></>
 return <><section className="stockSummary">{conditions.map((s,i)=><button key={s} aria-pressed={s===state} onClick={()=>filter(s===state?'':s)}><i className={'dot dot'+i}/>{s}<strong>{rows.filter(a=>a.state===s).length}</strong></button>)}</section>
 <section className="panel"><div className="line"><h2>{manager?'Asset register':'Linked assets'} · {visible.length}</h2>
 {manager&&<button className="solid" onClick={()=>set(blank)}><Plus size={16}/>Add asset</button>}</div>
 <div className="assetSearch"><select aria-label="Warranty filter" value={warranty} onChange={e=>renew(e.target.value)}><option value="all">All warranties</option><option value="due">Expires within 30 days</option><option value="expired">Expired</option></select><Search size={17}/><input type="search" aria-label="Find assets" placeholder="Search by tag, device, location or owner" value={query} onChange={e=>find(e.target.value)}/>{state&&<button onClick={()=>filter('')}>Clear filter</button>}</div>
 {!visible.length&&<div className="emptyDesk"><Boxes size={32}/><h3>{rows.length?'No matching assets':manager?'Add your first asset':'No linked assets yet'}</h3><p>{rows.length?'Try another name or clear the filters.':manager?'Register a device to keep its service history with each ticket.':'Devices linked to your assignments will appear here.'}</p></div>}
 {visible.map(a=><button className="assetRow" key={a.id} onClick={()=>select(a.id!)}>
 <span className="assetTitle"><Laptop size={20}/><span><b>{a.name}</b><small>{a.tag} · {a.kind}</small></span></span>
 <span>{a.custodian||'Unassigned'}<small>{a.location||'No location'}</small>{a.warranty&&a.warranty<=soon&&<small className="past">{a.warranty<today?'Expired':'Expires'} · {a.warranty}</small>}</span>
 <span className="assetState" data-state={a.state}>{a.state}</span>
 <span>{counts.get(a.id!)||0} {counts.get(a.id!)===1?'ticket':'tickets'}</span><ArrowUpRight size={16}/></button>)}</section></>
}
