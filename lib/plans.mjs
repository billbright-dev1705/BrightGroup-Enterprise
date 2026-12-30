import {enabled} from './razorpay.mjs'
import {digest,fail,requireProof} from './security.mjs'

export function protect(req,secret,privatePage=false){
 const session=(req.headers.cookie||'').split(/;\s*/).find(x=>x.startsWith(privatePage?'__Host-bgconsole=':'__Host-bgmanaged='))
 const token=session?digest(secret,'csrf:'+session):''
 if(['write','register','checkout','logout'].includes(req.body.action)){
   requireProof(req.headers['x-billing-csrf'],token)
 }
 return token
}
export async function planRequest(call,key_hash,op){
 if(!['access','plan','review'].includes(op))fail(403,'Permission denied.')
 const result=await call('plan',{key_hash,op})
 if(!result)fail(403,'You are not authorized.')
 if(op==='access')return {active:result.active===true}
 if(op==='review')return {payments:result.payments?.filter(p=>p.status==='Approved').map(({utr,...rest})=>rest)}
 const {active,trialEnd,until,orders=[]}=result
 return {active,trialEnd,until,checkout:enabled(),orders:orders.filter(o=>o.status==='Approved').map(({utr,...rest})=>rest)}
}
const month=s=>new Date(Date.parse(s)+19800000).toISOString().slice(0,7)
export function combine(desk,{payments}){
 if(!desk||!Array.isArray(payments))fail(503,'Payment review unavailable.')
 const records=new Map()
 for(const p of payments){
   if(p.status!=='Approved')continue
   const period=month(p.reviewed),k=p.actor+period
   const row=records.get(k)||{actor:p.actor,month:period,amount:0,status:'Paid',revision:0}
   row.amount+=p.amount
   records.set(k,row)
 }
 for(const company of desk.companies){
   const trial=Date.parse(company.joined)+7*86400000
   const until=payments.filter(p=>p.actor===company.actor&&p.status==='Approved').reduce((n,p)=>Math.max(n,Date.parse(p.until)),0)
   company.access=until>Date.now()?'Plus':trial>Date.now()?'Trial':'Expired'
   company.until=new Date(Math.max(trial,until)).toISOString()
   const key=company.actor+desk.month
   if(!records.has(key)&&company.access!=='Trial')records.set(key,{actor:company.actor,month:desk.month,amount:0,status:company.access==='Plus'?'Paid':'Unpaid',revision:0})
 }
 return {...desk,records:[...records.values()],payments}
}
