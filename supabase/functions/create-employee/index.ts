import { createClient } from "npm:@supabase/supabase-js@2.49.4";
Deno.serve(async req=>{
 const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
 const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{const token=req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];if(!token)return reply({error:"Authentication required"},401);
 const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await admin.auth.getUser(token);if(error||!user)return reply({error:"Authentication required"},401);
 const {data:profile}=await admin.from("employee_profiles").select("role,active,organization_id,organizations!inner(active)").eq("id",user.id).single();
 if(!profile?.active||profile.role!=="admin"||!(profile.organizations as unknown as {active:boolean})?.active)return reply({error:"Administrator access required"},403);
 const body=await req.json(),username=String(body.username||"").trim().toLowerCase(),full_name=String(body.full_name||"").trim(),password=String(body.password||""),role=String(body.role||"");
 if(!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(username)||username==="admin"||!full_name||full_name.length>120||password.length<12||new TextEncoder().encode(password).length>72||!["employee","technician","accounts","hr"].includes(role))return reply({error:"Invalid employee details"},400);
 const {data,error:createError}=await admin.auth.admin.createUser({email:username+"@employees.brightgroup.invalid",password,email_confirm:true});
 if(createError||!data.user)return reply({error:"Account creation failed; username may be taken"},409);
 const {error:insertError}=await admin.from("employee_profiles").insert({id:data.user.id,organization_id:profile.organization_id,username,full_name,role});
 if(insertError){await admin.auth.admin.deleteUser(data.user.id);return reply({error:"Profile creation failed"},500);}
 return reply({username,full_name,role},201);
 }catch{return reply({error:"Request failed"},500)}
});