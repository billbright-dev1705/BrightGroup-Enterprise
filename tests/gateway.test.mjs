import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomUUID,randomBytes} from 'node:crypto'
import {checkout,capture,enabled} from '../lib/razorpay.mjs'
import {confirmCallback} from '../lib/sales-mail.mjs'
import webhook from '../api/razorpay.mjs'
const reference=randomUUID(),secret=randomBytes(32).toString('hex')
const env={VERCEL_ENV:'production',RAZORPAY_ENABLED:'true',RAZORPAY_KEY_ID:'rzp_live_'+'fixture',RAZORPAY_KEY_SECRET:randomUUID(),RAZORPAY_WEBHOOK_SECRET:secret}
test('only a live deployment with separate credentials may create hosted checkouts',async()=>{
 assert.equal(enabled({...env,VERCEL_ENV:'preview'}),false)
 assert.equal(enabled({...env,RAZORPAY_ENABLED:''}),false)
 assert.equal(enabled({...env,RAZORPAY_KEY_ID:'rzp_test_fixture'}),false)
 assert.equal(enabled({...env,RAZORPAY_KEY_SECRET:secret}),false)
 for(const [product,amount] of [['billing',39900],['desk',49900]]){
  const url='https://rzp.io/rzp/fixture'
  let attached=false
  const result=await checkout(async(op,p)=>{
   if(op==='reserve'){assert.equal(p.product,product);return {reference,amount,expires:1234567}}
   assert.equal(op,'attach');attached=true;return true
  },product,randomUUID(),randomUUID(),env,async(endpoint,opts)=>{
    assert.equal(endpoint,'https://api.razorpay.com/v1/payment_links')
    const b=JSON.parse(opts.body)
    assert.equal(b.amount,amount);assert.equal(b.currency,'INR');assert.equal(b.accept_partial,false)
    assert.equal(b.reference_id,reference);assert.equal(b.customer,undefined)
    return Response.json({...b,id:'plink_sample',status:'created',short_url:url})
  })
  assert.deepEqual(result,{url});assert.ok(attached)
 }
})
test('only raw signed and captured full INR payments for matching orders reach the database',async()=>{
 const link={reference_id:reference,status:'paid',id:'plink_a',amount:39900,amount_paid:39900,currency:'INR',order_id:'order_A'}
 const payment={id:'pay_X',status:'captured',captured:true,amount:39900,currency:'INR',order_id:'order_A'}
 let calls=0
 async function deliver(change={},tamper=false){
  const bytes=Buffer.from(JSON.stringify({event:'payment_link.paid',payload:{payment_link:{entity:link},payment:{entity:{...payment,...change}}}},null,2))
  const sig=createHmac('sha256',secret).update(bytes).digest('hex')
  return capture(tamper?Buffer.concat([bytes,Buffer.from(' ')]):bytes,sig,secret,async(op,b)=>{
    assert.equal(op,'capture');assert.deepEqual(b,{reference,link:link.id,provider_order:link.order_id,payment:payment.id,paise:39900});calls++;return true
  })
 }
 assert.equal(await deliver({},true),401)
 for(const change of [{amount:100},{currency:'USD'},{captured:false},{order_id:'order_B'},{status:'authorized'},{amount_refunded:1}])assert.equal(await deliver(change),204)
 assert.equal(calls,0);assert.equal(await deliver(),200);assert.equal(calls,1)
 assert.equal((await webhook.fetch(new Request('https://example.invalid'))).status,405)
})
test('confirmation has fixed copy and a single recipient, with no live mail',async()=>{
 const recipient='review@example.test',sender={VERCEL_ENV:'production',DESK_GMAIL_USER:'mail@example.test',DESK_GMAIL_PASSWORD:randomUUID()}
 const fake=()=>({sendMail:async mail=>{
  assert.equal(mail.to.address,recipient);assert.match(mail.text,/during business hours/)
  return {accepted:[recipient]}
 }})
 assert.equal(await confirmCallback(recipient,'Bright Desk',sender,fake),true)
 assert.equal(await confirmCallback(recipient,'Bright Billing',{...sender,VERCEL_ENV:'preview'},fake),false)
})
