import {test} from "node:test";
import assert from "node:assert/strict";
import {hash} from "../lib/security.mjs";
import api from "../api/v1/workspace.mjs";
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
 const stub="test."+Buffer.from(JSON.stringify({aal:"aal2",exp:1})).toString("base64url")+".example";
 let role="employee";
 const factor={id:"example",factor_type:"totp",status:"verified"};
 t.mock.method(globalThis,"fetch",async url=>{
  const path=new URL(url).pathname;
  const data={"/rest/v1/rpc/elloling_desk_status":{state:"enterprise"},"/auth/v1/token":{access_token:stub,refresh_token:"fake",expires_in:3600},"/auth/v1/user":{id:"user1",factors:role==="admin"?[]:[factor]},"/rest/v1/employee_profiles":[{role,active:true}],"/rest/v1/organizations":[{id:"org",name:"Mock",plan:"pro",active:true}],"/auth/v1/factors":{id:"example",totp:{secret:"mock"}}};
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
 const stub="test."+Buffer.from(JSON.stringify({aal:"aal2"})).toString("base64url")+".test";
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
  return Response.json(({"/auth/v1/user":{id:"test",factors:[{factor_type:"totp",status:"verified"}]},"/rest/v1/employee_profiles":[{role:"employee",active:true}],"/rest/v1/organizations":[{id:org,active:true}]})[u.pathname])
 });
 const data={request_id:org,lines:[{id:item,price_paise:6000,qty:1}],payment_method:"Cash",whatsapp:{mobile:"9000000000",consent:false}};
 assert.equal((await send("sale",data,headers)).statusCode,400);assert.equal(sent,0);
 data.whatsapp.consent=true;
 assert.equal((await send("sale",data,headers)).body.notification,"accepted");
 assert.equal((await send("sale",data,headers)).body.notification,"duplicate");
 assert.equal(sent,1)
});
test("Desk requires workspace eligibility, excludes Enterprise from trial and locks reads and changes",async t=>{
 const token="stub."+Buffer.from(JSON.stringify({aal:"aal2"})).toString("base64url")+".test"
 const proof={cookie:"__Host-bga="+token,"x-workspace-csrf":hash("workspace-csrf:"+token)}
 let state="ready",role="technician",starts=0
 t.mock.method(globalThis,"fetch",async(url,args)=>{
   const path=new URL(url).pathname
   if(path==="/rest/v1/rpc/elloling_desk_status"){
     assert.equal(args.headers.Authorization,"Bearer "+token)
     if(JSON.parse(args.body).start_trial){starts++;if(state==="ready")state="trial"}
     return Response.json({state})
   }
   const data={"/auth/v1/user":{id:"sample",factors:[{factor_type:"totp",status:"verified"}]},"/rest/v1/employee_profiles":[{role,active:true}],
     "/rest/v1/organizations":[{id:"team",name:"Fixture",active:true,plan:"free"}],
     "/rest/v1/tickets":[],"/rest/v1/technicians":[],"/rest/v1/desk_assets":[],"/rest/v1/desk_brand":[]}
   assert.ok(Object.hasOwn(data,path))
   return Response.json(data[path])
 })
 assert.equal((await send("session",{},proof)).body.deskState,"ready")
 assert.equal(starts,0)
 assert.equal((await send("open-desk",{},{cookie:proof.cookie})).statusCode,403)
 assert.equal((await send("open-desk",{plan:"enterprise"},proof)).statusCode,400)
 assert.equal((await send("open-desk",{},proof)).body.state,"trial")
 assert.equal(starts,1)
 assert.equal((await send("desk",{},proof)).statusCode,200)
 state="locked"
 assert.equal((await send("session",{},proof)).body.desk,false)
 for(const action of ["open-desk","desk","ticket","technician","update"])
   assert.equal((await send(action,{},proof)).statusCode,402)
 state="enterprise"
 assert.equal((await send("desk",{},proof)).statusCode,200)
 role="accounts"
 assert.equal((await send("desk",{},proof)).statusCode,403)
})

