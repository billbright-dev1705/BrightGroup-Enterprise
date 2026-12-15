// Deploy with JWT verification enabled. Service role stays in Edge Function environment.
import { createClient } from "npm:@supabase/supabase-js@2";
const origin = Deno.env.get("ENTERPRISE_ORIGIN");
Deno.serve(async req=>{
 const cors={"Access-Control-Allow-Origin":origin||"null","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
 const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
 if(!origin || req.headers.get("Origin")!==origin) return reply({error:"Origin not allowed"},403);
 if(req.method==="OPTIONS") return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST") return reply({error:"Method not allowed"},405);
 try{
 const token=req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return reply({error:"Authentication required"},401);
 const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await admin.auth.getUser(token);
 if(authError||!user)return reply({error:"Authentication required"},401);
 const {data:profile,error:roleError}=await admin.from("employee_profiles").select("role,active").eq("id",user.id).single();
 if(roleError||profile?.role!=="admin"||!profile.active)return reply({error:"Administrator access required"},403);
 const body=await req.json();
 const username=String(body.username||"").trim().toLowerCase(), full_name=String(body.full_name||"").trim(), password=String(body.password||""), role=String(body.role||"");
 if(!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(username)||username==="admin"||!full_name||full_name.length>120||password.length<12||password.length>72||!["employee","technician","accounts","hr"].includes(role))return reply({error:"Invalid employee details (password must be 12–72 characters)."},400);
 const {data,error}=await admin.auth.admin.createUser({email:username+"@employees.brightgroup.invalid",password,email_confirm:true});
 if(error||!data.user)return reply({error:"Could not create account. Username may already be taken."},409);
 const {error:insertError}=await admin.from("employee_profiles").insert({id:data.user.id,username,full_name,role});
 if(insertError){await admin.auth.admin.deleteUser(data.user.id);return reply({error:"Could not save profile"},500);}
 return reply({username,full_name,role},201);
 }catch{return reply({error:"Request failed"},500);}
});
