import {test} from 'node:test'
import assert from 'node:assert/strict'
import {categories,validPath,suggestedPriority} from '../lib/desk-catalog.mjs'
test('Catalog preserves legacy categories and only allows matching details',()=>{
 for(const category of categories)assert.ok(validPath(category))
 assert.ok(validPath('NW – Networking','Connectivity','Wi-Fi'))
 assert.ok(!validPath('NW – Networking','Connectivity','Toner'))
 assert.ok(!validPath('PR – Printer','__proto__'))
 assert.ok(!validPath('unknown'))
 assert.equal(suggestedPriority('Urgent','High'),'Urgent')
 assert.equal(suggestedPriority('Low','Low'),'Low')
})
