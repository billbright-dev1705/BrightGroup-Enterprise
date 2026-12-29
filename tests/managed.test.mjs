import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {hash} from '../lib/security.mjs'
import {managed,config} from '../api/billingsys.mjs'
import {apply,sampleStore,quote} from '../lib/retail.mjs'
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
  if(path==='user')return {id:uid,email,email_confirmed_at:'now',factors:kind==='operator'?[{factor_type:'totp',status:'verified'}]:[]}
  if(path==='admin/users'){created=true;return {id:randomUUID(),email:'new@example.invalid'}}
  return {access_token:'a.'+Buffer.from(JSON.stringify({sub:uid,session_id:'one',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.b'}
 }
 const db=async(method,p)=>{
  if(method==='activity')return {catalog:[],teams:[]}
  if(method==='check')return {}
  if(method==='read'){assert.equal(p.p_owner,'user_BGEMAIL'+uid.replaceAll('-',''));return {state:{},version:0,history:[]}}
  if(p.op==='allowed')return {allowed:p.address===email&&kind==='operator'}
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
 await assert.rejects(invoke(user),{status:401})
 const privateInvoke=body=>managed({db:'fake'},request(body),res,db,auth,{},true,addr=>addr===email)
 const verified='a.'+Buffer.from(JSON.stringify({sub:uid,email,amr:[{method:'otp'}],aal:'aal2',iat:Math.floor(Date.now()/1000),session_id:'two',exp:Math.floor(Date.now()/1000)+600})).toString('base64url')+'.b'
 cookie='__Host-bgmanaged='+verified
 session=hash('access:'+verified)
 await assert.rejects(invoke({action:'read'}),{status:401})
 await assert.rejects(privateInvoke(user),{status:401})
 cookie='__Host-bgconsole='+verified
 await assert.rejects(privateInvoke({action:'read'}),{status:403})
 assert.deepEqual(await privateInvoke(user),{created:true})
 await privateInvoke({action:'logout'})
 await assert.rejects(privateInvoke({action:'session'}),{status:401})
})

test('An unrelated integration never supplies a paired key to the BillingSys database',()=>{
 const env={SUPABASE_PROJECT_REF:'unrelated',SUPABASE_SECRET_KEY:'unrelated',SUPABASE_ANON_KEY:'legacy'}
 assert.equal(config(env).matchesDb,false)
 const local=config({...env,BILLINGSYS_SUPABASE_SECRET:'sb_secret_fixture'})
 assert.equal(local.matchesDb,true)
 assert.equal(local.db,'sb_secret_fixture')
 assert.notEqual(local.authKey,local.db)
 assert.equal(config({SUPABASE_SECRET_KEY:'unpaired'}).ready,false)
})

test('Untracked items sell and return without stock movements, ignoring cart overrides',()=>{
 const s=sampleStore('Digital seller')
 const row=s.products[0]
 row.stock=0
 const data={lines:[{id:row.id,qty:3,unlimited:true}],confirmed:true,total:3*row.price,method:'Cash'}
 assert.throws(()=>quote(s,data))
 row.unlimited=true
 const {state,receipt}=apply(s,{action:'sale',data},'sale','now')
 assert.equal(state.products[0].stock,0)
 state.products[0].unlimited=false
 const ret=apply(state,{action:'return',data:{id:'sale',confirmed:true,reason:'test'}},'r','now',receipt)
 assert.equal(ret.state.products[0].stock,0)
})
