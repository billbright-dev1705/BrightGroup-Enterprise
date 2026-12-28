import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const source=readFileSync('client.js','utf8')
test('staff session expiry returns to the correct product without a sign-in loop',async()=>{
 for(const [pathname,expected] of [['/desk','/desk/login'],['/desk/','/desk/login'],['/desk/login',null],
   ['/desk/login.html',null],['/employees.html',null],['/counter.html','/employees.html']]){
   let redirect=null
   const context=vm.createContext({window:{addEventListener(){}},location:{pathname,replace:path=>{redirect=path}},
     fetch:async()=>({ok:false,status:401})})
   vm.runInContext(source,context)
   await assert.rejects(vm.runInContext('request("session")',context),{status:401})
   assert.equal(redirect,expected)
 }
})
test('Desk login and demo route to same-origin pages, leaving Billing on its original handler',()=>{
 const {rewrites}=JSON.parse(readFileSync('vercel.json','utf8'))
 for(const [path,target] of [['/desk/login','/desk/login.html'],['/desk/preview','/desk/preview.html'],
  ['/billingsys/email','/api/billingsys'],['/pos','/api/billingsys'],['/admin/managed','/api/billingsys']]){
   assert.equal(rewrites.find(r=>r.source===path)?.destination,target)
 }
})
