import {test} from "node:test";
import assert from "node:assert/strict";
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
 const stub="test."+Buffer.from(JSON.stringify({aal:"aal1",exp:1})).toString("base64url")+".example";
 let role="employee";
 t.mock.method(globalThis,"fetch",async url=>{
  const path=new URL(url).pathname;
  const data={"/auth/v1/token":{access_token:stub,refresh_token:"fake",expires_in:3600},"/auth/v1/user":{id:"user1"},"/rest/v1/employee_profiles":[{role,active:true}],"/rest/v1/organizations":[{name:"Mock",plan:"pro",active:true}],"/auth/v1/factors":{id:"example",totp:{secret:"mock"}}};
  assert.ok(Object.hasOwn(data,path));return Response.json(data[path])
 });
 const login=await send("login",{username:"staff",password:"fake"});
 assert.equal(login.statusCode,200);assert.equal(login.body.access_token,undefined);
 for(const cookie of login.headers["Set-Cookie"])assert.match(cookie,/HttpOnly; Secure; SameSite=Strict/);
 const cookie="__Host-bga="+stub;
 assert.equal((await send("directory",{},{cookie})).statusCode,403);
 assert.equal((await send("sale",{amount:5},{cookie})).statusCode,400);
 role="technician";assert.equal((await send("counter",{},{cookie})).statusCode,403);
 role="admin";assert.equal((await send("desk",{},{cookie})).statusCode,403);
 assert.equal((await send("login",{username:"admin",password:"fake"})).body.mfa,true);
});