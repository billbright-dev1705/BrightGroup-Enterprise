import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {managed} from '../api/billingsys.mjs'
const admin='owner@example.invalid',other='other@example.invalid'
const reject={status:403,message:'You are not authorized.'}
function setup(){
 const uid=randomUUID()
 const f={address:admin,confirmed:true,role:'operator',calls:[],allowed:admin}
 const db=async(method,p)=>{
   f.calls.push([method,p])
   if(method==='check')return {}
   if(method==='desk')return f.result
   if(p.op==='allowed')return {allowed:p.address===f.allowed}
   if(p.op==='session'||p.op==='owner')return {uid,kind:f.role}
   throw Error('Unexpected call')
 }
 const auth=async(c,path)=>{
   if(path==='user')return {id:uid,email:f.address,email_confirmed_at:f.confirmed?'today':null}
   if(path.startsWith('otp?')){f.sent=true;return {}}
   throw Error('Unexpected auth request')
 }
 f.token=method=>'a.'+Buffer.from(JSON.stringify({sub:uid,session_id:randomUUID(),email:f.address,amr:[{method}],exp:Date.now()/1000+60})).toString('base64url')+'.x'
 f.run=body=>managed({db:'fixture',origin:'https://example.invalid'},{body,headers:{cookie:'__Host-bgmanaged=fixture'}},{setHeader(){f.cookie=true}},db,auth)
 return f
}
test('Only the database-pinned owner gets a link, including after email normalization',async()=>{
 const f=setup()
 for(const email of [other,admin+'.net','x','',null])await assert.rejects(f.run({action:'link',email}),reject)
 assert.ok(!f.sent)
 await f.run({action:'link',email:'  '+admin.toUpperCase()+' '})
 assert.ok(f.sent)
})
test('Owner sign-in requires verified email, membership and a one-time link',async()=>{
 const f=setup()
 f.address=other
 const owner=method=>f.run({action:'owner',accessToken:f.token(method),email:admin})
 await assert.rejects(owner('otp'),reject)
 f.address=admin
 await assert.rejects(owner('password'),{status:401})
 assert.ok(!f.cookie)
 await owner('otp')
 assert.ok(f.cookie)
})
test('Every operator request rechecks the current verified email before dashboard or account access',async()=>{
 const f=setup()
 for(const action of ['session','overview','register','subscription']){
  f.address=other
  await assert.rejects(f.run({action,email:admin}),reject)
  f.address=admin; f.confirmed=false
  await assert.rejects(f.run({action}),reject)
  f.confirmed=true
 }
 f.allowed=null
 await assert.rejects(f.run({action:'overview'}),reject)
 assert.ok(!f.calls.some(([m])=>m==='desk'))
})
test('Only operators may save monthly records, in integer paise, with revision checks',async()=>{
 const f=setup()
 const body={action:'subscription',actor:randomUUID(),month:'2026-12',amount:10099,status:'Paid',revision:0}
 f.role='merchant'
 await assert.rejects(f.run(body),{status:403})
 f.role='operator'
 for(const diff of [{amount:0},{amount:0.25},{amount:-1},{revision:-1},{status:'Unrecorded'},{status:'Other'},{actor:''},{month:'2026-13'}])
  await assert.rejects(f.run({...body,...diff}),{status:400})
 f.result={stale:true}
 await assert.rejects(f.run(body),{status:409})
 f.result={month:body.month,companies:[],records:[]}
 assert.deepEqual(await f.run(body),f.result)
 assert.equal(f.calls.at(-1)[1].p_amount,10099)
 assert.equal(f.calls.at(-1)[1].p_period,'2026-12-01')
})
