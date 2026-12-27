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
const {Page, pages, questions} = await import('../node_modules/.bgoc-render.mjs')
await build({...bundle, entryPoints:{site:'web/start.tsx',merchant:'web/merchant.tsx'}, minify:true,
  outdir:'public',format:'esm',splitting:true,chunkNames:'chunks/[name]-[hash]',target:'es2020'})
await cp('web/site.css','public/site.css')
const origin='https://brightgroup-tau.vercel.app'
const routes={home:'/',billing:'/brightbilling',desk:'/brightdesk',pricing:'/pricing',faq:'/faq',help:'/help.html'}
const urls=Object.values(routes).map(path=>'<url><loc>'+origin+path+'</loc></url>')
await writeFile('public/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.join('')+'</urlset>')
function metadata(key,title,description){
  if(!routes[key])return '<meta name="robots" content="noindex,nofollow">'
  const url=origin+routes[key]
  const node={'@context':'https://schema.org',url,name:title,description,'@type':'WebPage'}
  if(key==='home')Object.assign(node,{'@type':'Organization',name:'Elloling',logo:origin+'/assets/elloling-el.svg'})
  if(key==='billing'||key==='desk'||key==='pricing'){
    Object.assign(node,{'@type':'SoftwareApplication',applicationCategory:'BusinessApplication',operatingSystem:'Web',
      name:key==='desk'?'Bright Desk':'Bright Billing'})
    if(key==='desk')node.offers={'@type':'Offer',name:'Desk Plus monthly',price:299,priceCurrency:'INR',url:origin+'/pricing'}
    else node.offers=[['One month',399],['Six months',1794]].map(([name,price])=>({
      '@type':'Offer',name,price,priceCurrency:'INR',url:origin+'/pricing'}))
  }
  if(key==='faq')Object.assign(node,{'@type':'FAQPage',mainEntity:questions.map(([name,text])=>({
    '@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}))})
  const json=JSON.stringify(node).replaceAll('<','\\u003c')
  return `<link rel="canonical" href="${url}"><script type="application/ld+json">${json}</script>`
}
for (const [key, [path,title,description]] of Object.entries(pages)) {
  const html = renderToString(createElement(Page,{page:key}))
  if(['home','billing','desk'].includes(key)&&(!html.includes('Elloling')||/BGOC Workspace|Bright Group/.test(html)))
    throw Error('Unexpected workspace name on '+key)
  // Verify the prerendered routes as users and crawlers receive them.
  const links = [...html.matchAll(/href="([^"]+)"/g)].map(match=>match[1])
  if(key==='home'){
    const loginMenu = html.match(/<details class="loginMenu">([\s\S]*?)<\/details>/)?.[1] || ''
    for(const target of ['/billingsys/email','/desk/login']){
      if(!loginMenu.includes('href="'+target+'"'))throw Error('Missing login option '+target)
    }
  }
  const required = {
    home:['/brightbilling','/brightdesk','#products','/billingsys/email','/desk/login'],
    desk:['/desk/preview','/desk/login','/desk/create'],
    billing:['/billingsys/email','/billingsys/create','/admin/preview','/pos']
  }
  for(const link of required[key]||[])if(!links.includes(link))throw Error(key+' missing '+link)
  if(key==='desk'&&(links.some(path=>/^\/(apps\/billing|billingsys|admin|pos)(\/|$)/.test(path))||!html.includes('₹299 a month')))throw Error('Check Desk plan and destinations')
  if(key==='home'&&(!html.includes('₹399 a month')||!html.includes('₹299 a month')||html.includes('Try a sample sale')))throw Error('Check separate plans')
  await writeFile('public/'+path, `<!doctype html>
<html lang="en-IN"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Elloling</title><meta name="description" content="${description}">
<link rel="icon" type="image/svg+xml" sizes="any" href="/assets/elloling-el.svg"><link rel="stylesheet" href="/site.css">
${metadata(key,title,description)}
<script type="module" src="/site.js"></script></head>
<body><div id="root" data-page="${key}">${html}</div></body></html>`)
}
await cp('web/desk.css','public/desk.css')
await cp('web/merchant.css','public/merchant.css')
