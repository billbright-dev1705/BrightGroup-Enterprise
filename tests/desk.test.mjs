import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {managed} from '../api/billingsys.mjs'
const admin='owner@example.invalid',other='other@example.invalid'
const reject={status:403,message:'You are not authorized.'}
function setup(){
 const uid=randomUUID(),factorId=randomUUID(),sid=randomUUID()
 const cookies=new Map()
 let proof
 const headers={}
 const res={setHeader(k,value){
   headers[k]=value
   for(const v of [value].flat()){
     const [key,val]=v.split(';')[0].split('=')
     cookies.set(key,val)
   }
 },getHeader(k){return headers[k]}}
 const f={address:admin,confirmed:true,role:'operator',calls:[],allowed:admin}
 const db=async(method,p)=>{
   f.calls.push([method,p])
   if(method==='check')return {}
   if(method==='activity')return {catalog:[],teams:[]}
   if(method==='desk')return f.result
   if(p.op==='allowed')return {allowed:p.address===f.allowed}
   if(p.op==='session'||p.op==='owner')return {uid,kind:f.role}
   throw Error('Unexpected call')
 }
 const auth=async(c,path,payload)=>{
   if(path.startsWith('token?'))return {access_token:f.token(f.method||'otp')}
   if(path==='factors')return {id:factorId,totp:{secret:'example'}}
   if(path==='factors/'+factorId+'/challenge')return {id:'challenge'}
   if(path==='factors/'+factorId+'/verify'){
     assert.equal(payload.challenge_id,'challenge')
     f.verified=true
     return {access_token:f.token('otp')}
   }
   if(path==='user')return {id:uid,email:f.address,factors:f.verified?[{id:factorId,factor_type:'totp',status:'verified'}]:[],email_confirmed_at:f.confirmed?'today':null}
   if(path.startsWith('otp?')){
     assert.equal(new URLSearchParams(path.slice(4)).get('redirect_to'),'https://brightgroup-tau.vercel.app/billingsys/fixture')
     assert.equal(payload.create_user,false)
     f.sent=true;return {}}
   throw Error('Unexpected auth request')
 }
 f.token=method=>'a.'+Buffer.from(JSON.stringify({sub:uid,session_id:sid,iat:Math.floor(Date.now()/1000),aal:f.verified&&!f.low?'aal2':'aal1',email:f.address,amr:[{method}],exp:Date.now()/1000+60})).toString('base64url')+'.x'
 cookies.set('__Host-bgconsole','fixture')
 f.run=async body=>{
   const cookie=[...cookies].map(([k,v])=>k+'='+v).join('; ')
   const result=await managed({db:'fixture',origin:'https://example.invalid'},{body,headers:{cookie,'x-billing-csrf':proof,'x-platform-entry':'/billingsys/fixture'}},res,db,auth,{},true,addr=>addr===admin)
   if(result.proof)proof=result.proof
   return result
 }
 return f
}
test('Only the database-pinned owner gets a link, including after email normalization',async()=>{
 const f=setup()
 for(const email of [other,admin+'.net','x','',null])await assert.rejects(f.run({action:'link',email}),reject)
 assert.ok(!f.sent)
 await f.run({action:'link',email:'  '+admin.toUpperCase()+' '})
 assert.ok(f.sent)
})
test('Owner session begins only after a browser-bound link and a verified authenticator',async()=>{
 const f=setup()
 const link=()=>f.run({action:'link',email:admin})
 const owner=()=>f.run({action:'owner',code:randomUUID()})
 await assert.rejects(owner(),{status:400})
 await link()
 f.address=other
 await assert.rejects(owner(),reject)
 f.address=admin
 f.method='password'
 await assert.rejects(owner(),{status:401})
 f.method='otp'
 const start=await owner()
 assert.equal(start.setup,'example')
 assert.ok(start.mfa&&start.proof)
 assert.ok(!f.calls.some(([,p])=>p.op==='owner'))
 await assert.rejects(f.run({action:'factor',code:'xx'}),{status:400})
 assert.deepEqual(await f.run({action:'factor',code:'123456'}),{kind:'operator'})
 assert.equal((await f.run({action:'session'})).kind,'operator')
 await assert.rejects(f.run({action:'factor',code:'123456'}),{status:401})
 await link()
 assert.equal((await owner()).setup,undefined)
 f.low=true
 await assert.rejects(f.run({action:'factor',code:'123456'}),{status:401})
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
test('The old manual report action can no longer mark a merchant paid',async()=>{
 const f=setup()
 await f.run({action:'link',email:admin})
 await f.run({action:'owner',code:randomUUID()})
 await f.run({action:'factor',code:'123456'})
 await assert.rejects(f.run({action:'subscription',status:'Paid'}),{status:403})
})