test("Every staff role requires a verified TOTP factor and AAL2 before accessing records",async t=>{
 let role="employee",factor=true
 t.mock.method(globalThis,"fetch",async url=>{
   const p=new URL(url).pathname
   if(p==="/rest/v1/employee_profiles")return Response.json([{active:true,role}])
   if(p==="/auth/v1/user")return Response.json({id:"example",factors:factor?[{id:"fixture",factor_type:"totp",status:"verified"}]:[]})
   throw Error("No business data may be requested")
 })
 const cookie=aal=>"__Host-bga=stub."+Buffer.from(JSON.stringify({aal})).toString("base64url")+".test"
 for(role of ["employee","technician","accounts","admin"]){
   assert.equal((await send("session",{},{cookie:cookie("aal1")})).body.mfa,true)
   for(const op of ["desk","counter","directory"])assert.equal((await send(op,{},{cookie:cookie("aal1")})).statusCode,403)
 }
 factor=false
 assert.equal((await send("desk",{},{cookie:cookie("aal2")})).statusCode,403)
})

test("Desk notes belong to the current staff ticket and stay inside the caller organization",async t=>{
 const token="stub."+Buffer.from(JSON.stringify({aal:"aal2"})).toString("base64url")+".fixture"
 const hdr={cookie:"__Host-bga="+token}
 let team="orgA"
 t.mock.method(globalThis,"fetch",async(url,params)=>{
  const u=new URL(url)
  assert.equal(params.headers.Authorization,"Bearer "+token)
  if(u.pathname.endsWith('/user'))return Response.json({id:'fixture',factors:[{factor_type:'totp',status:'verified'}]})
  if(u.pathname.endsWith('/employee_profiles'))return Response.json([{active:true,role:'employee'}])
  if(u.pathname.endsWith('/organizations'))return Response.json([{id:team,active:true}])
  if(u.pathname.endsWith('/elloling_desk_status'))return Response.json({state:'paid'})
  assert.equal(u.searchParams.get('organization_id'),'eq.'+team)
  if(u.pathname.endsWith('/technicians')||u.pathname.endsWith('/desk_assets')||u.pathname.endsWith('/desk_brand'))return Response.json([])
  assert.match(u.searchParams.get('select'),/ticket_internal_notes/)
  return Response.json([{id:team,ticket_internal_notes:{entries:[{text:team}]}}])
 })
 for(team of ['orgA','orgB']){
   const r=await send("desk",{},hdr)
   assert.deepEqual(r.body.tickets,[{id:team,notes:[{text:team}]}])
   assert.equal((await send("desk",{organization_id:"other"},hdr)).statusCode,400)
 }
})

test("Quick updates require an active workspace, previous status, MFA, CSRF and ticket scope",async t=>{
 const token="stub."+Buffer.from(JSON.stringify({aal:"aal2"})).toString("base64url")+".fixture"
 const hdr={cookie:"__Host-bga="+token,"x-workspace-csrf":hash("workspace-csrf:"+token)}
 const fields={id:"10000000-0000-4000-8000-000000000007",from:"In Progress",status:"Resolved"}
 let state="locked",patches=0
 t.mock.method(globalThis,"fetch",async(url,params)=>{
  const u=new URL(url)
  assert.equal(params.headers.Authorization,"Bearer "+token)
  if(u.pathname.endsWith('/user'))return Response.json({id:'fixture',factors:[{factor_type:'totp',status:'verified'}]})
  if(u.pathname.endsWith('/employee_profiles'))return Response.json([{username:'agent',active:true,role:'employee'}])
  if(u.pathname.endsWith('/organizations'))return Response.json([{id:'teamA',active:true}])
  if(u.pathname.endsWith('/elloling_desk_status'))return Response.json({state})
  assert.equal(u.pathname,'/rest/v1/tickets')
  assert.equal(params.method,'PATCH')
  assert.equal(u.searchParams.get('organization_id'),'eq.teamA')
  assert.equal(u.searchParams.get('id'),'eq.'+fields.id)
  assert.equal(u.searchParams.get('status'),'eq.In Progress')
  assert.deepEqual(JSON.parse(params.body),{status:'Resolved',notes:[{text:'agent · In Progress → Resolved'}]})
  return Response.json(++patches===1?[{id:fields.id}]:[])
 })
 assert.equal((await send('status',fields,hdr)).statusCode,402)
 state='enterprise'
 assert.equal((await send('status',fields,{cookie:hdr.cookie})).statusCode,403)
 assert.equal((await send('status',{...fields,organization_id:'teamB'},hdr)).statusCode,400)
 assert.equal((await send('status',{...fields,status:'bogus'},hdr)).statusCode,400)
 assert.equal((await send('status',fields,hdr)).statusCode,200)
 assert.equal((await send('status',fields,hdr)).statusCode,409)
 assert.equal(patches,2)
})

