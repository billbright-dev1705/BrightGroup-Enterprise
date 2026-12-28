import {test} from 'node:test'
import assert from 'node:assert/strict'
import {widget,verifyBot} from '../lib/bot.mjs'

const env={TURNSTILE_SITE_KEY:'test-site-key',TURNSTILE_SECRET_KEY:'server-only-fixture'}
const origin='https://example.test'
test('Bot verification stays local when unconfigured and partial configuration blocks requests',async()=>{
 assert.equal(widget('staff',{}),'')
 assert.ok(!widget('staff',env).includes(env.TURNSTILE_SECRET_KEY))
 await verifyBot('',origin,'billing',{},()=>assert.fail())
 await assert.rejects(verifyBot('token',origin,'staff',{TURNSTILE_SITE_KEY:env.TURNSTILE_SITE_KEY}),{status:503})
})
test('Human check requires a fresh, successful provider verdict for this host and product',async()=>{
 const answer={hostname:'example.test',action:'billing',success:true}
 const send=result=>async(url,options)=>{
   assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify')
   assert.equal(options.body.get('secret'),env.TURNSTILE_SECRET_KEY)
   assert.equal(options.body.get('response'),'token')
   return Response.json(result)
 }
 for(const token of [undefined,'','x'.repeat(2049)])await assert.rejects(verifyBot(token,origin,'billing',env,send(answer)),{status:403})
 for(const change of [{action:'staff'},{hostname:'other.test'},{success:false},{success:'true'}]){
   await assert.rejects(verifyBot('token',origin,'billing',env,send({...answer,...change})),{status:403})
 }
 await assert.rejects(verifyBot('token',origin,'billing',env,async()=>{throw Error()}),{status:503})
 await verifyBot('token',origin,'billing',env,send(answer))
})
