import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {audit,clientIP,limitLogin,throttle} from '../lib/security.mjs'
import handler from '../api/billingsys.mjs'
import {readFileSync} from 'node:fs'

test('Shared login windows use separate network and account counters and enforce the database decision',async()=>{
  const keys=new Map()
  async function count(method,body){
    assert.equal(method,'check')
    assert.equal(body.p_phone,'-')
    assert.match(body.p_ip,/^[a-f0-9]{64}$/)
    keys.set(body.p_ip,(keys.get(body.p_ip)||0)+1)
    return {limited:keys.get(body.p_ip)>8}
  }
  const attempt=(i,email)=>limitLogin(count,'fixture','billing:login','192.0.2.'+i,email)
  for(let i=1;i<=8;i++)await attempt(i,'example@example.invalid')
  assert.equal(keys.size,9)
  await assert.rejects(attempt(9,'example@example.invalid'),{status:429})
  await attempt(9,'another@example.invalid')
  assert.equal(clientIP({headers:{'x-vercel-forwarded-for':'192.0.2.1','x-real-ip':'127.0.0.1'}}),'192.0.2.1')
})
test('Short bursts are counted per client and action',()=>{
  const id=randomUUID()
  throttle(id,1)
  assert.throws(()=>throttle(id,1),{status:429})
  throttle(randomUUID(),1)
})
test('Security log records request and actor IDs without arbitrary text, email or bank references',t=>{
  const log=t.mock.method(console,'log',()=>{})
  const actor=randomUUID(),id=randomUUID(),record=randomUUID()
  audit('billing',id,'approve',200,actor,record)
  audit('billing',id,'some text',400,'person@example.invalid','123456789012')
  const entries=log.mock.calls.map(c=>JSON.parse(c.arguments[0]))
  assert.deepEqual(entries,[{service:'billing',id,action:'approve',status:200,actor,record},
    {service:'billing',id,action:'unknown',status:400}])
})
test('Production CSP and privacy headers cover public pages and the managed shell',async()=>{
  const rules=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url))).headers
  const global=Object.fromEntries(rules[0].headers.map(({key,value})=>[key,value]))
  assert.match(global['Strict-Transport-Security'],/max-age=31536000/)
  assert.equal(global['X-Content-Type-Options'],'nosniff')
  assert.equal(global['X-Frame-Options'],'DENY')
  assert.equal(global['Referrer-Policy'],'no-referrer')
  const headers={}
  await handler({method:'GET'},{setHeader:(k,v)=>headers[k]=v,end(){}})
  assert.match(headers['Cache-Control'],/no-store/)
  for(const csp of [rules[1].headers[0].value,headers['Content-Security-Policy']]){
    for(const rule of ["script-src 'self';","frame-ancestors 'none'","object-src 'none'","base-uri 'none'","form-action 'self'","connect-src 'self'"])assert.ok(csp.includes(rule))
  }
})
