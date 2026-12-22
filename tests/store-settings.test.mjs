import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initial,apply,sampleStore,quote} from '../lib/retail.mjs'
import {randomUUID} from 'node:crypto'
const change=(state,action,data,storeId,original)=>apply(state,{action,data,storeId},randomUUID(),new Date().toISOString(),original)
const settings=(state,preferences)=>change(state,'settings',{...state.settings,preferences}).state
const sale={lines:[{id:'item0',qty:2}],confirmed:true,total:18000,method:'Cash'}
test('Additional stores have independent settings, stock, numbering, history keys and returns',()=>{
 const primary=sampleStore()
 const both=change(primary,'createStore',{name:'New branch'}).state
 const [{id,state}]=both.stores
 assert.deepEqual(state.products,[])
 assert.throws(()=>change(both,'createStore',{name:'NEW BRANCH'}))
 assert.throws(()=>change(both,'sale',sale,'missing'))
 assert.throws(()=>change(both,'sale',sale,id))
 const added=apply(both,{storeId:id,action:'save',section:'products',data:{sku:'NEW',name:'New item',stock:8,price:9000,category:''}},'item0','now').state
 const {state:after,receipt}=change(added,'sale',sale,id)
 assert.equal(receipt.storeId,id)
 assert.equal(receipt.shop.name,'New branch')
 assert.equal(after.stores[0].state.products[0].stock,6)
 assert.equal(after.stores[0].state.next,2)
 assert.equal(after.next,1)
 assert.deepEqual(after.products,primary.products)
 const refund={confirmed:true,reason:'Test',id:receipt.id}
 assert.throws(()=>change(after,'return',refund,'',receipt))
 assert.equal(change(after,'return',refund,id,receipt).state.stores[0].state.products[0].stock,8)
 const original=change(after,'sale',sale)
 assert.equal(original.receipt.storeId,undefined)
 assert.throws(()=>change(original.state,'return',{...refund,id:original.receipt.id},id,original.receipt))
})
test('Checkout rules apply on the server, incomplete drafts can still be saved',()=>{
 const s=settings(sampleStore(),{contactRule:'Email',limit:2,requireReference:true,referenceLabel:'Repair ID',delivery:true})
 assert.throws(()=>change(s,'sale',sale),/email/)
 assert.equal(change(s,'draft',sale).state.drafts.length,1)
 const customer=apply(s,{action:'save',section:'customers',data:{name:'Test',phone:'',email:'test@example.invalid',company:''}},'one','today').state
 const complete={...sale,customer:'one',reference:'Test'}
 assert.throws(()=>change(customer,'sale',{...complete,reference:''}),/reference/)
 assert.throws(()=>change(customer,'sale',{...complete,lines:[{id:'item0',qty:3}],total:27000}),/limit/)
 assert.throws(()=>change(customer,'sale',{...complete,fulfillment:'Pickup'}),/Pickup/)
 const {receipt}=change(customer,'sale',{...complete,fulfillment:'Delivery'})
 assert.equal(receipt.fulfillment,'Delivery')
 assert.equal(receipt.referenceLabel,'Repair ID')
})
test('Private store settings stay off receipts, even after a return or changed preferences',()=>{
 const raw=sampleStore()
 raw.settings.phone='9876543210'
 const s=settings(raw,{billingEmail:'private@example.invalid',taxId:'private',staff:[{role:'Manager',email:'staff@example.invalid'}],fields:[{name:'Private',value:'Private'}],hideContact:true,hideCustomer:true,printPolicy:true,refundPolicy:'Return within 5 days'})
 assert.equal(quote(s,sale).total,sale.total)
 const {state,receipt}=change(s,'sale',sale)
 assert.equal(receipt.shop.phone,'')
 assert.equal(receipt.shop.policy,'Return within 5 days')
 assert.doesNotMatch(JSON.stringify(receipt),/private|9876543210|staff@example/i)
 const refund=change(settings(state,{}),'return',{id:receipt.id,confirmed:true,reason:'Testing'},'',receipt)
 assert.deepEqual(refund.receipt.shop,receipt.shop)
})
test('Store preferences reject invalid settings, duplicate locations and unrecognized roles',()=>{
 for(const p of [{locations:['MAIN store']},{limit:0},{contactRule:'Anything'},{locations:['Back','back']},{website:'javascript:invalid'},{staff:[{role:'Owner',email:'test@example.invalid'}]}])assert.throws(()=>settings(initial(),p))
 const state=settings(initial(),{locations:['Basement']})
 assert.throws(()=>settings(state,{locations:[]}))
 const updated=change(state,'settings',{...state.settings,footer:'New footer'}).state
 assert.deepEqual(updated.preferences.locations,['Basement'])
})
