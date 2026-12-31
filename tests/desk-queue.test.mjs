import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const {outputFiles}=await build({entryPoints:['web/desk/queue.ts'],bundle:true,write:false,platform:'node',format:'esm'})
const {quickViews,orderTickets,insertOutline}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const now=Date.UTC(2026,11,31,9)
const item=(id,status,priority,delta,done=true)=>({id,created:new Date(now-id*5000).toISOString(),modified:new Date(now+id*5000).toISOString(),details:{status,priority,due:new Date(now+delta).toISOString(),tasks:[{done}]}})
const rows=[item(1,'Closed','Urgent',0,false),item(2,'Open','High',14400000),item(3,'Pending','Low',-1,false),item(4,'Open','Urgent',14400001),item(5,'Resolved','High',0),item(6,'Open','Medium',0)]
test('Quick views omit finished tickets, distinguish overdue and include exact deadlines',()=>{
 const views=quickViews(now)
 const ids=name=>rows.filter(views[name]).map(t=>t.id)
 assert.deepEqual(ids('Unresolved'),[2,3,4,6])
 assert.deepEqual(ids('P1 & P2'),[2,4])
 assert.deepEqual(ids('Due within 4h'),[2,6])
 assert.deepEqual(ids('Open tasks'),[3])
})
test('Sorting never mutates the queue or prioritizes finished work over live issues',()=>{
 const ids=name=>orderTickets(rows,name).map(t=>t.id)
 assert.deepEqual(ids('Priority first').slice(0,4),[4,2,6,3])
 assert.deepEqual(ids('Due soonest').slice(0,4),[3,6,2,4])
 assert.equal(ids('Recently updated')[0],6)
 assert.equal(ids('Oldest first')[0],6)
 assert.equal(rows[0].id,1)
})
test('Internal templates append without overwriting notes or exceeding the form limit',()=>{
 assert.match(insertOutline('Keep this','Handover'),/^Keep this\n\nWork completed:/)
 assert.equal(insertOutline('x'.repeat(995),'Diagnosis'),'x'.repeat(995))
 assert.equal(insertOutline('ok','constructor'),'ok')
})
