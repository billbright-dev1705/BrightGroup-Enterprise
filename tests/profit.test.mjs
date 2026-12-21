import {test} from 'node:test'
import assert from 'node:assert/strict'
import {apply,initial,quote,netLines} from '../lib/retail.mjs'
const now='2026-01-01T00:00:00Z'
const product={name:'Example',sku:'ABC',stock:10,category:'Shoes',price:10000,purchasePrice:6500}
function save(s,data,id='p',section='products'){
 return apply(s,{action:'save',section,data},id,now).state
}
function checkout(s,lines,discount){
 const total=quote(s,{lines,discount}).total
 return apply(s,{action:'sale',data:{lines,discount,confirmed:true,total,method:'Cash'}},'bill',now)
}
test('Optional purchase price is validated, preserved for older clients and explicitly clearable',()=>{
 const s=save(initial(),product)
 for(const purchasePrice of [-1,1.1,'',100000001])assert.throws(()=>save(s,{...product,id:'p',purchasePrice}))
 const updated=save(s,{...product,id:'p',purchasePrice:undefined})
 assert.equal(updated.products[0].purchasePrice,6500)
 assert.equal(save(updated,{...product,id:'p',purchasePrice:null}).products[0].purchasePrice,null)
})
test('No raw cost on quotes, drafts or receipts. Checkout ignores client profit and reverses original profit on refund',()=>{
 let s=save(initial(),product)
 s=save(s,{name:'Promo',kind:'Percent',value:1000},'code','discounts')
 const lines=[{id:'p',qty:2,profit:9999,purchasePrice:0}]
 const draft=apply(s,{action:'draft',data:{lines}},'draft',now).state.drafts[0]
 for(const item of [quote(s,{lines}),draft]){
   assert.equal('profit' in item.lines[0],false)
   assert.equal('purchasePrice' in item.lines[0],false)
 }
 const {state,receipt}=checkout(s,lines,'code')
 assert.equal(JSON.stringify(receipt).includes('purchasePrice'),false)
 assert.deepEqual(netLines(receipt),[{net:18000,profit:5000}])
 const changed=save(state,{...state.products[0],purchasePrice:3000})
 const refund=apply(changed,{action:'return',data:{id:'bill',reason:'Test',confirmed:true}},'refund',now,receipt).receipt
 assert.deepEqual(netLines(refund),[{net:-18000,profit:-5000}])
 assert.equal(netLines(receipt)[0].profit,5000)
})
test('Unknown costs stay unknown, zero costs count, and fractional discounts reconcile even for losses',()=>{
 let s=initial()
 for(const [i,cost] of [0,11000,undefined].entries())
   s=save(s,{...product,sku:'X'+i,purchasePrice:cost},String(i))
 s=save(s,{name:'Promo',kind:'Fixed',value:1},'code','discounts')
 const {receipt}=checkout(s,['0','1','2'].map(id=>({id,qty:1})),'code')
 const amounts=netLines(receipt)
 assert.deepEqual(amounts.map(a=>a.profit),[10000,-1001,null])
 assert.equal(amounts.reduce((n,a)=>n+a.net,0),receipt.total)
})
