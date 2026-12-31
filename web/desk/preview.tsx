import {mount} from './workspace'
import type {Asset} from './assets'

// The shared workspace uses an offline data source here. No credentials, messages or persistent changes.
const team=['Priya','Karthik','Meera'].map(name=>({name,email:name.toLowerCase()+'@example.invalid',phone:'Demo',joined:true}))
const assets:Asset[]=[
 ['NW-101','Reception router','Network','In use','Reception','Nila'],
 ['IT-114','Design laptop','Computer','In repair','Studio','Dev'],
 ['PR-080','Laser printer','Printer','In use','Front office','Alex'],
 ['IT-120','Office desktop','Computer','In stock','IT store','']
].map(([tag,name,kind,state,location,custodian],i)=>({id:String(i+1),tag,name,kind,state,location,custodian,warranty:'2027-06-30',serial:'SAMPLE-'+(100+i),revision:1}))
const now=Date.now()
const tickets:any[]=[
 ['Network unavailable at reception','NW – Networking','Ticket Created','1','Nila'],
 ['Set up a new workstation','IN – Installation','Assigned','4','Anu'],
 ['Replace printer cartridge','PR – Printer','Awaiting Spare Parts','3','Alex'],
 ['Invoice export fails','SW – Software','In Progress','','Deepa'],
 ['Repair scanner cable','HW – Hardware','Resolved','','Alex'],
 ['Install security update','SE – Security','Closed','2','Dev'],
 ['Restore portal access','IA – Identity and access','On Hold','','Meena'],
 ['Display flickers after startup','HW – Hardware','Diagnosis','2','Dev']
].map(([subject,category,status,asset_id,customer],i)=>({
 id:String(108-i),number:'#INC-'+(108-i),subject,status,category,asset_id,customer,email:customer.toLowerCase()+'@example.invalid',
 mode:'On-site',billing:'Chargeable',customer_type:'IND',technician:i===0?'':team[i%3].name,
 description:'Sample request for the service team. Check the device and record the result.',notes:[],revision:1,cost:0,
 priority:['P1 – Critical','P3 – Medium','P4 – Low','P2 – High'][i%4],
 created_at:new Date(now-(40+i)*3600000).toISOString(),modified:new Date(now-i*3600000).toISOString(),
 desk_details:{type:i===1?'Service request':'Incident',watch:i===1,due:new Date(now+(i*5-3)*3600000).toISOString(),resolution:[4,5].includes(i)?'Tested with the requester.':''}
}))
async function local(action:string,data?:any){
 switch(action){
 case 'session':return {desk:true,email:'admin@example.invalid',organization:'Sample workspace',role:'admin'}
 case 'open-desk':return {state:'trial'}
 case 'desk':return {admin:true,roster:team.map(x=>x.name),team,domain:'example.invalid',dedicated:true,tickets,assets}
 case 'save-asset':{
  if(assets.some(a=>a.id!==data.id&&a.tag===data.tag))throw Object.assign(Error('Duplicate tag'),{status:409})
  const value={...data,id:data.id||crypto.randomUUID(),revision:data.revision+1}
  if(data.id)assets.splice(assets.findIndex(a=>a.id===data.id),1,value)
  else assets.push(value)
  return value
 }
 case 'save-ticket':{
  const old=tickets.find(t=>t.id===data.id)
  const modified=new Date().toISOString(),number=old?.number||'#INC-'+(101+tickets.length)
  const handover=old&&old.technician!==data.technician?(old.technician||'Unassigned')+' → '+(data.technician||'Unassigned'):''
  const notes=old?[...old.notes,{at:modified,text:['Demo admin',data.status,handover,data.note].filter(Boolean).join(' · ')}]:[]
  const value={...data,id:data.id||crypto.randomUUID(),number,modified,created_at:old?.created_at||modified,revision:data.revision+1,notes}
  if(old)tickets.splice(tickets.indexOf(old),1,value)
  else tickets.unshift(value)
  return {number}
 }
 default:throw Error('Account actions are disabled in demo mode.')
 }
}
void mount(local,true)
