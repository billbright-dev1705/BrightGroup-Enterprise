import {digest,fail,requireProof,uuidV4 as uuid} from './security.mjs'

export function protect(req,secret){
 const session=(req.headers.cookie||'').split(/;\s*/).find(x=>x.startsWith('__Host-bgmanaged='))
 const token=session?digest(secret,'csrf:'+session):''
 if(['invoice','write','desk','start','register','approve','reject','open','submit','cancel','subscription','logout'].includes(req.body.action)){
   requireProof(req.headers['x-billing-csrf'],token)
 }
 return token
}
export function intent({payee,vpa},order){
 if(!/^[\w.-]+@[\w.-]+$/.test(vpa)||!payee||!uuid.test(order.id)||order.amount!==(order.product==='desk'?{1:29900}:{1:39900,6:179400})[order.months])fail(503,'Payment details unavailable.')
 const params=new URLSearchParams({pa:vpa,pn:payee,tr:order.id.replaceAll('-',''),tn:(order.product==='desk'?'Bright Desk ':'Bright Billing ')+order.id.slice(0,8),am:(order.amount/100).toFixed(2),cu:'INR'})
 return 'upi://pay?'+params.toString().replaceAll('+','%20')
}
export async function planRequest(call,key_hash,op,body){
 const {id,months,utr,matched,confirmed}=body
 const args={key_hash,op}
 if(body.product==='desk'&&!['review','approve','reject'].includes(op))args.sku='desk'
 if(op==='open'){
   if((args.sku==='desk'&&months!==1)||![1,6].includes(months))fail(400,'Select a valid Plus term.')
   args.term=months
 }
 if(['cancel','submit','approve','reject'].includes(op)){
   if(typeof id!=='string'||!uuid.test(id))fail(400,'Select an order.')
   args.oid=id
 }
 if(['submit','approve'].includes(op)){
   if(typeof utr!=='string'||!/^\d{12}$/.test(utr))fail(400,'Enter the 12-digit UPI reference.')
   args.ref=utr
 }
 if(op==='approve'){
   if(confirmed!==true||![29900,39900,179400].includes(matched))fail(400,'Confirm the exact bank credit.')
   args.matched=matched
 }
 const result=await call('plan',args)
 if(!result)fail(403,'You are not authorized.')
 if(result.problem)fail(409,({changed:'Order changed. Refresh to check its status.',reference:'This UPI reference is already in review or paid. Contact support.',limit:'Too many orders. Please wait an hour.',match:'The bank amount or reference does not match this order.'})[result.problem]||'Review this order.')
 if(result.account){
   const order=result.orders.find(r=>r.status==='Open')
   if(!order)fail(503,'Refresh to check your payment.')
   result.intent=intent(result.account,order)
   try{
     const {default:qr}=await import('qrcode-generator')
     const code=qr(0,'M')
     code.addData(result.intent)
     code.make()
     result.qr=code.createDataURL(6,24)
   }catch{ /* The verified UPI handle and intent remain available. */ }
 }
 return result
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
   company.deskUntil=payments.filter(p=>p.actor===company.actor&&p.product==='desk'&&p.status==='Approved').map(p=>p.until).sort().at(-1)
   company.access=until>Date.now()?'Plus':trial>Date.now()?'Trial':'Expired'
   company.until=new Date(Math.max(trial,until)).toISOString()
   const key=company.actor+desk.month
   if(!records.has(key)&&company.access!=='Trial')records.set(key,{actor:company.actor,month:desk.month,amount:0,status:company.access==='Plus'?'Paid':'Unpaid',revision:0})
 }
 return {...desk,records:[...records.values()],payments}
}
