import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {initial,apply,quote,sampleStore} from '../lib/retail.mjs'
const now='2026-12-23T00:00:00Z'
const act=(s,action,data,original=null)=>apply(s,{action,data},randomUUID(),now,original)
function setup(){
 const s=sampleStore()
 return apply(s,{action:'save',section:'customers',data:{name:'Sample',phone:'9000000000',email:'',company:''}},'person',now).state
}
const line=price=>({id:'custom-'+randomUUID(),custom:true,name:'Item',price,qty:1})
const sell=(s,x,method='Cash')=>act(s,'sale',{...x,total:quote(s,x).total,method,confirmed:true})
test('Loyalty awards one noncash point strictly over 200 after discount, never for tax alone',()=>{
 const s=setup()
 s.settings.taxRate=500
 for(const [price,expected] of [[19999,0],[20000,0],[20001,1],[100000,1]]){
  const {state,receipt}=sell(s,{lines:[line(price)],customer:'person',earned:999})
  assert.equal(receipt.earned,expected)
  assert.equal(state.customers[0].points,expected)
  const ret=act(state,'return',{id:receipt.id,reason:'Check',confirmed:true},receipt)
  assert.equal(ret.state.customers[0].points,0)
  assert.equal(ret.receipt.tax,-receipt.tax)
 }
 const x={customer:'person',lines:[line(25000)],manual:{kind:'Fixed',value:5000}}
 assert.equal(sell(s,x).receipt.earned,0)
 assert.equal(quote(s,x).total,21000)
})
test('Draft, abandoned checkout, recovery and paid sale do not duplicate inventory changes',()=>{
 const s=setup(),p=s.products[0],x={customer:'person',lines:[{id:p.id,qty:1}],manual:{kind:'Percent',value:1000},staff:'Cashier'}
 const a=act(s,'draft',x).state
 const b=act(a,'checkout',{...x,draft:a.drafts[0].id}).state
 const id=b.drafts[0].id,c=act(b,'abandon',{id}).state
 assert.equal(c.drafts[0].abandoned,true)
 assert.equal(c.products[0].stock,p.stock)
 const {state,receipt}=sell(c,{...x,draft:id})
 assert.equal(receipt.reduction,Math.round(p.price/10))
 assert.equal(state.drafts.length,0)
 assert.equal(state.products[0].stock,p.stock-1)
 assert.throws(()=>sell(state,{...x,draft:id}))
 assert.throws(()=>quote(s,{...x,manual:{kind:'Percent',value:10001}}))
})
test('Customer and cart identifiers are store scoped; a second workspace has no customer data',()=>{
 const s=act(setup(),'createStore',{name:'Branch'}).state
 const branch=s.stores[0],x={lines:[line(22222)],customer:'person'}
 assert.throws(()=>apply(s,{storeId:branch.id,action:'checkout',data:x},randomUUID(),now))
 assert.equal(initial().customers.length,0)
 assert.throws(()=>quote(initial(),x))
 assert.equal(branch.state.customers.length,0)
})
test('Gift cards are issued only on sale, enforce balance and reverse on refund',()=>{
 const s=setup(),x={customer:'person',lines:[{...line(30000),gift:true}]}
 assert.equal(act(s,'draft',x).state.giftCards,undefined)
 const {state,receipt}=sell(s,x)
 assert.equal(receipt.earned,undefined)
 const card=receipt.issued
 assert.ok(card)
 assert.throws(()=>sell(state,{lines:[line(30001)],card},'Gift card'))
 assert.throws(()=>sell(initial(),{lines:[line(5)],card},'Gift card'))
 const spent=sell(state,{lines:[line(5000)],card},'Gift card')
 assert.equal(spent.state.giftCards[0].balance,25000)
 assert.throws(()=>act(spent.state,'return',{id:receipt.id,confirmed:true,reason:'Test'},receipt))
 const refund=act(spent.state,'return',{id:spent.receipt.id,confirmed:true,reason:'Test'},spent.receipt)
 assert.equal(refund.state.giftCards[0].balance,30000)
})
test('Only small, embedded raster logos can be stored and printed',()=>{
 const s=initial()
 for(const logo of ['https://example.invalid/', 'data:image/svg+xml;base64,AAAA','data:image/png;base64,'+'a'.repeat(25000)])
 assert.throws(()=>act(s,'settings',{...s.settings,logo}))
 const logo='data:image/webp;base64,AAAA'
 const next=act(s,'settings',{...s.settings,logo}).state
 assert.equal(sell(next,{lines:[line(100)]}).receipt.shop.logo,logo)
})