test('Desk rejects OAuth and validates code setup before contacting Auth',async()=>{
 for(const action of ['desk-google','desk-exchange','desk-link'])assert.equal((await send(action)).statusCode,404)
 assert.equal((await send('desk-code',{email:'bad'})).statusCode,400)
 assert.equal((await send('desk-confirm',{email:'user@example.org',code:'123456',password:'weak'})).statusCode,400)
})

test('admin approvals are explicit, and technicians cannot assign or create work',async t=>{
 const token='test.'+Buffer.from(JSON.stringify({aal:'aal2'})).toString('base64url')+'.test'
 const hdr={cookie:'__Host-bga='+token,'x-workspace-csrf':hash('workspace-csrf:'+token)}
 let role='admin', saved=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   const path=new URL(url).pathname
   if(path==='/auth/v1/user')return Response.json({id:'user1',factors:[{factor_type:'totp',status:'verified'}]})
   if(path.endsWith('/employee_profiles'))return Response.json([{active:true,role}])
   if(path.endsWith('/organizations'))return Response.json([{id:'team',active:true,desk_domain:'example.org'}])
   if(path.endsWith('/elloling_desk_status'))return Response.json({state:'enterprise'})
   if(path.endsWith('/elloling_desk_invite')){saved.push(JSON.parse(init.body));return Response.json([])}
   throw Error('unexpected call')
 })
 const input={starter:'OnlyForTest!123',name:'Ari',phone:'1234567890',email:'ari@gmail.com',gmail_approved:false}
 const add=more=>send('technician',{...input,...more},hdr)
 assert.equal((await add({})).statusCode,400)
 assert.equal((await add({email:'ari@wrong.org',gmail_approved:true})).statusCode,400)
 assert.equal((await add({email:'ari@example.org',phone:''})).statusCode,400)
 assert.equal((await add({gmail_approved:true})).statusCode,200)
 assert.equal((await add({email:'ari@example.org'})).statusCode,200)
 role='technician'
 for(const action of ['technician','ticket','update','domain','save-ticket','save-asset','require-mfa'])assert.equal((await send(action,{},hdr)).statusCode,403)
 assert.equal(saved.length,2)
})

test('Desk admin edit preserves workspace and version; stale and nonadmin edits fail',async t=>{
 const token='test.'+Buffer.from(JSON.stringify({aal:'aal1',amr:[{method:'password'}]})).toString('base64url')+'.test'
 const headers={cookie:'__Host-bga='+token,'x-workspace-csrf':hash('workspace-csrf:'+token)}
 const id='33333333-4444-4333-8444-555555555555'
 const data={id,revision:2,subject:'Updated issue',customer:'Example',email:'',phone:'',customer_type:'IND',category:'HW – Hardware',priority:'P1 – Critical',mode:'On-site',billing:'Chargeable',technician:'',description:'Details',status:'In Progress',invoice:'',cost:0,note:'Changed',desk_details:{type:'Incident',due:'2027-02-01T12:00:00.000Z',source:'Phone',group:'',department:'',tags:'',impact:'Low',urgency:'High',resolution:'',tasks:[],watch:false}}
 let role='admin',patches=0,seen=''
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   const path=new URL(url).pathname
   if(path==='/auth/v1/user')return Response.json({id:'user1',email_confirmed_at:'today'})
   if(path.endsWith('/employee_profiles'))return Response.json([{active:true,role,full_name:'Desk user'}])
   if(path.endsWith('/elloling_desk_policy'))return Response.json(true)
   if(path.endsWith('/organizations'))return Response.json([{id:'team',active:true,desk_only:true}])
   if(path.endsWith('/elloling_desk_status'))return Response.json({state:'trial'})
   if(path.endsWith('/tickets')){
    seen=url
    if(init.method==='PATCH')patches++
    return Response.json(patches&&init.method==='GET'?[]:[{id,number:'Example',assignment_id:null}])
   }
   throw Error('unexpected')
 })
 const save=()=>send('save-ticket',data,headers)
 assert.equal((await save()).statusCode,200)
 assert.match(seen,/organization_id=eq.team&revision=eq.2/)
 assert.equal((await save()).statusCode,409)
 role='technician'
 assert.equal((await save()).statusCode,403)
 assert.equal(patches,1)
 assert.equal((await send('session',{}, {...headers,'x-desk-workspace':'another-team'})).statusCode,403)
})
test('Signup codes confirm email but never create a staff cookie',async t=>{
 const email='fictional@example.org',requests=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   requests.push(new URL(url))
   if(url.includes('/verify'))return Response.json({access_token:'temporary',user:{email,email_confirmed_at:'today'}})
   return Response.json({})
 })
 const signup=await send('desk-register',{email,password:'OnlyForTest!1234'})
 assert.equal(signup.statusCode,200)
 assert.equal(requests[0].searchParams.get('redirect_to'),'https://local.test/desk/login')
 const verified=await send('desk-confirm',{email,mode:'signup',code:'12345678'})
 assert.equal(verified.statusCode,200)
 assert.equal(verified.headers['Set-Cookie'],undefined)
 assert.deepEqual(requests.map(u=>u.pathname),['/auth/v1/signup','/auth/v1/verify','/auth/v1/logout'])
})

