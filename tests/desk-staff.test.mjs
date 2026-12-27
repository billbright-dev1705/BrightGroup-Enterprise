import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {service} from '../lib/support.mjs'
const add={op:'add-staff',email:' Demo@Example.org ',name:' Demo '}
const send=(data,run=()=>({ok:true}),product='desk')=>service(run,'session',{data,product})
test('Desk administrator changes are strict, normalized and bound to the session',async()=>{
 await send(add,(method,args)=>{
   assert.equal(method,'support')
   assert.deepEqual(args,{sku:'desk',key_hash:'session',payload:{op:'add-staff',email:'demo@example.org',name:'Demo'}})
   return {ok:true}
 })
 for(const data of [{...add,role:'admin'},{...add,workspace:randomUUID()},{...add,name:' '},{...add,email:'bad'},{op:'remove-staff',id:'not-an-id'},{op:'accept',workspace:randomUUID()}]){
   await assert.rejects(send(data),{status:400})
 }
 for(const data of [add,{op:'teams'},{op:'remove-staff',id:randomUUID()},{op:'load',workspace:randomUUID()}]){
   await assert.rejects(send(data,undefined,'billing'),{status:403})
 }
})
test('Membership conflicts and revoked access fail explicitly',async()=>{
 await assert.rejects(send(add,()=>({problem:'duplicate'})),{status:409})
 await assert.rejects(send(add,()=>({problem:'self'})),{status:400})
 await assert.rejects(send({op:'load',workspace:randomUUID()},()=>null),{status:403})
})
