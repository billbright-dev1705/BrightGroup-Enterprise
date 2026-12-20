import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {managed} from '../api/billingsys.mjs'
import {sampleStore,quote} from '../lib/retail.mjs'
import {industries} from '../lib/industries.mjs'

test('Every industry keeps the selected reference in the order snapshot',()=>{
 for(const [name,label] of industries){
   const shop=sampleStore(name)
   const data=quote(shop,{lines:[{id:'item0',qty:1}],reference:'AB-002'})
   assert.equal(data.referenceLabel,label)
   assert.equal(data.reference,'AB-002')
   assert.equal(shop.products.length,6)
 }
})
test('Managed sessions are restricted to their role and never trust client IDs',async()=>{
 const uid=randomUUID(),email='demo@example.invalid'
 let cookie,kind='test',created=false,session=''
 const request=body=>({body,headers:{cookie}})
 const res={setHeader(name,v){assert.match(v,/Secure; HttpOnly; SameSite=Strict/);cookie=v.split(';')[0]}}
 const auth=async(c,path)=>{
  if(path==='user')return {id:uid,email,email_confirmed_at:'now'}
  if(path==='admin/users'){created=true;return {id:randomUUID(),email:'new@example.invalid'}}
  return {access_token:'a.'+Buffer.from(JSON.stringify({sub:uid,session_id:'one',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.b'}
 }
 const db=async(method,p)=>{
  if(method==='check')return {}
  if(method==='read'){assert.equal(p.p_owner,'user_BGEMAIL'+uid.replaceAll('-',''));return {state:{},version:0,history:[]}}
  if(p.op==='allowed')return {allowed:false}
  if(p.op==='login')session=p.key_hash
  if(p.key_hash!==session)return null
  if(p.op==='logout')session=''
  return {uid,kind}
 }
 const invoke=body=>managed({db:'fake'},request(body),res,db,auth)
 await assert.rejects(invoke({action:'overview'}),{status:401})
 assert.equal((await invoke({action:'login',email,password:'fixture'})).kind,'test')
 await assert.rejects(invoke({action:'overview',kind:'operator'}),{status:403})
 const user={action:'register',email:'new@example.invalid',password:randomUUID()}
 await assert.rejects(invoke(user),{status:403})
 assert.equal(created,false)
 assert.equal((await invoke({action:'read',uid:'other'})).state.products.length,6)
 kind='operator'
 await assert.rejects(invoke({action:'read'}),{status:403})
 assert.deepEqual(await invoke(user),{created:true})
 await invoke({action:'logout'})
 await assert.rejects(invoke({action:'session'}),{status:401})
})
