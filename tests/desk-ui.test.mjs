import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {renderToStaticMarkup} from 'react-dom/server'
import {resolve} from 'node:path'

test('Signed-in staff and demo use one dashboard, with creation limited to administrators',async()=>{
 const outfile=resolve('node_modules','.desk-test-'+process.pid+'.mjs')
 try{
  await build({entryPoints:['web/desk/workspace.tsx'],outfile,platform:'node',bundle:true,jsx:'automatic',format:'esm',packages:'external'})
  const {workspace}=await import(pathToFileURL(outfile).href)
  const render=async (demo,admin)=>{
   const calls=[]
   const html=renderToStaticMarkup(await workspace(async action=>{
     calls.push(action)
     if(action==='session')return {desk:true,organization:'Fictional team',workspaceId:'a'}
     if(action==='open-desk')return {state:'enterprise'}
     if(action==='desk')return {admin,personal:!admin,assets:[{id:'1',tag:'IT-101'}],roster:['Demo'],tickets:[
       {id:'1',number:'INC-172',status:'Assigned',asset_id:'1',technician:'Demo',subject:'Router <offline>',priority:'P2 – High',category:'NW – Networking',created_at:'2026-10-01T12:00:00Z',notes:[]}
     ]}
     throw Error('Unexpected call')
   },demo,'https://local.test'))
   assert.deepEqual(calls,['session','open-desk','desk'])
   for(const text of ['Dashboard','Board','Assets','INC-172','Router &lt;offline&gt;','IT-101','P2 · High','Reports','Settings'])assert.ok(html.includes(text),text)
   assert.equal(html.includes('New ticket'),admin)
   assert.equal(html.includes('Export CSV'),admin)
   assert.equal(html.includes('Fictional data only'),demo)
   return html.match(/<nav[^>]*>(.*?)<\/nav>/s)[1].replace(/Exit demo|Log out/g,'Exit')
  }
  assert.equal(await render(true,true),await render(false,true))
  await render(false,false)
 }finally{await rm(outfile,{force:true})}
})
