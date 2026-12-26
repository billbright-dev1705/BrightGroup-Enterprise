import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {portal,service} from '../lib/support.mjs'
import {planRequest,intent} from '../lib/plans.mjs'
import {managed} from '../api/billingsys.mjs'
import {validateBilling} from '../lib/validation.mjs'

const details={subject:'Printer offline',requester:'demo@example.org',description:'Cable loose',priority:'High',status:'Closed',
 agent:'Priya',group:'Repairs',department:'IT',category:'Hardware',tags:'',type:'Incident',impact:'Low',urgency:'Low',
 source:'Phone',resolution:'',watch:false,tasks:[],due:new Date().toISOString()}
const data={op:'edit',id:31,revision:1,note:'',details}
test('Desk edits require a resolution and completed tasks before closure',async()=>{
 const save=details=>service(async(method,args)=>{
   assert.equal(method,'support')
   assert.equal(args.sku,'desk')
   assert.equal(args.key_hash,'session')
   return {saved:31}
 },'session',{product:'desk',data:{...data,details}})
 await assert.rejects(save(details),{status:400})
 await assert.rejects(save({...details,resolution:'Replaced cable',tasks:[{name:'Test',done:false}]}),{status:400})
 assert.equal((await save({...details,resolution:'Printer connected'})).saved,31)
})
test('Workspace identity, concurrent edits and visitor permissions are server-controlled',async()=>{
 const body={product:'desk',data:{...data,details:{...details,status:'Open'}}}
 await assert.rejects(service(null,'s',{...body,product:'billing'}),{status:403})
 await assert.rejects(service(null,'s',{...body,data:{...data,owner_id:randomUUID()}}),{status:400})
 await assert.rejects(service(async()=>null,'s',body),{status:403})
 await assert.rejects(service(async()=>({conflict:true}),'s',body),{status:409})
 await assert.rejects(portal({},{data:{site:randomUUID(),report:details}}),{status:400})
})
test('One-month Desk order cannot buy Billing, or change the price or duration',async()=>{
 const order={id:randomUUID(),months:1,amount:29900,product:'desk'}
 const destination={payee:'Test',vpa:'test@invalid'}
 assert.equal(new URL(intent(destination,order)).searchParams.get('am'),'299.00')
 assert.throws(()=>intent(destination,{...order,product:'billing'}))
 await assert.rejects(planRequest(null,'s','open',{product:'desk',months:6}),{status:400})
 await planRequest(async(_,p)=>{assert.deepEqual(p,{key_hash:'s',op:'open',sku:'desk',term:1});return {}},'s','open',{product:'desk',months:1})
 assert.throws(()=>validateBilling({action:'open',channel:'email',product:'desk',months:1,amount:1}))
})
test('Password resets are bound to the original browser and registered identity',async()=>{
 let cookie=''
 const calls=[],c={origin:'https://example.org',db:'fixture'}
 const auth=async(_,path,payload,token,method)=>{
   calls.push({path,method})
   if(path.startsWith('token?'))return {access_token:'fixture'}
   if(path==='user')return {email_confirmed_at:'today',email:'test@example.org'}
   return {}
 }
 const invoke=body=>managed(c,{body,headers:{cookie}},{setHeader(k,v){cookie=v}},async()=>({limited:false}),auth,{},async()=>{})
 const reset={action:'reset',code:randomUUID(),password:randomUUID(),product:'desk'}
 await assert.rejects(invoke(reset),{status:400})
 await invoke({action:'recover',email:'test@example.org',product:'desk'})
 assert.equal(new URLSearchParams(calls[0].path.split('?')[1]).get('redirect_to'),c.origin+'/desk/reset')
 await assert.rejects(invoke({...reset,product:'billing'}),{status:400})
 assert.equal((await invoke(reset)).ok,true)
 assert.equal(calls.some(v=>v.method==='PUT'),true)
 assert.equal(calls.at(-1).path,'logout?scope=global')
})