test('Asset changes validate ownership inputs and optimistic locking',async t=>{
 const token='test.'+Buffer.from(JSON.stringify({aal:'aal2'})).toString('base64url')+'.test'
 const hdr={cookie:'__Host-bga='+token,'x-workspace-csrf':hash('workspace-csrf:'+token)}
 const id='33333333-4444-4333-8444-555555555555'
 const asset={id,revision:3,tag:'it-001',name:'Switch',kind:'Network',state:'In use',location:'Reception',serial:'',custodian:'',warranty:null}
 let calls=0,path,body
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  const p=new URL(url).pathname
  if(p.endsWith('/user'))return Response.json({id:'user1',factors:[{factor_type:'totp',status:'verified'}]})
  if(p.endsWith('/employee_profiles'))return Response.json([{active:true,role:'admin'}])
  if(p.endsWith('/organizations'))return Response.json([{id:'company',active:true}])
  if(p.endsWith('/elloling_desk_status'))return Response.json({state:'enterprise'})
  if(p.endsWith('/desk_assets')){
    path=url;body=JSON.parse(init.body)
    return Response.json(calls++?[]:[{id}])
  }
  throw Error('unexpected')
 })
 const save=extra=>send('save-asset',{...asset,...extra},hdr)
 assert.equal((await save({organization_id:'foreign'})).statusCode,400)
 assert.equal((await save({state:'Deleted'})).statusCode,400)
 assert.equal((await save({})).statusCode,200)
 assert.match(path,/organization_id=eq.company&revision=eq.3/)
 assert.equal(body.tag,'IT-001')
 assert.ok(!('revision' in body))
 assert.equal((await save({})).statusCode,409)
})

test('Only paid or Enterprise admins can customize their own Desk identity',async t=>{
 const token='test.'+Buffer.from(JSON.stringify({aal:'aal2'})).toString('base64url')+'.test'
 const hdr={cookie:'__Host-bga='+token,'x-workspace-csrf':hash('workspace-csrf:'+token)}
 let state='trial',role='admin',writes=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  const u=new URL(url),p=u.pathname
  if(p.endsWith('/user'))return Response.json({id:'u',factors:[{factor_type:'totp',status:'verified'}]})
  if(p.endsWith('/employee_profiles'))return Response.json([{active:true,role}])
  if(p.endsWith('/organizations'))return Response.json([{id:'co',active:true}])
  if(p.endsWith('/elloling_desk_status'))return Response.json({state})
  assert.ok(p.endsWith('/desk_brand'))
  if(init.method!=='POST')assert.equal(u.searchParams.get('organization_id'),'eq.co')
  if(init.method==='GET')return Response.json(writes?[{}]:[])
  assert.equal(init.method,writes?'PATCH':'POST')
  writes++
  return Response.json([{}])
 })
 const save=(extra={})=>send('save-brand',{company:'Sample',logo:'',...extra},hdr)
 assert.equal((await save()).statusCode,403)
 state='paid';role='technician'
 assert.equal((await save()).statusCode,403)
 role='admin'
 for(const extra of [{organization_id:'x'},{company:' '},{logo:'data:image/svg+xml;base64,AAAA'},{logo:'https://example.org/x'}])assert.equal((await save(extra)).statusCode,400)
 assert.equal((await save()).statusCode,200)
 state='enterprise'
 assert.equal((await save()).statusCode,200)
 assert.equal(writes,2)
})
