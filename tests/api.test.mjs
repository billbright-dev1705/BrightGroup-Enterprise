import {test} from "node:test";
import assert from "node:assert/strict";
import {hash} from "../lib/security.mjs";
import api from "../api/v1/workspace.mjs";
delete process.env.VERCEL_ENV
Object.assign(process.env,{BILLINGSYS_ORIGIN:"https://local.test",BILLINGSYS_SUPABASE_SECRET:"sb_secret_fixture",BILLINGSYS_SUPABASE_PUBLISHABLE:"sb_publishable_fixture"})
const headers={host:"local.test",origin:"https://local.test","x-workspace":"1","content-type":"application/json"};
async function send(action,data={},overrides={}){
 const req={method:"POST",headers:{...headers,...overrides},body:{action,data}};
 const res={headers:{},setHeader(k,v){this.headers[k]=v},end(v){this.body=JSON.parse(v)}};
 await api(req,res);return res
}
test("session and request boundaries",async()=>{
 assert.equal((await send("session")).statusCode,401);
 assert.equal((await send("session",{},{origin:"https://another.test"})).statusCode,403);
 assert.equal((await send("login",{password:"x".repeat(34000)})).statusCode,413);
 assert.equal((await send("login",{username:"example",password:"sample",extra:true})).statusCode,400);
 assert.equal((await send("logout")).headers["Set-Cookie"].every(x=>x.includes("Max-Age=0")),true)
});
test("credentials remain server-side, roles and schemas gate writes",async t=>{
 const stub="test."+Buffer.from(JSON.stringify({aal:"aal1",exp:1})).toString("base64url")+".example";
 let role="employee";
 t.mock.method(globalThis,"fetch",async url=>{
  const path=new URL(url).pathname;
  const data={"/rest/v1/rpc/billingsys_check":{limited:false},"/auth/v1/token":{access_token:stub,refresh_token:"fake",expires_in:3600},"/auth/v1/user":{id:"user1",email_confirmed_at:"now"},"/rest/v1/employee_profiles":[{role,active:true}],"/rest/v1/organizations":[{id:"org",name:"Mock",plan:"pro",active:true}],"/auth/v1/factors":{id:"example",totp:{secret:"mock"}}};
  assert.ok(Object.hasOwn(data,path));return Response.json(data[path])
 });
 const login=await send("login",{username:"staff",password:"fake"});
 assert.equal(login.statusCode,200);assert.equal(login.body.access_token,undefined);
 for(const cookie of login.headers["Set-Cookie"])assert.match(cookie,/HttpOnly; Secure; SameSite=Strict/);
 const cookie="__Host-bga="+stub;
 const proof={"x-workspace-csrf":hash("workspace-csrf:"+stub),cookie};
 assert.equal(login.headers["X-Workspace-CSRF"],hash("workspace-csrf:fake"));
 assert.equal((await send("sale",{},{cookie})).statusCode,403);
 assert.equal((await send("directory",{},{cookie})).statusCode,403);
 assert.equal((await send("sale",{amount:5},proof)).statusCode,400);
 role="technician";assert.equal((await send("counter",{},{cookie})).statusCode,403);
 role="admin";assert.equal((await send("desk",{},{cookie})).statusCode,403);
 assert.equal((await send("login",{username:"admin",password:"fake"})).body.mfa,true);
});
test("consent, one receipt, one WhatsApp call, no saved phone",async t=>{
 const org="00000000-0000-4000-8000-000000000001",item="00000000-0000-4000-8000-000000000002";
 Object.assign(process.env,{WA_TOKEN:"test-only",WA_ORGANIZATION_ID:org,WA_VERSION:"v22.0",WA_RECEIPT_TEMPLATE:"test_receipt",WA_LANGUAGE:"en",WA_PHONE_ID:"12345678"});
 const stub="test."+Buffer.from(JSON.stringify({aal:"aal1"})).toString("base64url")+".test";
 const headers={cookie:"__Host-bga="+stub,"x-workspace-csrf":hash("workspace-csrf:"+stub)};
 let saved=[],sent=0;
 t.mock.method(globalThis,"fetch",async (url,options)=>{
  const u=new URL(url);
  if(u.hostname==="graph.facebook.com"){
    sent++;const msg=JSON.parse(options.body);
    assert.equal(msg.template.components[0].parameters[0].text,"12");
    return Response.json({messages:[{id:"mock"}]})
  }
  if(u.pathname.endsWith("/sales_receipts")){
   if(options.method==="POST"){
    const sale=JSON.parse(options.body);
    assert.equal(sale.whatsapp_opt_in,true);assert.ok(!options.body.includes("9000000000"));
    saved=[{...sale,number:12,total_paise:6000}]
   }
   return Response.json(saved)
  }
  return Response.json(({"/auth/v1/user":{id:"test",email_confirmed_at:"now"},"/rest/v1/employee_profiles":[{role:"employee",active:true}],"/rest/v1/organizations":[{id:org,active:true}]})[u.pathname])
 });
 const data={request_id:org,lines:[{id:item,price_paise:6000,qty:1}],payment_method:"Cash",whatsapp:{mobile:"9000000000",consent:false}};
 assert.equal((await send("sale",data,headers)).statusCode,400);assert.equal(sent,0);
 data.whatsapp.consent=true;
 assert.equal((await send("sale",data,headers)).body.notification,"accepted");
 assert.equal((await send("sale",data,headers)).body.notification,"duplicate");
 assert.equal(sent,1)
});
test('Organization staff removal requires administrator MFA, session proof and a scoped database decision',async t=>{
 const caller='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002'
 let role='employee',calls=0,allowed=false
 const headers=(aal)=>{
   const token='test.'+Buffer.from(JSON.stringify({aal,exp:1})).toString('base64url')+'.example'
   return {cookie:'__Host-bga='+token,'x-workspace-csrf':hash('workspace-csrf:'+token)}
 }
 t.mock.method(globalThis,'fetch',async (url,options)=>{
   const path=new URL(url).pathname
   if(path.endsWith('/rpc/revoke_workspace_staff')){
     calls++
     assert.deepEqual(JSON.parse(options.body),{target:id})
     return Response.json(allowed)
   }
   return Response.json({
     '/auth/v1/user':{id:caller,email_confirmed_at:'now',factors:[{factor_type:'totp',status:'verified'}]},
     '/rest/v1/employee_profiles':[{role,active:true}],
     '/rest/v1/organizations':[{id:'org',active:true,plan:'pro'}]
   }[path])
 })
 const proof=headers('aal2')
 assert.equal((await send('revoke',{id},proof)).statusCode,403)
 role='admin'
 assert.equal((await send('revoke',{id},headers('aal1'))).statusCode,403)
 assert.equal((await send('revoke',{id},{cookie:proof.cookie})).statusCode,403)
 assert.equal((await send('revoke',{id:caller},proof)).statusCode,403)
 assert.equal((await send('revoke',{id,organization:'other'},proof)).statusCode,400)
 assert.equal(calls,0)
 assert.equal((await send('revoke',{id},proof)).statusCode,403)
 allowed=true
 assert.equal((await send('revoke',{id},proof)).statusCode,200)
 assert.equal(calls,2)
})
