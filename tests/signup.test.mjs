import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
import {managed} from '../api/billingsys.mjs'
const origin='https://example.invalid',email='shop@example.invalid',password='Demo-password-123'
const settings={external:{email:true,google:true},mailer_autoconfirm:false}
function fixture(){
 const uid=randomUUID(),session={sub:uid,email,session_id:randomUUID(),exp:Math.floor(Date.now()/1000)+1200}
 const events=[]
 const f={uid,events,user:{id:uid,email,email_confirmed_at:'today'},settings:structuredClone(settings),cookie:'',kind:'merchant'}
 const res={setHeader(k,v){f.cookie=v},getHeader(){return f.cookie}}
 const auth=async(c,path,payload)=>{
   events.push({path,payload})
   if(path==='settings')return f.settings
   if(path==='user')return f.user
   if(path.startsWith('signup?'))return {user:f.user}
   if(path.startsWith('token?'))return {access_token:'x.'+Buffer.from(JSON.stringify(session)).toString('base64url')+'.x'}
   throw Error('Unexpected endpoint')
 }
 const call=async(method,data)=>{
   events.push({method,data})
   if(method==='check')return {limited:false}
   if(method==='access'&&data.op==='allowed')return {allowed:!!f.reserved}
   if(method==='access'&&data.op==='login')return null
   if(method==='join')return f.kind?{kind:f.kind,uid}:null
   if(method==='access'&&data.op==='session'&&f.signed)return {kind:'merchant',uid}
   if(method==='support'&&data.payload.op==='teams')return {teams:[{company:'Demo',pending:true}]}
   throw Error('Unexpected database request')
 }
 f.run=body=>managed({db:'fixture',project:origin,origin},{body:{consent:true,...body},headers:{cookie:f.cookie}},res,call,auth,{},async()=>{})
 return f
}
test('Public signup requests confirmation and never issues a shop session or accepts a role',async()=>{
 const f=fixture()
 assert.deepEqual(await f.run({action:'signup',email,password,kind:'operator'}),{sent:true})
 assert.match(f.cookie,/^__Host-bgverify=.*Secure; HttpOnly; SameSite=Lax/)
 const req=f.events.find(e=>e.path?.startsWith('signup?'))
 assert.equal(new URLSearchParams(req.path.split('?')[1]).get('redirect_to'),origin+'/billingsys/email')
 assert.deepEqual(Object.keys(req.payload).sort(),['code_challenge','code_challenge_method','email','password'])
 assert.equal(f.events.some(e=>e.method==='join'),false)
})
test('Registration respects disabled signup, required verification and reserved operator addresses',async()=>{
 const f=fixture()
 const body={action:'signup',email,password}
 await assert.rejects(f.run({...body,password:'short'}),{status:400})
 await assert.rejects(f.run({...body,password:'வ'.repeat(25)}),{status:400})
 f.settings.disable_signup=true
 await assert.rejects(f.run(body),{status:503})
 f.settings.disable_signup=false;f.settings.mailer_autoconfirm=true
 await assert.rejects(f.run(body),{status:503})
 f.reserved=true
 assert.deepEqual(await f.run(body),{sent:true})
 assert.equal(f.events.some(e=>e.path?.startsWith('signup')),false)
})
test('Google authorization uses the production callback and browser-bound PKCE before merchant enrollment',async()=>{
 const f=fixture()
 await assert.rejects(f.run({action:'exchange',code:randomUUID()}),{status:400})
 const url=new URL((await f.run({action:'google'})).url)
 assert.equal(url.searchParams.get('provider'),'google')
 assert.equal(url.searchParams.get('redirect_to'),origin+'/billingsys/email')
 const result=await f.run({action:'exchange',code:randomUUID(),kind:'operator',email:'someone@example.invalid'})
 assert.equal(result.kind,'merchant')
 const exchange=f.events.find(e=>e.path==='token?grant_type=pkce')
 assert.equal(createHash('sha256').update(exchange.payload.code_verifier).digest('base64url'),url.searchParams.get('code_challenge'))
 const record=f.events.find(e=>e.method==='join').data
 assert.equal(record.account_id,f.uid)
 assert.equal(record.address,email)
 assert.match(f.cookie[0],/__Host-bgmanaged=.*Secure; HttpOnly; SameSite=Strict/)
 assert.match(f.cookie[1],/Max-Age=0/)
})
test('Unverified identities and inactive or operator-only accounts cannot obtain merchant access',async()=>{
 const f=fixture()
 const login={action:'login',email,password}
 f.user.email_confirmed_at=null
 await assert.rejects(f.run(login),{status:401})
 assert.equal(f.events.some(e=>e.method==='join'),false)
 f.user.email_confirmed_at='now';f.kind=null
 await assert.rejects(f.run(login),{status:403})
 f.kind='operator'
 await assert.rejects(f.run(login),{status:401})
 assert.equal(f.cookie,'')
})

