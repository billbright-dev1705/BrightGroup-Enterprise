import { mkdir, cp, rm, writeFile } from 'node:fs/promises'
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
const {Page, pages} = await import('../node_modules/.bgoc-render.mjs')
await build({...bundle, entryPoints:['web/start.tsx'], minify:true, outfile:'public/site.js', target:'es2020'})
await cp('web/site.css','public/site.css')
for (const [key, [path,title,description]] of Object.entries(pages)) {
  const html = renderToString(createElement(Page,{page:key}))
  // Verify the prerendered routes as users and crawlers receive them.
  const links = [...html.matchAll(/href="([^"]+)"/g)].map(match=>match[1])
  if(key==='home'){
    const loginMenu = html.match(/<details class="loginMenu">([\s\S]*?)<\/details>/)?.[1] || ''
    for(const target of ['/billingsys/email','/employees.html']){
      if(!loginMenu.includes('href="'+target+'"'))throw Error('Missing login option '+target)
    }
  }
  const required = {
    home:['/brightbilling','/brightdesk','#products','/billingsys/email','/employees.html'],
    desk:['/desk/preview','/employees.html','/apps/amc/'],
    billing:['/billingsys/email','/billingsys/create','/admin/preview','/pos']
  }
  for(const link of required[key]||[])if(!links.includes(link))throw Error(key+' missing '+link)
  if(key==='desk'&&(links.some(path=>/^\/(apps\/billing|billingsys|admin|pos)(\/|$)/.test(path))||!html.includes('₹299 a month')))throw Error('Check Desk plan and destinations')
  if(key==='home'&&(!html.includes('₹399 a month')||!html.includes('₹299 a month')||html.includes('Try a sample sale')))throw Error('Check separate plans')
  await writeFile('public/'+path, `<!doctype html>
<html lang="en-IN"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | BGOC Workspace</title><meta name="description" content="${description}">
<link rel="icon" href="/assets/brand-icon.webp"><link rel="stylesheet" href="/site.css">
<script src="/site.js" defer></script></head>
<body><div id="root" data-page="${key}">${html}</div></body></html>`)
}
await build({...bundle, entryPoints:['web/merchant.tsx'], minify:true, outfile:'public/merchant.js', target:'es2020'})
await cp('web/merchant.css','public/merchant.css')

await build({...bundle, entryPoints:['web/desk-preview.tsx'], minify:true, outfile:'public/desk-preview.js', target:'es2020'})
await cp('web/desk.css','public/desk.css')
await writeFile('public/desk-preview.html', `<!doctype html>
<html lang="en-IN"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="connect-src 'none'; form-action 'none'">
<title>Ticket demo | Bright Desk</title><link rel="icon" href="/assets/brand-icon.webp">
<link rel="stylesheet" href="/merchant.css"><link rel="stylesheet" href="/desk.css">
<script src="/desk-preview.js" defer></script></head>
<body><div id="desk"><noscript>Enable JavaScript to try the ticket demo.</noscript></div></body></html>`)
