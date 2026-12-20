const {chromium}=require('playwright'),fs=require("fs"),assert=require('assert/strict');
const cwd='public',conf=JSON.parse(fs.readFileSync('vercel.json'));
(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true});
try{
const pg=await b.newPage();pg.setDefaultTimeout(7000);
let errors=[],width=0,route,posted=[];
pg.on("pageerror",e=>errors.push(e.message+" "+route));pg.on("console",x=>{if(x.type()==="error")errors.push(x.text().slice(0,100)+" "+route)});
const item={id:"00000000-0000-4000-8000-000000000001",sku:"ABC",name:"Brownie",price_paise:8800,stock:3};

await pg.route('**/*',async r=>{
 let u=new URL(r.request().url()),p=u.pathname;
 if(u.hostname!=="local.test")return r.abort();
 if(p==='/_vercel/insights/script.js')return r.fulfill({contentType:'application/javascript',body:''})
 if(p==="/api/v1/workspace"){
 let {action,data}=r.request().postDataJSON();posted.push(action);
 return r.fulfill({json:({session:{full_name:'Test',username:'test',role:'admin',organization:'Fictional Store',billing:true,desk:true},directory:[],counter:{items:[item],receipts:[],name:'Fictional Store',admin:true},desk:{tickets:[{id:item.id,number:'BGAMC-2627-0001',customer:'Example',subject:'Printer <i>test</i>',status:'Assigned',priority:'P2',notes:[],technician:'Sam'}],roster:['Sam'],admin:true},sale:{number:22,lines:[{...item,qty:1}],payment_method:'Cash',total_paise:8800,created_at:new Date().toISOString()}})[action]||{}});
 }
 if(p.endsWith("/"))p+="index.html";if(!p.includes("."))p+=".html";
 let path=cwd+p;
 if(!fs.existsSync(path)){errors.push('missing '+path);return r.fulfill({status:404})}
 return r.fulfill({path,headers:Object.fromEntries(conf.headers.flatMap(x=>x.headers).map(h=>[h.key,h.value]))})
});
let paths=['/','/brightbilling','/brightdesk','/employees.html','/apps/billing/','/apps/amc/','/counter.html','/help.html','/error.html'];
const go=async p=>{route=p;await pg.goto('https://local.test'+p);if(p==='/counter.html')await pg.waitForSelector('#counter');if(p==='/apps/amc/')await pg.waitForSelector('#view h1');if(p==='/employees.html')await pg.waitForSelector('#signed')};
const check=async()=>{const info=await pg.evaluate(()=>[document.documentElement.scrollWidth,...Array.from(document.querySelectorAll("*")).filter(x=>x.getBoundingClientRect().right>window.innerWidth+3&&x.clientWidth>0).slice(0,5).map(x=>x.tagName+'.'+x.className)]);if(info[0]>width+1)errors.push([route,width,info])}
for(const w of [1440,390,320,768,1024]){
 width=w;await pg.setViewportSize({width,height:850});
 for(const p of paths){await go(p);await check();if(process.env.SHOTS&&['/','/brightbilling','/brightdesk','/apps/billing/'].includes(p)&&[390,1440].includes(w))await pg.screenshot({path:process.env.SHOTS+'/'+(p.replaceAll('/','')||'home')+w+'.png'});
 if(p==='/brightbilling'){
   await pg.getByRole("button",{name:'One more journal'}).click()
   assert.match(await pg.getAttribute('.order a','href'),/quantity=3/)
   await pg.getByRole("button",{name:/Add Mug/}).click()
   if(width<690)assert(await pg.isVisible('.jump'))
   assert.match(await pg.textContent('#sample-total'),/380/)
   await pg.getByRole("button",{name:'Decrease Journal'}).click()
   await pg.fill('.cart input','20.25')
   await pg.click('#complete')
   assert.match(await pg.textContent('#receipt-content'),/269.75/)
   await pg.click('#done')
 }
 if(p==='/brightdesk'){
   await pg.selectOption('.status:first-of-type >> nth=0','2')
   assert.match(await pg.textContent('.queueEnd'),/2 of 3/)
 }
 if(p==='/'&&width<=768){
   await pg.click('.hamburger')
   assert(await pg.isVisible('#links'))
   await pg.keyboard.press('Escape')
   assert(!await pg.isVisible('#links'))
 }
 if(p==='/apps/billing/'){await pg.fill('#search','DEMO001');await pg.press('#search','Enter');await pg.click('#complete');assert.match(await pg.textContent('#receipt-content'),/100/);await pg.click('#done');await pg.click('.addCustom');await pg.fill('[name=name]','Coffee');await pg.fill('[name=price]','45.50');await pg.click('dialog form .btn');assert.match(await pg.textContent('#sample-total'),/145.50/);await pg.fill('.cart input','150');assert(await pg.isDisabled('#complete'));await check()}
 if(p==='/counter.html'){await pg.fill('#search','ABC');await pg.press('#search','Enter');await pg.check('#paid');await pg.click('#save');await pg.waitForSelector('#receipt[open]');assert.match(await pg.textContent('#lines'),/88/);await check();await pg.click('#close')}
 if(p==='/apps/amc/'){await pg.click('#new');await pg.waitForSelector('#modal[open]');await check();await pg.keyboard.press('Escape');await pg.click('#view td button');await check()}
 }
}
await go('/apps/billing/?quantity=3')
await pg.waitForFunction(()=>document.getElementById('sample-total').innerText.includes('390'))
assert(!posted.includes('ticket'))
console.log("tested layouts",paths.length*5,JSON.stringify(errors).slice(0,2400));if(errors.length)process.exitCode=1
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
