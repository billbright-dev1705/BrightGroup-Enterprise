import {widget} from '../lib/bot.mjs'
import { mkdir, cp, rm, readFile, writeFile } from 'node:fs/promises'
import { marketing } from './seo.mjs'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'

// Check the checkout dependency with a non-payable sample before publishing.
const {planRequest}=await import('../lib/plans.mjs')
const check=await planRequest(async()=>({
 account:{vpa:'demo@invalid',payee:'Test'},
 orders:[{status:'Open',id:'00000000-0000-4000-8000-000000000001',months:6,amount:179400}]
}), 'fixture','plan',{})
if(!check.qr?.startsWith('data:image/gif;base64,'))throw Error('Checkout QR generation failed')

// Only generated output goes in public. Keep staff apps and their API contracts intact.
await rm('public', {force:true, recursive:true})
await mkdir('public/apps/billing', {recursive:true})
for (const file of ['employees.html','accounts.css','client.js','employee.js','counter.html',
  'workspace.css','counter.js','counter.css','error.html','robots.txt','assets','apps/amc']) {
  await cp(file, 'public/'+file, {recursive:true})
}
const bundle = {bundle:true, jsx:'automatic', define:{'process.env.NODE_ENV':'"production"'}}
await build({...bundle, entryPoints:['web/pages.tsx'], platform:'node', packages:'external',
  format:'esm', outfile:'node_modules/.bgoc-render.mjs'})
const {Page, pages, guides} = await import('../node_modules/.bgoc-render.mjs')
await build({...bundle, entryPoints:['web/start.tsx'], minify:true, outfile:'public/site.js', target:'es2020'})
await cp('web/site.css','public/site.css')
const metadata=await marketing(pages,guides)
for (const [key, [path,title,description]] of Object.entries(pages)) {
  const html = renderToString(createElement(Page,{page:key}))
  if((key==='home'||key==='desk')&&(!html.includes('Elloling')||!html.includes('href="/desk/login"')||html.includes('git-feature-')))
    throw Error('Public Desk link missing on '+key)
  if(key==='desk'&&(!html.includes('href="/desk/preview"')||html.includes('/desk/create')))throw Error('Invalid Desk destination')
  await writeFile('public/'+path, `<!doctype html>
<html lang="en-IN"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Elloling</title><meta name="description" content="${description}">
${metadata(key,html)}
${key==='desk'&&/^\w{6,32}$/.test(process.env.ENTERPRISE_FORMSPREE_ID?.trim()||'')?'<meta name="enterprise-relay" content="enabled">':''}
<link rel="icon" href="/assets/elloling-el.svg"><link rel="stylesheet" href="/site.css">
<script src="/site.js" defer></script></head>
<body><div id="root" data-page="${key}">${html}</div></body></html>`)
}
await build({...bundle, entryPoints:['web/merchant.tsx'], minify:true, outfile:'public/merchant.js', target:'es2020'})
await cp('web/merchant.css','public/merchant.css')

await mkdir('public/desk',{recursive:true})
await cp('web/desk.css','public/desk/desk.css')
await cp('apps/amc/index.html','public/desk/index.html')
await build({...bundle,entryPoints:['web/desk/login.tsx','web/desk/preview.tsx'],outdir:'public/desk',
  format:'esm',minify:true,splitting:true,chunkNames:'chunks/[name]-[hash]',target:'es2020'})
for(const page of ['login','preview']){
 const demo=page==='preview'
 const isolation=demo?'<meta http-equiv="Content-Security-Policy" content="connect-src \'none\'; form-action \'none\'">':''
 const html=`<!doctype html>
<html lang="en-IN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">${isolation}
<title>Bright Desk · ${demo?'Ticket demo':'Staff login'} | Elloling</title>
<link rel="icon" href="/assets/elloling-el.svg" type="image/svg+xml">
<link rel="stylesheet" href="/merchant.css">${demo?'<link rel="stylesheet" href="/desk/desk.css">':''}
</head><body><div id="desk">Opening Bright Desk…</div>
${demo?'':'<script src="/client.js"></script>'}<script type="module" src="/desk/${page}.js"></script>
</body></html>`
 await writeFile('public/desk/'+page+'.html',html)
}
const workspace=await readFile('public/desk/index.html','utf8')
if(!workspace.includes('src="/apps/amc/desk.js"')||!workspace.includes('src="/client.js"'))throw Error('Desk staff bundle is missing')


// Billing and Desk share the same mark, including the server-rendered and legacy shells.
for(const name of ['employees.html','counter.html','error.html','merchant.js','apps/billing/index.html',
 'desk/index.html','desk/login.html','desk/preview.html','apps/amc/index.html','brightbilling.html','brightdesk.html']){
 const file=await readFile('public/'+name,'utf8')
 if(/brand-icon\.webp|BGOC Workspace|BGOC <span>/.test(file)||!file.includes('elloling-el.svg'))throw Error('Unexpected brand in '+name)
}

const staffWidget=widget('staff')
if(staffWidget){
 await cp('web/check.js','public/check.js')
 for(const file of ['public/desk/login.html','public/employees.html']){
   const markup=await readFile(file,'utf8')
   await writeFile(file,markup.replace('</head>',staffWidget+'</head>').replace('<button id="signin"','<div data-security-check="staff"></div><button id="signin"'))
 }
}
