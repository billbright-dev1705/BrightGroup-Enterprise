import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {managed} from '../api/billingsys.mjs'
import {planRequest,protect,intent,combine} from '../lib/plans.mjs'
const uid=randomUUID(),id=randomUUID(),utr='123456789012'
test('Session-bound CSRF proof is required on protected changes',()=>{
 const headers={cookie:'__Host-bgmanaged=one'}
 const token=protect({body:{action:'session'},headers},'fixture')
 for(const action of ['write','approve','reject','submit','open','cancel','register','logout']){
   const run=h=>protect({body:{action},headers:h},'fixture')
   assert.throws(()=>run(headers),{status:403})
   assert.equal(run({...headers,'x-billing-csrf':token}),token)
   assert.throws(()=>run({cookie:'__Host-bgmanaged=two','x-billing-csrf':token}),{status:403})
 }
})
test('Only the selected term reaches the order function, never a browser price or owner',async()=>{
 let received
 const call=async(m,args)=>{received=args;return {}}
 await planRequest(call,'key','open',{months:6,amount:1,actor:uid,status:'Approved'})
 assert.deepEqual(received,{op:'open',key_hash:'key',term:6})
 for(const months of [0,-1,'1',12,7])await assert.rejects(planRequest(call,'key','open',{months}),{status:400})
 const pay={vpa:'shop@example',payee:'Shop Name'}
 for(const [months,amount] of [[1,39900],[6,179400]]){
   const params=new URL(intent(pay,{months,amount,id})).searchParams
   assert.equal(params.get('am'),(amount/100).toFixed(2))
   assert.equal(params.get('tr'),id.replaceAll('-',''))
   assert.equal(params.get('pa'),pay.vpa)
   assert.equal(params.get('pn'),pay.payee)
   assert.throws(()=>intent(pay,{months,amount:1,id}))
 }
})
test('References and explicit bank confirmation are required, database conflicts fail closed',async()=>{
 const call=async()=>({problem:'changed'})
 for(const args of [{id},{id,utr},{id,utr,matched:1,confirmed:true},{id,utr:'123',matched:39900,confirmed:true}])
   await assert.rejects(planRequest(call,'key','approve',args),{status:400})
 await assert.rejects(planRequest(call,'key','approve',{id,utr,matched:39900,confirmed:true}),{status:409})
 await assert.rejects(planRequest(async()=>({problem:'reference'}),'key','submit',{id,utr}),{status:409})
})
test('Expired accounts can renew but cannot read or write stores, impersonate Pro or approve payments',async()=>{
 let kind='merchant'
 const db=async(m,p)=>{
   if(m==='access')return {kind,uid}
   if(m==='plan')return {active:false}
   if(m==='read')return {state:{},history:[],version:0}
   throw Error('Unexpected access')
 }
 const invoke=action=>managed({},{body:{action,kind:'test',active:true},headers:{cookie:'__Host-bgmanaged=test'}},{},db,async()=>({id:uid,email:'shop@example.invalid',email_confirmed_at:'now'}))
 for(const action of ['read','write'])await assert.rejects(invoke(action),{status:402})
 for(const action of ['approve','reject','overview'])await assert.rejects(invoke(action),{status:403})
 assert.equal((await invoke('plan')).active,false)
 kind='test'
 assert.ok((await invoke('read')).state.settings)
 await assert.rejects(invoke('open'),{status:403})
})
test('Revenue includes only approved bank credits, never pending claims or manual reports',()=>{
 const now=new Date().toISOString(),actor=uid
 const payment={actor,amount:39900,reviewed:now,until:new Date(Date.now()+30*86400000).toISOString()}
 const data=combine({companies:[{actor,joined:now}],records:[{amount:90000}],month:new Date(Date.now()+19800000).toISOString().slice(0,7)},
   {payments:['Pending','Approved','Rejected'].map(status=>({...payment,status}))})
 assert.equal(data.records.length,1)
 assert.equal(data.records[0].amount,39900)
 assert.equal(data.companies[0].access,'Plus')
})