test('Verified identities without membership require consent before enrollment',async()=>{
 const f=fixture()
 const result=await f.run({action:'login',email,password,consent:false})
 assert.deepEqual(result,{needsConsent:true})
 assert.equal(f.events.some(e=>e.method==='join'),false)
 assert.equal(f.cookie,'')
})
test('Tampered verification cookies cannot complete enrollment',async()=>{
 const f=fixture()
 await f.run({action:'google'})
 f.cookie=f.cookie.replace(/\.[a-f0-9]{64};/,'.invalid;')
 await assert.rejects(f.run({action:'exchange',code:randomUUID()}),{status:403})
 assert.equal(f.events.some(e=>e.method==='join'),false)
})

test('Desk verification and Google return to Desk and cannot finish a Billing exchange',async()=>{
 for(const action of ['signup','google']){
   const f=fixture()
   const result=await f.run({action,email,password,product:'desk'})
   const redirect=action==='signup'?new URL(f.events.find(e=>e.path?.startsWith('signup?')).path,origin):new URL(result.url)
   assert.equal(redirect.searchParams.get('redirect_to'),origin+'/desk/login')
   await assert.rejects(f.run({action:'exchange',code:randomUUID(),product:'billing'}),{status:400})
   assert.equal((await f.run({action:'exchange',code:randomUUID(),product:'desk'})).kind,'merchant')
   assert.equal(f.events.some(e=>e.method==='plan'),false)
 }
})
test('Desk password login discovers invitations without starting a personal trial',async()=>{
 const f=fixture()
 await f.run({action:'login',product:'desk',email,password})
 assert.match(f.cookie,/__Host-bgmanaged=.*Secure; HttpOnly; SameSite=Strict/)
 f.signed=true
 const result=await f.run({action:'desk',product:'desk',data:{op:'teams'}})
 assert.equal(result.teams[0].pending,true)
 assert.equal(f.events.some(e=>e.method==='plan'),false)
 assert.equal(f.events.find(e=>e.method==='support').data.sku,'desk')
})

test('Desk provider discovery and Google authorization fail closed independently of the login page',async()=>{
 const f=fixture()
 f.settings.external.google=false
 const settings=await f.run({action:'providers',product:'desk'})
 assert.equal(settings.google,false)
 assert.equal(settings.googleOrigin,null)
 await assert.rejects(f.run({action:'google',product:'desk'}),{status:503})
 assert.equal(f.cookie,'')
 f.settings.external.google=true
 assert.equal((await f.run({action:'providers',product:'desk'})).googleOrigin,origin)
 const url=new URL((await f.run({action:'google',product:'desk'})).url)
 assert.equal(url.origin,origin)
 assert.equal(url.pathname,'/auth/v1/authorize')
 assert.equal(url.searchParams.get('code_challenge_method'),'s256')
 assert.equal(url.searchParams.get('redirect_to'),origin+'/desk/login')
 assert.match(f.cookie,/^__Host-bgverify-desk=.*Secure; HttpOnly; SameSite=Lax; Max-Age=600$/)
 f.user.email_confirmed_at=null
 await assert.rejects(f.run({action:'exchange',code:randomUUID(),product:'desk'}),{status:401})
 assert.equal(f.events.some(e=>e.method==='join'),false)
})
test('Concurrent Billing and Desk attempts keep distinct browser verifiers',async()=>{
 const f=fixture()
 await f.run({action:'google',product:'billing'})
 const billing=f.cookie.split(';')[0]
 const desk=new URL((await f.run({action:'google',product:'desk'})).url)
 const signed=f.cookie.split(';')[0]
 assert.notEqual(billing.split('=')[0],signed.split('=')[0])
 f.cookie=billing+'; '+signed
 await f.run({action:'exchange',product:'desk',code:randomUUID()})
 const payload=f.events.find(e=>e.path==='token?grant_type=pkce').payload
 assert.equal(createHash('sha256').update(payload.code_verifier).digest('base64url'),desk.searchParams.get('code_challenge'))
})
