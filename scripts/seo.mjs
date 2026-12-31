import {mkdir, readFile, writeFile} from 'node:fs/promises'

const origin='https://brightgroup-tau.vercel.app'
const publisher={'@type':'Organization',name:'Elloling',url:origin+'/',logo:origin+'/assets/elloling-el.svg'}
const preview=process.env.VERCEL_ENV && process.env.VERCEL_ENV!=='production'
const escapeHtml=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')

export async function marketing(pages,guides){
  const paths=new Map([['home','/'],['billing','/brightbilling'],['desk','/brightdesk'],['blog','/blog'],['faq','/faq'],['privacy','/privacy'],['security','/security'],['contact','/contact']])
  await mkdir('public/articles',{recursive:true})
  await mkdir('public/downloads',{recursive:true})
  for(const g of guides){
    if(!/^[a-z0-9-]+$/.test(g.slug)||paths.has(g.slug))throw Error('Invalid guide slug')
    paths.set(g.slug,'/blog/'+g.slug)
    const lines=[g.title,'Elloling · 28 December 2026',origin+paths.get(g.slug),'',g.intro,'',
      ...g.sections.flatMap(([heading,...body])=>[heading,...body,'']),
      'Quick checklist',...g.checklist.map(t=>'[ ] '+t),'',origin+(g.topic==='Bright Desk'?'/brightdesk':'/brightbilling')]
    await writeFile('public/downloads/'+g.slug+'.txt',lines.join('\r\n')+'\r\n')
  }

  const config=JSON.parse(await readFile('vercel.json','utf8'))
  const rule=config.headers.find(r=>r.headers.some(h=>h.key==='X-Robots-Tag'&&h.value.includes('noindex')))
  const excluded=new RegExp('^'+rule.source+'$')
  for(const path of ['/desk/login','/desk/preview','/employees.html','/admin','/pos','/billingsys/create','/apps/billing/','/api/billingsys','/help.html']){
    if(!excluded.test(path))throw Error('Missing noindex for '+path)
  }
  const robots=await readFile('public/robots.txt','utf8')
  if(/^Disallow:\s*\/\s*$/m.test(robots)||!robots.includes(origin+'/sitemap.xml'))throw Error('Check crawler access')
  const urls=[...paths.values()]
  if([...urls,'/sitemap.xml'].some(path=>excluded.test(path)))throw Error('Marketing page excluded')
  const sitemap=urls.map(path=>'  <url><loc>'+origin+path+'</loc></url>').join('\n')
  await writeFile('public/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+sitemap+'\n</urlset>\n')
  const titles=new Set()
  return (key,html)=>{
    const [,title,description]=pages[key]
    const path=paths.get(key)
    if(!path)return '<meta name="robots" content="noindex,nofollow">'
    const url=origin+path
    const guide=guides.find(g=>g.slug===key)
    if(titles.has(title)||!description||html.split('<h1').length!==2||!html.includes('href="/blog"'))throw Error('Check SEO for '+path)
    titles.add(title)
    if((guide||key==='blog')&&!html.includes(guide?.topic==='Bright Desk'?'href="/desk/preview"':'href="/billingsys/create"'))throw Error('Missing product action on '+path)
    const data=[publisher]
    if(key==='home')data.push({'@type':'WebSite',name:'Elloling',url,publisher})
    if(key==='billing')data.push({'@type':'SoftwareApplication',name:'Bright Billing',url,applicationCategory:'BusinessApplication',
      operatingSystem:'Web browser',description,publisher,offers:[{name:'Plus monthly',price:'399'}].map(item=>({
        '@type':'Offer',...item,priceCurrency:'INR',url:url+'#pricing'}))})
    if(key==='desk')data.push({'@type':'SoftwareApplication',name:'Bright Desk',url,featureList:['IT support tickets','Asset register and repair history','Technician assignment and reassignment','Incident priority suggestions','Service categories and reporting'],applicationCategory:'BusinessApplication',operatingSystem:'Web browser',description,publisher,offers:{'@type':'Offer',name:'Desk Subscription monthly',price:'499',priceCurrency:'INR',url:url+'#pricing'}})
    if(key==='contact')data.push({'@type':'ContactPage',url,mainEntity:{...publisher,email:'contact@elloling.com',telephone:'+917305792178'}})
    if(key==='blog')data.push({'@type':'Blog',url,name:'The Elloling blog',publisher,blogPost:guides.map(g=>({'@type':'BlogPosting',url:origin+paths.get(g.slug),headline:g.title}))})
    if(guide){
      data.push({'@type':'BlogPosting',headline:title,description,url,mainEntityOfPage:url,author:publisher,publisher,datePublished:'2026-12-28'})
      data.push({'@type':'BreadcrumbList',itemListElement:[['Elloling','/'],['Blog','/blog'],[title,path]].map(([name,p],i)=>({'@type':'ListItem',position:i+1,name,item:origin+p}))})
      if(!html.includes(guide.checklist[0])||!html.includes('/downloads/'+key+'.txt'))throw Error('Missing guide content')
    }
    const json=JSON.stringify({'@context':'https://schema.org','@graph':data}).replaceAll('<','\\u003c')
    return [
      '<meta name="robots" content="'+(preview?'noindex,nofollow':'index,follow,max-image-preview:large')+'">',
      '<link rel="canonical" href="'+url+'">',
      '<meta property="og:site_name" content="Elloling">',
      '<meta property="og:type" content="'+(guide?'article':'website')+'">',
      '<meta property="og:title" content="'+escapeHtml(title)+'">',
      '<meta property="og:description" content="'+escapeHtml(description)+'">',
      '<meta property="og:url" content="'+url+'">',
      '<meta property="og:image" content="'+origin+'/assets/merchant-shop.webp">',
      '<meta name="twitter:card" content="summary_large_image">',
      '<script type="application/ld+json">'+json+'</script>'
    ].join('\n')
  }
}
