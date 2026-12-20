import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {apply,initial,quote} from '../lib/retail.mjs'
import handler,{config,run} from '../api/billingsys.mjs'
const owner={p_owner:'user_test',p_phone:'a'.repeat(64)}
const product={name:'Test',price:12345,stock:4,sku:'AB-12',category:'Food'}
const save=(section,data)=>({action:'save',section,data})
const item=apply(initial(),save('products',product),'item','now').state
const order={lines:[{id:'item',qty:2,price:1}],method:'UPI',confirmed:true,total:24690}
test('Shop login fails closed without production configuration and a trusted origin',async()=>{
 assert.equal(config({}).ready,false)
 assert.equal(config({CLERK_PUBLISHABLE_KEY:'pk_test_ZG9tYWluLm5ldCQ',CLERK_SECRET_KEY:'sk_test_a',BILLINGSYS_ENABLED:'true',BILLINGSYS_HASH_KEY:'x'.repeat(32),SUPABASE_SERVICE_ROLE_KEY:'key',VERCEL_ENV:'production'}).ready,false)
 const res={setHeader(){},status(n){this.code=n;return this},json(){}}
 await handler({method:'POST',headers:{origin:'https://example.org'}},res)
 assert.equal(res.code,403)
})
test('Prices are taken from stored products, quantity and totals cannot be tampered with',()=>{
 assert.equal(quote(item,order).total,24690)
 for(const data of [{confirmed:false},{total:1},{method:'Bank'},{lines:[]},{lines:[...order.lines,...order.lines]},{lines:[{id:'item',qty:5}]},{lines:[{id:'item',qty:-1}]},{lines:[{id:'other',qty:1}]}]){
  assert.throws(()=>apply(item,{action:'sale',data:{...order,...data}},'sale','now'))
 }
 assert.throws(()=>apply(item,save('products',product),'duplicate','now'))
})
test('Percentage, draft, stock, immutable sale, full return and duplicate return',()=>{
 const state=apply(item,save('discounts',{name:'Welcome',kind:'Percent',value:1250}),'deal','now').state
 const data={...order,discount:'deal',total:21604}
 const draft=apply(state,{action:'draft',data},'draft','now').state
 assert.equal(draft.products[0].stock,4)
 const paid=apply(draft,{action:'sale',data:{...data,draft:'draft'}},'sale','now')
 assert.equal(paid.receipt.total,21604);assert.equal(paid.state.products[0].stock,2)
 assert.equal(paid.state.drafts.length,0)
 const cmd={action:'return',data:{id:'sale',reason:'Damaged',confirmed:true}}
 const refund=apply(paid.state,cmd,'refund','later',paid.receipt)
 assert.equal(refund.state.products[0].stock,4);assert.equal(refund.receipt.total,-21604)
 assert.throws(()=>apply(refund.state,cmd,'bad','later',paid.receipt))
 assert.equal(paid.receipt.total,21604)
})
test('Retry after committed request returns prior receipt and does not change stock again',async()=>{
 let commits=0,version=0,receipt
 const db=async (method,p)=>{
  assert.equal(p.p_owner,owner.p_owner)
  if(method==='read')return {state:item,version}
  if(method==='event')return p.p_request===receipt.id?{receipt}:null
  commits++;version++;receipt=p.p_receipt;return {receipt,version}
 }
 const input={action:'write',command:{action:'sale',data:order},version,request:randomUUID()}
 await run(input,owner,db)
 assert.equal((await run(input,owner,db)).duplicate,true)
 await assert.rejects(run({...input,request:randomUUID()},owner,db),{status:409})
 assert.equal(commits,1)
})
