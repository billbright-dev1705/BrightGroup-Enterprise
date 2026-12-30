import {test} from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/enquiry.mjs'
test('Enterprise contact limits, consent, strict input and delivery confirmation',async t=>{
 const fields={company:'Example',job:'Manager',product:'Bright Desk',region:'India',name:'Sample Company',email:'demo@example.test',phone:'+91 00000 00000',people:9000,consent:true,website:''}
 const old={ENTERPRISE_FORMSPREE_ID:process.env.ENTERPRISE_FORMSPREE_ID,VERCEL_ENV:process.env.VERCEL_ENV}
 process.env.VERCEL_ENV='production'
 delete process.env.ENTERPRISE_FORMSPREE_ID
 t.after(()=>{for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v})
 let calls=0
 t.mock.method(globalThis,'fetch',async (url,opt)=>{
   calls++
   assert.equal(url,'https://formspree.io/f/fixtureonly')
   assert.equal(JSON.parse(opt.body).people,9000)
   return Response.json({ok:calls===1})
 })
 async function send(extra={},origin='https://brightgroup-tau.vercel.app'){
   const res={setHeader(){},status(n){this.code=n;return this},json(body){this.body=body}}
   await handler({headers:{origin,'content-type':'application/json'},method:'POST',body:{...fields,...extra}},res)
   return res.code
 }
 assert.equal(await send(),503)
 process.env.ENTERPRISE_FORMSPREE_ID='fixtureonly'
 for(const bad of [{product:"Other"},{company:""},{region:"a\nb"},{job:"<b>"},{people:9001},{people:0},{people:1.5},{phone:'bad'},{email:'invalid'},{name:'<b>'},{consent:false},{website:'bot'},{to:'other@example.test'}])
   assert.equal(await send(bad),400)
 assert.equal(await send({},'https://other.example.test'),403)
 assert.equal(calls,0)
 assert.equal(await send(),200)
 assert.equal(await send(),502)
 assert.equal(await send(),429)
 assert.equal(calls,2)
})