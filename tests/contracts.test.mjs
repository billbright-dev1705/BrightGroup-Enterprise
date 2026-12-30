import {test} from 'node:test'
import assert from 'node:assert/strict'
import {validate} from '../lib/contracts.mjs'
import {config} from '../lib/database.mjs'
test('Production requires the explicit paired modern keys',()=>{
 const one={BILLINGSYS_SUPABASE_SECRET:'sb_secret_fake'}
 assert.equal(config(one).ready,false)
 assert.equal(config({...one,BILLINGSYS_SUPABASE_PUBLISHABLE:'sb_publishable_fixture'}).ready,true)
 assert.equal(config({SUPABASE_SERVICE_ROLE_KEY:'invalid',SUPABASE_ANON_KEY:'invalid'}).ready,false)
})
test('Strict payment and identity envelopes reject unknown fields',()=>{
 const claim={action:'submit',id:'10000000-0000-4000-8000-000000000001',utr:'123456789012',channel:'email'}
 assert.throws(()=>validate('billing',claim),{status:400})
 const checkout={action:'checkout',channel:'email'}
 assert.deepEqual(validate('billing',checkout),checkout)
 assert.throws(()=>validate('billing',{...checkout,amount:1}),{status:400})
 for(const extra of [{status:'Approved'},{utr:'abc'},{actor:'anonymous'},{amount:1},{matched:39900}])
  assert.throws(()=>validate('billing',{...claim,...extra}),{status:400})
 assert.throws(()=>validate('billing',{action:'read',owner:'other',channel:'email'}),{status:400})
})
