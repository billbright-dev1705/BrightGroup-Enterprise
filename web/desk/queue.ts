import type { Item } from '../desk'

export const sortModes=['Recently updated','Due soonest','Priority first','Oldest first'] as const
export type Sort=typeof sortModes[number]
const priorities=['Urgent','High','Medium','Low']
const active=({details:d}:Item)=>d.status==='Open'||d.status==='Pending'
export function quickViews(now:number):Record<string,(t:Item)=>boolean>{
 return {
  'Unresolved':active,
  'P1 & P2':t=>active(t)&&['Urgent','High'].includes(t.details.priority),
  'Due within 4h':t=>{
   const remaining=Date.parse(t.details.due)-now
   return active(t)&&remaining>=0&&remaining<=4*3600000
  },
  'Open tasks':t=>active(t)&&t.details.tasks.some(x=>!x.done)
 }
}
export function orderTickets(items:Item[],sort:Sort){
 const recent=(a:Item,b:Item)=>Date.parse(b.modified)-Date.parse(a.modified)
 return [...items].sort((a,b)=>{
  if(sort==='Oldest first')return Date.parse(a.created)-Date.parse(b.created)||recent(a,b)
  if(sort==='Recently updated')return recent(a,b)
  const closed=Number(active(b))-Number(active(a))
  const rank=sort==='Priority first'?priorities.indexOf(a.details.priority)-priorities.indexOf(b.details.priority):0
  return closed||rank||Date.parse(a.details.due)-Date.parse(b.details.due)||recent(a,b)
 })
}
export const outlines:Record<string,string>={
 'Diagnosis':'Symptoms observed: \nChecks performed: \nNext step: ',
 'Handover':'Work completed: \nOutstanding issue: \nNext owner and follow-up time: ',
 'Waiting for parts':'Part required: \nExpected arrival: \nNext update: ',
 'Resolution checks':'Fix applied: \nTest performed: \nRequester confirmation: '
}
export function insertOutline(note:string,key:string){
 const text=Object.hasOwn(outlines,key)?outlines[key]:''
 if(!text)return note
 const result=note?note+'\n\n'+text:text
 return result.length<=1000?result:note
}
