import test from 'node:test'
import assert from 'node:assert/strict'
import handler,{managed} from '../api/billingsys.mjs'
import {consoleRequest,ownerAddress,correctEntry,consoleOrigin} from '../lib/console-route.mjs'
import {protect} from '../lib/plans.mjs'
import {readFileSync} from 'node:fs'

test('retired and unknown entry paths return a bare 404 without disclosing a replacement',async()=>{
 const config=JSON.parse(readFileSync('vercel.json','utf8'))
 for(const url of ['/billingsys/owner','/billingsys/other']){
  const headers={}
  const res={setHeader(k,v){headers[k]=v},end(v){this.body=v}}
  await handler({url,method:'GET',headers:{host:new URL(consoleOrigin).host}},res)
  assert.equal(res.statusCode,404)
  assert.equal(res.body,'Not found')
  assert.equal(headers.Location,undefined)
  assert.equal(headers['Cache-Control'],'private, no-store')
  assert.ok(!config.rewrites.concat(config.redirects).some(r=>r.source===url))
 }
 assert.ok(!config.rewrites.some(r=>r.source==='/admin/platform'))
 assert.ok(!readFileSync('web/managed.tsx','utf8').includes('/billingsys/owner'))
})
test('operator requests cannot fall back to the merchant API or an alternate host',()=>{
 for(const action of ['link','owner','factor','overview','register','approve','reject']){
   for(const headers of [{},{host:'shop.invalid',origin:'https://shop.invalid','x-platform-entry':'/billingsys/other'}])
     assert.throws(()=>consoleRequest({headers,body:{action}}),{status:403})
 }
 assert.equal(consoleRequest({headers:{},body:{action:'login'}}),false)
 assert.equal(ownerAddress('outside@example.org'),false)
 assert.equal(correctEntry('/billingsys/owner','shop.invalid'),false)
})
test('private sessions use independent CSRF tokens',()=>{
 const headers={cookie:'__Host-bgconsole=one; __Host-bgmanaged=two'}
 const req={body:{action:'session'},headers}
 const merchant=protect(req,'fixture'),owner=protect(req,'fixture',true)
 assert.notEqual(owner,merchant)
 req.body.action='register'
 headers['x-billing-csrf']=merchant
 assert.throws(()=>protect(req,'fixture',true),{status:403})
 headers['x-billing-csrf']=owner
 assert.equal(protect(req,'fixture',true),owner)
})
test('an unapproved email never reaches Supabase mail',async()=>{
 let sent=false
 await assert.rejects(managed({db:'fixture'},{body:{action:'link',email:'outside@example.org'},headers:{}},{},
  async()=>({allowed:true}),async()=>{sent=true},{},true),{status:403})
 assert.equal(sent,false)
})
