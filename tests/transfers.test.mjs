import {test} from 'node:test'
import assert from 'node:assert/strict'
import {apply,initial,unitsAt,mainLocation,quote} from '../lib/retail.mjs'
const product={name:'Canvas shoe',vendor:'Workshop',price:90000,sku:'SHOE',category:'Footwear',stock:12}
const old=initial()
delete old.transfers
const shop=apply(old,{action:'save',section:'products',data:product},'shoe','now').state
const line={id:'shoe',qty:5}
function run(s,action,data,id='event'){
 return apply(s,{action,data},id,'now').state
}
const dispatch=(s,lines=[line],from=mainLocation,to='Outlet',id='trip')=>run(s,'transfer',{lines,from,to},id)
test('Legacy shop, dispatch, payment and receipt conserve units by location',()=>{
 const sent=dispatch(shop)
 assert.equal(shop.products[0].stock,12)
 assert.equal(sent.products[0].stock,7)
 assert.equal(unitsAt(sent.products[0],'Outlet'),0)
 assert.throws(()=>quote(sent,{lines:[{...line,qty:8}]}),/Insufficient/)
 const sold=run(sent,'sale',{lines:[line],method:'Cash',total:450000,confirmed:true})
 const arrived=run(sold,'receiveTransfer',{id:'trip'})
 assert.equal(arrived.products[0].stock,2)
 assert.equal(unitsAt(arrived.products[0],'Outlet'),5)
 assert.equal(arrived.products[0].vendor,'Workshop')
 assert.equal(arrived.transfers[0].status,'Received')
 assert.throws(()=>run(arrived,'receiveTransfer',{id:'trip'}),/closed/)
 assert.throws(()=>run(arrived,'cancelTransfer',{id:'trip'}),/closed/)
 const back=dispatch(arrived,[line],'outlet','main Store','back')
 assert.equal(run(back,'receiveTransfer',{id:'back'}).products[0].stock,7)
})
test('Cancelling returns dispatched units exactly once',()=>{
 const sent=dispatch(shop)
 const cancelled=run(sent,'cancelTransfer',{id:'trip'})
 assert.equal(cancelled.products[0].stock,12)
 assert.throws(()=>run(cancelled,'cancelTransfer',{id:'trip'}))
 assert.throws(()=>run(cancelled,'receiveTransfer',{id:'trip'}))
})
test('Invalid and duplicate lines, untracked stock and location collisions fail atomically',()=>{
 for(const lines of [[],[line,line],[line,{id:'x',qty:2}],...[13,-2,0,2.5].map(qty=>[{...line,qty}])])assert.throws(()=>dispatch(shop,lines))
 assert.throws(()=>dispatch(shop,[line],mainLocation,' main   STORE '))
 assert.throws(()=>dispatch(shop,[line],'Outlet',mainLocation))
 const digital=structuredClone(shop);digital.products[0].unlimited=true
 assert.throws(()=>dispatch(digital))
 assert.equal(shop.products[0].stock,12)
})
test('Stock reconciliation rejects stale counts and protects off-site units',()=>{
 assert.equal(run(shop,'stockCount',{id:'shoe',stock:7,previous:12}).products[0].stock,7)
 assert.throws(()=>run(shop,'stockCount',{id:'shoe',stock:7,previous:5}))
 const sent=dispatch(shop)
 for(const state of [sent,run(sent,'receiveTransfer',{id:'trip'})]){
   for(const action of ['save','archive'])assert.throws(()=>apply(state,{action,section:'products',data:{...product,id:'shoe',unlimited:true}},'abc','now'))
 }
})
