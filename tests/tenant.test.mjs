import {test} from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/billingsys.mjs'
import {hash} from '../lib/security.mjs'
import {randomUUID} from 'node:crypto'

test('Billing HTTP handler isolates reads, writes and request history under two verified identities',async t=>{
 const ids={alice:randomUUID(),bob:randomUUID()}
 const stores=new Map()
 const keys=Object.keys(ids)
 const owner=k=>'user_BGEMAIL'+ids[k].replaceAll('-','')
 let acting
 const env={BILLINGSYS_SUPABASE_SECRET:'sb_secret_fixture',BILLINGSYS_SUPABASE_PUBLISHABLE:'sb_publishable_fixture',BILLINGSYS_ORIGIN:'https://example.test'}
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]))
 Object.assign(process.env,env)
 t.after(()=>{for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v})
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
   const path=new URL(url).pathname
   if(path==='/auth/v1/user'){
     assert.equal(opt.headers.Authorization,'Bearer '+acting)
     return Response.json({id:ids[acting],email:acting+'@example.test',email_confirmed_at:'2026-01-01'})
   }
   const a=JSON.parse(opt.body)
   if(path.endsWith('_access')){
     const uid=ids[keys.find(k=>hash('access:'+k)===a.key_hash)]
     return Response.json(uid?{uid,kind:'merchant'}:null)
   }
   if(path.endsWith('_plan'))return Response.json({active:true})
   calls.push([acting,a.p_owner])
   if(path.endsWith('_read'))return Response.json(stores.get(a.p_owner)||{version:0})
   if(path.endsWith('_event'))return Response.json(null)
   if(path.endsWith('_commit')){
     stores.set(a.p_owner,{version:1,state:a.p_state})
     return Response.json({ok:true})
   }
   throw Error('Unexpected RPC')
 })
 async function send(k,body,csrf){
   acting=k
   const req={method:'POST',body:{channel:'email',...body},headers:{origin:env.BILLINGSYS_ORIGIN,'content-type':'application/json',
     cookie:k?'__Host-bgmanaged='+k:'','x-billing-csrf':csrf}}
   const res={setHeader(){},status(n){this.code=n;return this},json(data){this.data=data}}
   await handler(req,res)
   return res
 }
 assert.equal((await send('',{action:'read'})).code,401)
 const csrf=(await send('alice',{action:'session'})).data.csrf
 const write={action:'write',request:randomUUID(),version:0,command:{action:'createStore',data:{name:'Alice fixture'}}}
 assert.equal((await send('alice',write,csrf)).code,200)
 assert.equal((await send('alice',{action:'read'})).data.state.stores[0].state.settings.name,'Alice fixture')
 const other=(await send('bob',{action:'session'})).data.csrf
 assert.equal((await send('bob',{action:'read',p_owner:owner('alice')})).code,400)
 assert.equal((await send('bob',{...write,owner:owner('alice')},other)).code,400)
 assert.equal((await send('bob',write,csrf)).code,403)
 const response=await send('bob',{action:'read'})
 assert.equal(response.code,200)
 assert.ok(!JSON.stringify(response.data).includes('Alice fixture'))
 assert.equal((await send('bob',{...write,version:1},other)).code,409)
 assert.equal(stores.size,1)
 for(const [k,key] of calls)assert.equal(key,owner(k))
})
