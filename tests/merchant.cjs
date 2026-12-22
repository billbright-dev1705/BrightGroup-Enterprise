const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
const handler=(await import('../api/billingsys.mjs')).default
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
const page=await browser.newPage()
page.setDefaultTimeout(5000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,160))})
const shell={headers:{},setHeader(k,v){this.headers[k]=v},end(s){this.body=s}}
await handler({method:'GET'},shell)
let operator=false,created=false
const {initial}=await import('../lib/retail.mjs')
await page.route('**/*',async r=>{
 const req=r.request(),u=new URL(req.url()),p=u.pathname
 if(u.hostname!=='local.test')return r.abort()
 if(p==='/api/billingsys'){
   const data=req.postDataJSON()
   if(operator&&data.channel==='email'){
     if(data.action==='session')return r.fulfill({json:{kind:'operator'}})
     if(data.action==='register'){
       assert.equal(data.email,'example@example.invalid')
       assert.equal(data.kind,undefined)
       created=true
       return r.fulfill({json:{created}})
     }
     if(data.action==='overview')return r.fulfill({json:{month:new Date(Date.now()+19800000).toISOString().slice(0,7),records:[],companies:created?[{actor:'one',company:'Example',enabled:true,label:'example@example.invalid',kind:'merchant',joined:new Date().toISOString(),last_login:null,logins:0}]:[]}})
   }
   if(data.action==='providers')return r.fulfill({json:{google:true}})
   if(data.action==='signup')return r.fulfill({json:{sent:true}})
   if(['login','session','exchange'].includes(data.action))return r.fulfill({json:{kind:'merchant'}})
   return r.fulfill({json:{state:initial(),version:0,history:[]}})
 }
 if(p==='/_vercel/insights/script.js')return r.fulfill({contentType:'application/javascript',body:''})
 if(p.startsWith('/admin')||p.startsWith('/billingsys'))return r.fulfill({headers:shell.headers,body:shell.body})
 return r.fulfill({path:'public'+p})
})
const go=async p=>page.goto('https://local.test'+p)
const btn=name=>page.getByRole('button',{name,exact:true})
const click=name=>btn(name).click()
const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'})}
const fill=(field,val)=>page.locator('[name='+field+']').fill(val)
const width=async w=>{const actual=await page.evaluate(()=>document.documentElement.scrollWidth);assert(actual<=w+1,'Overflow '+actual+' at '+w+' '+page.url())}
await page.setViewportSize({width:1440,height:900})
await go('/billingsys')
await btn('Continue with Google').waitFor()
assert.equal(await page.getByText('Platform administrator').count(),0)
await shot('login')
await go('/admin/preview')
await page.getByText('Welcome to BillingSys',{exact:false}).waitFor()
await shot('merchant')
await click('Add product')
await fill('name','Bread');await fill('sku','LOAF');await fill('price','99.99');await fill('stock','4')
await click('Save product')
await click('Customers');await click('Add customer');await fill('name','Test customer');await click('Save customer')
await click('Discounts');await click('Add discount');await fill('name','Welcome');await fill('value','10');await click('Save discount')
for(const [name,kind] of [['Markets','market'],['Growth','campaign'],['Content','note']]){
 await click(name);await click('Add '+kind);await fill('name','Summer');await fill('description','Test only');await click('Save '+kind)
}
await click('Settings');await page.getByLabel('Store name').fill('Sample Shop');await click('Save settings')
const backToAdmin=async()=>{await click('More');await click('Back to admin')}
const cartOptions=()=>click('Cart options')
const saveResume=async name=>{
 await cartOptions();await click('Save this cart as draft')
 await page.locator('.tillList button').filter({hasText:name}).click()
}
const checkout=async()=>{
 await page.getByRole('button',{name:/^Checkout ₹/}).click()
 await page.getByRole('checkbox').check()
 await page.getByRole('button',{name:/^Complete sale/}).click()
 await page.locator('dialog .paperReceipt').waitFor()
}
await click('Point of sale')
await click('Search products by name or SKU')
await page.getByPlaceholder('Search by name or SKU').fill('LOAF')
await page.getByPlaceholder('Search by name or SKU').press('Enter')
await click('Add customer')
await page.locator('.tillList button').filter({hasText:'Test customer'}).click()
await click('Apply discount')
await page.locator('.tillList button').filter({hasText:'WELCOME'}).click()
await click('Attribute sale')
await page.getByLabel('Campaign',{exact:true}).selectOption({index:1})
await page.getByLabel('Market',{exact:true}).selectOption({index:1})
await click('Save details')
await saveResume('Test customer')
await shot('merchantPOS')
await checkout()
assert.match(await page.locator('dialog').innerText(),/89.99/)
await click('Done');await backToAdmin();await click('Orders');await page.locator('.history .record').click()
await click('Return order');await fill('reason','Test only');await page.getByRole('checkbox').check()
await click('Record return');await click('Done')
await click('Products');assert.match(await page.locator('.record').filter({hasText:'Bread'}).innerText(),/4 in stock/)
await click('Point of sale');await click('Add custom sale')
await fill('name','Cake topper');await fill('amount','12.50');await click('Add to cart')
await click('Add one Cake topper');await click('Add customer');await click('Create customer');await fill('name','Pickup customer');await click('Save customer')
await cartOptions();await click('Cart details')
await page.getByLabel('Private note').fill('Call before pickup')
await page.getByLabel('Tags',{exact:true}).fill('Pickup, Gift')
await click('Save details')
await saveResume('Pickup customer')
assert.match(await page.locator('.tillCart').innerText(),/25.00/)
assert.match(await page.locator('.tillCart').innerText(),/Pickup customer/)
await checkout()
assert.doesNotMatch(await page.locator('dialog .paperReceipt').innerText(),/Call before pickup|gift/i)
await page.emulateMedia({media:'print'})
assert.equal(await page.locator('.orderMeta').first().isVisible(),false)
assert.equal(await page.locator('.paperReceipt').isVisible(),true)
await page.emulateMedia({media:'screen'})
await click('Done');await backToAdmin();await click('Orders')
await page.getByPlaceholder('Find receipt, customer, item or tag').fill('gift')
await page.locator('.history .record').click()
assert.match(await page.locator('dialog').innerText(),/Call before pickup/)
await click('Return order');await fill('reason','Test only');await page.getByRole('checkbox').check()
await click('Record return');await click('Done')
await click('Analytics');assert.match(await page.locator('.metric').first().innerText(),/0.00/)
await page.keyboard.press('Control+k');await page.getByPlaceholder('Search BillingSys').fill('Bread');await page.keyboard.press('Escape')
for(const w of [320,390,768,1024,1440]){
 await page.setViewportSize({width:w,height:850})
 for(const name of ['Home','Orders','Products','Customers','Growth','Discounts','Content','Markets','Analytics','Point of sale','Settings']){
   if(w<=850)await click('Open navigation')
   await click(name)
   await width(w)
   if(name==='Point of sale')await backToAdmin()
   if(w===390&&name==='Home')await shot('merchantMobile')
 }
}
await go('/admin/preview?industry=Manufacturing#point-of-sale')
await click('Attribute sale')
await page.getByLabel('Batch number').fill('A101')
await click('Save details')
await click('Search products by name or SKU')
await page.getByRole('button',{name:/Journal.*available/}).click()
for(let i=1;i<14;i++)await click('Add one Journal')
assert.match(await page.locator('.tillCart').innerText(),/1,260/)
await width(1440)
page.once('dialog',d=>d.accept())
await click('Clear cart')
await go('/billingsys/email');await page.getByLabel('Email address').waitFor()
await go('/billingsys/owner');await btn('Send sign-in link').waitFor()
operator=true
await go('/admin/platform')
await click('Create user');await fill('email','example@example.invalid');await fill('password','OnlyTestFixtures!')
await click('Create merchant');await page.getByText('example@example.invalid',{exact:true}).waitFor()
assert.equal(created,true)
await shot('platform')
await page.setViewportSize({width:360,height:800});await click('Create user');await width(360)
operator=false
await go('/billingsys/create')
await fill('email','example@example.invalid');await fill('password','FixtureOnly!123')
await shot('signUp');await click('Create account')
await page.getByText('Check your inbox').waitFor()
await go('/billingsys/email?code=testcallback123');await page.waitForURL('**/admin/managed')
await go('/billingsys');await fill('email','example@example.invalid')
await fill('password','FixtureOnly!123');await click('Log in');await page.waitForURL('**/admin/managed')
assert.deepEqual(errors,[])
console.log('PASS 55 layouts, admin workflows, preview receipts, mocked Supabase signup, verification and login')
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
