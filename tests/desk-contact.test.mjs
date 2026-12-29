import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deskContact} from '../lib/desk-contact.mjs'
test('One customer identifier is sufficient, including a Tamil name',()=>{
 assert.equal(deskContact({customer:'  குமார்  '}).customer,'குமார்')
 assert.equal(deskContact({email:'Name@Example.test'}).email,'name@example.test')
 assert.equal(deskContact({phone:'+91 00000 00000'}).phone,'+910000000000')
 for(const invalid of [{},{email:'no'},{phone:'123'},{customer:'   '},{customer:'A',email:'invalid'},{role:'admin'}])assert.throws(()=>deskContact(invalid),{status:400})
})
test('Technician details require a name, phone and email',()=>{
 const record={name:'Sample',phone:'0000000000',email:'staff@example.test'}
 assert.deepEqual(deskContact(record,true),record)
 for(const k of Object.keys(record))assert.throws(()=>deskContact({...record,[k]:''},true),{status:400})
})