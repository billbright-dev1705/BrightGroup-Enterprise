// Only the authenticated workspace administrator can provision staff.
Deno.serve(async (req: Request) => {
 const base=Deno.env.get("SUPABASE_URL")!;
 const publicKey=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}").default;
 const serverKey=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
 const origin="https://brightgroup-tau.vercel.app";
 const reply=(status:number)=>new Response(status===204?null:JSON.stringify({ok:status===201}),{
  status,headers:{"Content-Type":"application/json","Cache-Control":"no-store",
  "Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS"}});
 if(req.headers.has("Origin")&&req.headers.get("Origin")!==origin)return reply(403);
 if(req.method==="OPTIONS")return reply(204);
 if(req.method!=="POST")return reply(405);
 const auth=req.headers.get("authorization");
 if(!auth?.startsWith("Bearer "))return reply(401);
 if(!req.headers.get("content-type")?.startsWith("application/json"))return reply(415);
 if(Number(req.headers.get("content-length"))>4096)return reply(413);
 if(!publicKey?.startsWith("sb_publishable_")||!serverKey?.startsWith("sb_secret_"))return reply(503);
 const scoped={apikey:publicKey,Authorization:auth};
 const privileged={apikey:serverKey,"Content-Type":"application/json"};
 try{
  const r=await fetch(base+"/auth/v1/user",{headers:scoped});
  if(!r.ok)return reply(401);
  const user=await r.json();
  if(!user.id||!user.email_confirmed_at)return reply(401);
  const encoded=auth.split(".")[1]?.replaceAll("-","+").replaceAll("_","/");
  const claims=JSON.parse(atob(encoded));
  if(claims.sub!==user.id||claims.aal!=="aal2"||!user.factors?.some((f:{factor_type:string,status:string})=>
    f.factor_type==="totp"&&f.status==="verified"))return reply(403);
  // The inner join also requires org() to see an active session at AAL2 for this admin.
  const response=await fetch(base+"/rest/v1/employee_profiles?select=organization_id,organizations!inner(id)&active=eq.true&role=eq.admin&id=eq."+encodeURIComponent(user.id),{headers:scoped});
  if(!response.ok)return reply(403);
  const [profile]=await response.json();
  if(!profile?.organization_id)return reply(403);
  const text=await req.text();
  if(text.length>4096)return reply(413);
  const body=JSON.parse(text),{username,full_name,password,role}=body;
  if(Object.keys(body).length!==4||typeof username!=="string"||!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(username)||username==="admin"||
    typeof full_name!=="string"||!full_name.trim()||full_name.length>120||typeof password!=="string"||password.length<14||
    new TextEncoder().encode(password).length>72||!/[a-z]/.test(password)||!/[A-Z]/.test(password)||!/[0-9]/.test(password)||
    !/[^a-zA-Z0-9\s]/.test(password)||!["employee","accounts","technician"].includes(role))return reply(400);
  const created=await fetch(base+"/auth/v1/admin/users",{method:"POST",headers:privileged,
    body:JSON.stringify({email:username+"@employees.brightgroup.invalid",password,email_confirm:true})});
  if(!created.ok)return reply(409);
  const record=await created.json();
  if(!record.id)return reply(502);
  const inserted=await fetch(base+"/rest/v1/employee_profiles",{method:"POST",headers:privileged,
    body:JSON.stringify({id:record.id,organization_id:profile.organization_id,username,full_name:full_name.trim(),role})});
  if(!inserted.ok){
    await fetch(base+"/auth/v1/admin/users/"+encodeURIComponent(record.id),{method:"DELETE",headers:privileged});
    return reply(500);
  }
  return reply(201)
 }catch{return reply(500)}
});