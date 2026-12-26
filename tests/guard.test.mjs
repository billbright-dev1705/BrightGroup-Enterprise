import {test} from 'node:test'
import assert from 'node:assert/strict'
import {config,rpc} from '../lib/database.mjs'
import {verifySignup,validateBilling} from '../lib/validation.mjs'
const live={BILLINGSYS_SUPABASE_SECRET:'sb_secret_fixture',BILLINGSYS_SUPABASE_PUBLISHABLE:'sb_publishable_fixture'}
test('Previews require their own project, origin and keys',async t=>{
 const preview={...live,VERCEL_ENV:'preview',VERCEL_URL:'demo.vercel.app'}
 assert.equal(config(preview).ready,false)
 assert.equal(config({...live,BILLINGSYS_SUPABASE_PUBLISHABLE:'old'}).ready,false)
 const staging={...preview,BILLINGSYS_STAGING_ORIGIN:'https://demo.vercel.app',
   BILLINGSYS_STAGING_SUPABASE_SECRET:'sb_secret_stage',BILLINGSYS_STAGING_SUPABASE_PUBLISHABLE:'sb_publishable_stage'}
 const ref=new URL(config(live).project).hostname.split('.')[0]
 assert.equal(config({...staging,BILLINGSYS_STAGING_SUPABASE_PROJECT_REF:ref}).ready,false)
 const c=config({...staging,BILLINGSYS_STAGING_SUPABASE_PROJECT_REF:'s'.repeat(20)})
 assert.equal(c.ready,true)
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   assert.equal(new URL(url).origin,c.project)
   assert.equal(init.headers.apikey,'sb_secret_stage')
   assert.equal(init.headers.Authorization,undefined)
   return Response.json({})
 })
 await rpc(c,'check',{})
})
test('Turnstile enforces consent, hostname, action and successful server verification',async()=>{
 const c={origin:'https://example.org',siteKey:'test',captchaSecret:'server'}
 const body={consent:true,captcha:'response'}
 await assert.rejects(verifySignup(c,{}),{status:400})
 await assert.rejects(verifySignup({...c,captchaSecret:''},body),{status:503})
 const verify=override=>verifySignup(c,body,async(url,options)=>{
   assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify')
   assert.equal(options.body.get('response'),'response')
   return Response.json({hostname:'example.org',action:'enrollment',success:true,...override})
 })
 for(const bad of [{hostname:'other.org'},{action:'other'},{success:false}])
   await assert.rejects(verify(bad),{status:400})
 await verify({})
})
test('Strict request schemas reject role, redirect and price overrides',()=>{
 const signup={channel:'email',action:'signup',email:'x@example.org',password:'fixture'}
 validateBilling(signup)
 for(const body of [{...signup,role:'operator'},{...signup,redirect_to:'https://example.org'},
   {channel:'email',action:'open',months:1,amount:1}])assert.throws(()=>validateBilling(body),{status:400})
})

test('Workspace commands accept the register and store-specific product editor',()=>{
 const request='b0e7b262-6815-4ec3-b644-a56dd859e9fb'
 const write={channel:'email',action:'write',request,version:0}
 validateBilling({...write,command:{storeId:'',action:'sale',data:{lines:[]}}})
 validateBilling({...write,command:{storeId:request,section:'products',action:'save',data:{}}})
})
