import test from 'node:test'
import assert from 'node:assert/strict'
import {notifyAssignment} from '../lib/desk-mail.mjs'
import {verifyDomain} from '../lib/desk-domain.mjs'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
test('the actual Desk client initializes handlers and starts the session check',()=>{
 const calls=[]
 runInNewContext(readFileSync('apps/amc/desk.js','utf8'),{$:()=>({}),request:action=>{calls.push(action);return new Promise(()=>{})}})
 assert.deepEqual(calls,['session'])
})
test('only the current database assignment receives a portal-only email in production',async()=>{
 const env={VERCEL_ENV:'production',DESK_GMAIL_USER:'sender@example.org',DESK_GMAIL_PASSWORD:'fixture',BILLINGSYS_SUPABASE_SECRET:'sb_secret_test'}
 const marks=[],messages=[]
 const service=async(c,method,args)=>{
   assert.equal(method,'desk_mail')
   assert.equal(args.team,'team');assert.equal(args.job,'job')
   marks.push(args.result)
   return {email:marks.length===1?'technician@example.org':null}
 }
 const transport=cfg=>({sendMail:async m=>{
   assert.equal(cfg.secure,true);assert.equal(cfg.port,465)
   messages.push(m);return {accepted:['technician@example.org']}
 }})
 const run=e=>notifyAssignment('job','team',e,service,transport)
 assert.equal(await run({...env,VERCEL_ENV:'preview'}),'pending')
 assert.equal(await run(env),'accepted');await run(env)
 assert.deepEqual(marks,['claim','accepted','claim'])
 assert.equal(messages.length,1);assert.equal(messages[0].to.address,'technician@example.org')
 assert.ok(messages[0].text.includes('https://brightgroup-tau.vercel.app/desk/login'))
 assert.ok(!messages[0].text.includes('technician@example.org'))
})
test('a mismatched TXT record cannot verify a company',async()=>{
 await assert.rejects(verifyDomain('example.org','team','user',{resolveTxt:async()=>[['brightdesk-verification=other']]}),{status:400})
})
