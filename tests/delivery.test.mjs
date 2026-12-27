import test from 'node:test'
import assert from 'node:assert/strict'
import {mailConfig,message,dispatch,deliver,download} from '../lib/delivery.mjs'
import {validateBilling} from '../lib/validation.mjs'
import {protect} from '../lib/plans.mjs'
import cron from '../api/deliveries.mjs'

const env={VERCEL_ENV:'production',ELLOLING_MAIL_PROVIDER:'resend',ELLOLING_MAIL_SINCE:'2026-01-01T00:00:00Z',
 ELLOLING_MAIL_FROM:'team@example.com',ELLOLING_RESEND_KEY:'fixture'}
const welcome={id:'test',email:'user@example.com',name:'Ria <a>',product:'desk'}
test('external mail requires production, provider, credentials and an explicit activation time',()=>{
 for(const [key,value] of Object.entries({VERCEL_ENV:'preview',ELLOLING_MAIL_PROVIDER:'off',ELLOLING_MAIL_SINCE:'',ELLOLING_MAIL_FROM:'bad',ELLOLING_RESEND_KEY:''}))
   assert.equal(mailConfig({...env,[key]:value}),null)
 assert.equal(mailConfig({}),null)
 assert.equal(mailConfig(env).provider,'resend')
})
test('welcome uses product and escaped login name, Resend reuses the job key',async()=>{
 const status=await dispatch(mailConfig(env),welcome,async(url,options)=>{
   assert.equal(url,'https://api.resend.com/emails')
   assert.equal(options.headers['Idempotency-Key'],'elloling-test')
   const body=JSON.parse(options.body)
   assert.equal(body.to,welcome.email)
   assert.match(body.html,/Ria &lt;a&gt;/)
   assert.match(body.text,/Bright Desk by Elloling/)
   return {ok:true}
 })
 assert.equal(status,'sent')
 assert.match(message({...welcome,product:'billing'}).text,/Bright Billing/)
})
test('SMTP uses secure Gmail and one recipient without network or files',async()=>{
 const cfg=mailConfig({...env,ELLOLING_MAIL_PROVIDER:'gmail',ELLOLING_MAIL_FROM:'example@gmail.com',ELLOLING_GMAIL_APP_PASSWORD:'fixture'})
 assert.equal(await dispatch(cfg,welcome,null,{createTransport(options){
   assert.equal(options.secure,true)
   assert.equal(options.host,'smtp.gmail.com')
   return {close(){},async sendMail(body){assert.equal(body.to,welcome.email);return {accepted:[body.to]}}}
 }}),'sent')
})
test('uncertain delivery is held for review',async()=>{
 const steps=[]
 await deliver(async(_,row)=>{steps.push(row.op);return welcome},mailConfig(env),{},async()=>{throw Error()})
 assert.deepEqual(steps,['claim','review'])
})
test('invoice downloads escape markup and require identity, expiry, CSRF and strict schema',async()=>{
 const id='00000000-0000-4000-8000-000000000001'
 const body={action:'invoice',channel:'email',id}
 validateBilling(body)
 assert.throws(()=>validateBilling({...body,email:'another@example.com'}))
 assert.throws(()=>protect({headers:{},body},'fixture'))
 await assert.rejects(download(async()=>null,'user',id),{status:404})
 const {html}=await download(async(_,args)=>{
   assert.equal(args.actor,'user')
   assert.equal(args.sale_id,id)
   return {created:'2026-01-01',shop:'A & B',number:'B-12',lines:[{name:'<script>',price:100,qty:2}],subtotal:200,discount:0,tax:0,total:200}
 },'user',id)
 assert.match(html,/&lt;script&gt;/)
 assert.doesNotMatch(html,/<script>/)
 assert.match(html,/₹2.00/)
})
test('scheduled sweep rejects unauthenticated requests',async()=>{
 let status
 await cron({method:'GET',headers:{}},{setHeader(){},status(s){status=s;return {end(){}}}})
 assert.equal(status,403)
})
