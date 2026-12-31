import {categories as cats,validPath,workTypes,kinds,conditions} from '../../lib/desk-catalog.mjs'
import {checkout,enabled} from '../../lib/razorpay.mjs'
import {domainRecord,verifyDomain} from '../../lib/desk-domain.mjs'
import {notifyAssignment} from '../../lib/desk-mail.mjs'
import {z} from 'zod'
import {deskContact} from '../../lib/desk-contact.mjs'
import {verifyBot} from '../../lib/bot.mjs'
import {validate} from '../../lib/contracts.mjs'
import {randomUUID} from 'node:crypto'
import {clientIP,hash,limitLogin,requireProof,throttle,audit} from '../../lib/security.mjs'
import {project as root,publicKey as key,config as database,rpc} from '../../lib/database.mjs'

// User JWTs and RLS scope employee data. Privileged RPCs handle counters, confirmed DNS and assignment delivery.
const proofFor=token=>hash("workspace-csrf:"+token)
async function attempts(action,ip,identity){
  const c=database(process.env)
  if(c.matchesDb&&c.db)await limitLogin((method,data)=>rpc(c,method,data),c.db,"staff:"+action,ip,identity)
  else if(process.env.VERCEL_ENV==="production")fail(503)
}
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const strong = p => typeof p==="string" && p.length>=14 && Buffer.byteLength(p)<=72 &&
  /[a-z]/.test(p) && /[A-Z]/.test(p) && /[0-9]/.test(p) && /[^a-zA-Z0-9\s]/.test(p);
const fail = status => {throw Object.assign(Error("Request failed"),{status})};
const check = ok => {if(!ok)fail(400)};
const str = (s,n) => typeof s==="string" && s.trim().length>0 && s.length<=n && !/[\0\u000b]/.test(s);
const shape = (b,fields) => check(b && typeof b==="object" && !Array.isArray(b) && Object.keys(b).sort().join("|")===fields.split(" ").sort().join("|") && !Object.keys(b).some(k=>k.includes("|")));
const statuses=['Ticket Created','Assigned','Diagnosis','Awaiting Approval','In Progress','Awaiting Spare Parts','Awaiting Customer Response','On Hold','Quality Check','Resolved','Closed','Reopened','Cancelled'];const types=['IND','RET','SMB','STP','COR','MFG','AMC'];const priorities=['P1 – Critical','P2 – High','P3 – Medium','P4 – Low'];const modes=['On-site','Remote','Workshop','Pickup and delivery'];const bills=['Chargeable','AMC Covered','Warranty','Complimentary','Quotation Required'];
const ticketFields="id,number,subject,customer,customer_type,phone,email,category,mode,priority,technician,billing,description,status,invoice,cost,revision,asset_id,modified,desk_details,created_at,ticket_internal_notes(entries)";
const receiptFields="number,created_at,lines,payment_method,total_paise";
const itemFields="id,sku,name,price_paise,stock";
function messaging(org){
 const e=process.env;
 if(!org.id||e.WA_ORGANIZATION_ID!==org.id||!e.WA_TOKEN||!/^\d{5,30}$/.test(e.WA_PHONE_ID||"")||
    !/^v\d{1,3}\.0$/.test(e.WA_VERSION||"")||!/^[a-z0-9_]{1,100}$/.test(e.WA_RECEIPT_TEMPLATE||"")||
    !/^[a-z]{2}(_[A-Z]{2})?$/.test(e.WA_LANGUAGE||""))return null;
 return {url:"https://graph.facebook.com/"+e.WA_VERSION+"/"+e.WA_PHONE_ID+"/messages",
   token:e.WA_TOKEN,name:e.WA_RECEIPT_TEMPLATE,language:e.WA_LANGUAGE}
}
// Only the first successful receipt insert may trigger this request. No customer number is persisted.
async function notifyCustomer(config,mobile,number){
 try{
  const response=await fetch(config.url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(4500),
   headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.token},
   body:JSON.stringify({messaging_product:"whatsapp",to:"91"+mobile,type:"template",
    template:{name:config.name,language:{code:config.language},components:[{type:"body",parameters:[{type:"text",text:String(number)}]}]}})});
  if(!response.ok)return "failed";
  const result=await response.json();
  return result.messages?.[0]?.id?"accepted":"unknown"
 }catch{return "unknown"}
}
const auth="/auth/v1/",rest="/rest/v1/";
export default async function handler(req,res){
  const id=randomUUID(),h=req.headers;
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Request-ID",id);
  res.setHeader("Content-Type","application/json; charset=utf-8");
  let action="unknown",cookie=[],proof,actor,record;
  function reply(status,data){
    if(cookie.length)res.setHeader("Set-Cookie",cookie);
    if(proof&&status===200)res.setHeader("X-Workspace-CSRF",proof);
    audit("staff",id,action,status,actor,record);
    res.statusCode=status;res.end(JSON.stringify(data));
  }
  function issue(s){
    proof=s?proofFor(s.refresh_token):undefined;
    cookie=["a","r"].map((k,i)=>{
      const v=s?(i?s.refresh_token:s.access_token):"";
      if(s&&!v)fail(502);
      return "__Host-bg"+k+"="+encodeURIComponent(v)+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+(s?(i?28800:Math.min(900,s.expires_in||900)):0);
    });
  }
  try{
    if(req.method!=="POST")fail(405);
    if(process.env.VERCEL_ENV==="production"&&h.origin!==(process.env.BILLINGSYS_ORIGIN||"https://brightgroup-tau.vercel.app"))fail(403);
    if(!h.host || h.origin!=="https://"+h.host || h["x-workspace"]!=="1" ||
       (h["sec-fetch-site"] && h["sec-fetch-site"]!=="same-origin"))fail(403);
    if(!/^application\/json(?:;|$)/i.test(h["content-type"]||""))fail(415);
    if(Number(h["content-length"])>32768)fail(413);
    let raw=req.body;
    if(raw===undefined){let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>32768)fail(413);chunks.push(chunk)}raw=Buffer.concat(chunks).toString()}
    if(Buffer.isBuffer(raw))raw=raw.toString();
    if(typeof raw==="string"){try{raw=JSON.parse(raw)}catch{fail(400)}}
    if(Buffer.byteLength(JSON.stringify(raw||{}))>32768)fail(413);
    validate('staff',raw);
    if(process.env.VERCEL_ENV==="production"&&!key.startsWith("sb_publishable_"))fail(503);
    const b=raw.data;check(b && typeof b==="object" && !Array.isArray(b));
    const ip=clientIP(req);
    const allowed=["save-brand","desk-code","desk-confirm","desk-register","workspace","save-asset","save-ticket","require-mfa","domain","progress","login","logout","session","verify","password","directory","create","desk-checkout","open-desk","desk","technician","ticket","update","status","counter","item","sale"];
    if(!allowed.includes(raw.action))fail(404);
    action=raw.action;
    if(["session","logout","directory","counter","desk","desk-checkout","open-desk"].includes(action))shape(b,"");
    throttle(ip+":"+action,({"save-brand":12,"desk-register":6,"desk-code":6,"desk-confirm":8,"save-asset":30,"save-ticket":50,"require-mfa":5,domain:8,technician:15,workspace:10,progress:60,login:20,verify:12,password:5,create:15,ticket:40,status:60,update:100,sale:150})[action]||350);
    const cookies=Object.fromEntries((h.cookie||"").split(/; */).filter(x=>x.startsWith("__Host-bg")).map(x=>x.split("=")));
    let token=cookies["__Host-bga"], refresh=cookies["__Host-bgr"];
    if(refresh||token){
      proof=proofFor(refresh||token);
      if(!["desk-code","desk-confirm","desk-register","login","session","directory","desk","counter"].includes(action))requireProof(h["x-workspace-csrf"],proof);
    }
    async function call(path,method="GET",body,bearer=token){
      const r=await fetch(root+path,{method,headers:{apikey:key,...(bearer&&bearer!==key?{Authorization:"Bearer "+bearer}:{}),"Content-Type":"application/json",Prefer:"return=representation"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(9000),redirect:"error"});
      const result=await r.json().catch(()=>null);
      if(!r.ok)fail(r.status===429?429:r.status===401?401:r.status===403?403:r.status===409?409:r.status>=500?502:400);
      return result;
    }
    function use(s){issue(s);token=s.access_token;refresh=s.refresh_token}
    if(["desk-code","desk-register","desk-confirm"].includes(action)){
      const register=action==="desk-register"
      const start=action!=="desk-confirm"
      shape(b,register?"email password":start?"email":b.mode==="signup"?"email code mode":"email code password mode")
      if(register)check(strong(b.password))
      check(z.email().max(254).safeParse(b.email).success)
      const email=b.email.toLowerCase()
      if(start){
        await verifyBot(h['x-human-check'],h.origin,'staff')
        await attempts("login",ip,email)
        try{await call(auth+(register?"signup":"otp")+"?redirect_to="+encodeURIComponent(h.origin+"/desk/login"),"POST",register?{email,password:b.password}:{email,create_user:false},key)}
        catch(e){if(e.status!==400)throw e}
      }else{
        check(typeof b.code==="string"&&/^\d{6,10}$/.test(b.code)&&(b.mode==="signup"||b.mode==="reset"&&strong(b.password)))
        await attempts("verify",ip,email)
        const session=await call(auth+"verify","POST",{email,token:b.code,type:b.mode==="signup"?"signup":"email"},key)
        if(!session?.access_token||!session.user?.email_confirmed_at||session.user.email?.toLowerCase()!==email)fail(403)
        // OTP only authorizes setting a personal password. It never establishes a Desk session.
        try{if(b.mode==="reset")await call(auth+"user","PUT",{password:b.password},session.access_token)}
        finally{await call(auth+"logout?scope=local","POST",{},session.access_token)}
      }
      return reply(200,{ok:true})
    }
    if(action==="login"){
      shape(b,"username password");check(str(b.username,254)&&str(b.password,128));
      const u=b.username.trim().toLowerCase();
      const email=u.includes("@")?u:u==="admin"?"contact.brightgroup@gmail.com":u+"@employees.brightgroup.invalid";
      throttle("user:"+email,8);
      await verifyBot(h['x-human-check'],h.origin,'staff');
      await attempts("login",ip,email);
      use(await call(auth+"token?grant_type=password","POST",{email,password:b.password},key));
    }else if(!token&&refresh){
      try{use(await call(auth+"token?grant_type=refresh_token","POST",{refresh_token:refresh},key))}
      catch(e){if(e.status===400||e.status===401){issue(null);fail(401)}throw e}
    }
    if(action==="logout"){
      issue(null);
      if(token)await call(auth+"logout?scope=local","POST",{});
      return reply(200,{ok:true});
    }
    if(!token)fail(401);
    const user=await call(auth+"user");
    if(!user?.id)fail(401);
    actor=user.id;
    const claims=()=>JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString());
    let [p]=await call(rest+"employee_profiles?select=username,full_name,role,active&id=eq."+user.id);
    if(p?!p.active:(!user.email_confirmed_at||!user.email||user.email.endsWith(".invalid")||!["login","verify","session","workspace"].includes(action))){issue(null);fail(403)}
    const verified=user.factors?.find(f=>f.factor_type==="totp"&&f.status==="verified");
    const methods=claims().amr
    if(Array.isArray(methods)&&!methods.some(m=>m.method==="password")){issue(null);fail(403)}
    const optional=!verified&&user.email_confirmed_at&&Array.isArray(methods)&&
      (await call(rest+"rpc/elloling_desk_policy","POST",{}))===true
    if(!optional&&(claims().aal!=="aal2"||!verified)){
      if(action==="verify"){
        shape(b,"factor code");check(typeof b.factor==="string"&&uuid.test(b.factor)&&typeof b.code==="string"&&/^\d{6}$/.test(b.code));
        throttle("otp:"+user.id,6);
        await attempts("verify",ip,user.id);
        if(!user.factors?.some(f=>f.factor_type==="totp"&&f.id===b.factor)||verified&&verified.id!==b.factor)fail(403);
        const path=auth+"factors/"+b.factor;
        const c=await call(path+"/challenge","POST",{});
        use(await call(path+"/verify","POST",{challenge_id:c.id,code:b.code}));
        if(claims().aal!=="aal2")fail(403);
        const refreshed=await call(auth+"user");
        if(refreshed.id!==user.id||!refreshed.factors?.some(f=>f.id===b.factor&&f.factor_type==="totp"&&f.status==="verified"))fail(403);
      }else if(["login","session"].includes(action)){
        if(verified)return reply(200,{mfa:true,factor:verified.id});
        if(action==="session")return reply(200,{restart:true});
        const f=await call(auth+"factors","POST",{factor_type:"totp",issuer:"Elloling",friendly_name:"Workspace "+randomUUID().slice(0,8)});
        return reply(200,{mfa:true,factor:f.id,secret:f.totp.secret});
      }else fail(403);
    }
    if(!p){
      let args={company:null,invitation:null,starter:null,expected:null}
      if(action==="workspace"){
        if(b.invitation){shape(b,"invitation starter expected");check(typeof b.invitation==="string"&&uuid.test(b.invitation)&&str(b.starter,72)&&typeof b.expected==="string"&&(!b.expected||uuid.test(b.expected)));args={...args,invitation:b.invitation,starter:b.starter,expected:b.expected||null}}
        else{shape(b,"company consent");check(str(b.company,100)&&b.company.trim().length>=2&&b.consent==="yes");args.company=b.company.trim()}
      }
      const joined=await call(rest+"rpc/elloling_desk_entry","POST",args)
      if(joined?.restart)return reply(200,{restart:true})
      if(joined?.setup)return reply(200,joined)
      if(!joined?.joined)fail(403)
      ;[p]=await call(rest+"employee_profiles?select=username,full_name,role,active&id=eq."+user.id)
      if(!p?.active)fail(403)
    }
    const admin=p.role==="admin";
    const [org]=await call(rest+"organizations?select=id,name,plan,lifetime,active,desk_domain,desk_only,desk_mfa");
    if(!org?.active||!org.id)fail(403);
    if(h["x-desk-workspace"]&&h["x-desk-workspace"]!==org.id){issue(null);fail(403)}
    const scope="&organization_id=eq."+encodeURIComponent(org.id);
    const ok=data=>reply(200,data);
    const deskRole=["admin","employee","technician"].includes(p.role);
    async function access(start=false){
      if(!deskRole)return {state:"unavailable"};
      const result=await call(rest+"rpc/elloling_desk_status","POST",{start_trial:start});
      if(!["unavailable","ready","trial","paid","enterprise","locked"].includes(result?.state))fail(503);
      return result;
    }
    if(action==="desk-checkout"){
      if(!admin||!["locked","trial","paid"].includes((await access()).state))fail(403)
      throttle("desk-checkout:"+user.id,10)
      const c=database(process.env)
      return ok(await checkout((name,args)=>rpc(c,name,args),"desk",user.id,org.id))
    }
    if(["login","session","verify","workspace"].includes(action)){
      const plan=await access();
      return ok({...p,workspaceId:org.id,organization:org.name,email:user.email,expiry:claims().exp,
        desk:["ready","trial","paid","enterprise"].includes(plan.state),deskState:plan.state,checkout:admin&&enabled(),
        billing:!org.desk_only&&["admin","employee","accounts"].includes(p.role)});
    }
    if(action==="password"){
      shape(b,"password");check(strong(b.password));
      await call(auth+"user","PUT",{password:b.password});issue(null);await call(auth+"logout?scope=global","POST",{});return ok({ok:true});
    }
    if(org.desk_only&&["create","counter","item","sale"].includes(action))fail(403);
    if(action==="directory"||action==="create"){
      if(!admin)fail(403);
      if(action==="directory")return ok(await call(rest+"employee_profiles?select=username,full_name,role,active"+scope+"&order=created_at.desc"));
      shape(b,"username full_name password role");check(strong(b.password)&&str(b.full_name,120)&&/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(b.username)&&["employee","accounts"].includes(b.role));
      await call("/functions/v1/create-employee","POST",b);return ok({ok:true});
    }
    if(["counter","item","sale"].includes(action)){
      if(!["admin","accounts","employee"].includes(p.role))fail(403);
      const config=messaging(org);
      if(action==="counter"){
        const [items,receipts]=await Promise.all([call(rest+"retail_items?select="+itemFields+scope+"&order=name"),call(rest+"sales_receipts?select="+receiptFields+scope+"&order=created_at.desc&limit=30")]);
        return ok({items,receipts,admin,name:org.name,automatic:!!config});
      }
      if(action==="item"){
        if(!admin)fail(403);
        shape(b,"id sku name price_paise stock");
        check((b.id===null||typeof b.id==="string"&&uuid.test(b.id))&&/^[A-Z0-9_-]{1,48}$/.test(b.sku)&&str(b.name,100)&&Number.isInteger(b.price_paise)&&b.price_paise>0&&b.price_paise<=100000000&&Number.isInteger(b.stock)&&b.stock>=0&&b.stock<=1000000);
        record=b.id;
        const {id,...item}=b;if(id)delete item.sku;
        const rows=await call(rest+"retail_items?select="+itemFields+(id?scope+"&id=eq."+id:""),id?"PATCH":"POST",item);
        if(!rows?.length)fail(403);return ok(rows[0]);
      }
      const wants=Object.hasOwn(b,"whatsapp");
      shape(b,"request_id lines payment_method"+(wants?" whatsapp":""));
      if(wants){
        shape(b.whatsapp,"consent mobile");
        check(config && b.whatsapp.consent===true && typeof b.whatsapp.mobile==="string" && /^[6-9]\d{9}$/.test(b.whatsapp.mobile));
        throttle("wa:"+user.id,60)
      }
      check(typeof b.request_id==="string"&&uuid.test(b.request_id)&&["Cash","UPI","Card"].includes(b.payment_method)&&Array.isArray(b.lines)&&b.lines.length>0&&b.lines.length<=100);
      for(const l of b.lines){shape(l,"id qty price_paise");check(typeof l.id==="string"&&uuid.test(l.id)&&Number.isInteger(l.qty)&&l.qty>0&&l.qty<=9999&&Number.isInteger(l.price_paise)&&l.price_paise>0)}
      if(new Set(b.lines.map(l=>l.id)).size!==b.lines.length)fail(400);
      record=b.request_id;
      const lookup=async()=> (await call(rest+"sales_receipts?select="+receiptFields+scope+"&cashier=eq."+user.id+"&request_id=eq."+b.request_id))[0];
      const match=row=>{
        if(!row||row.payment_method!==b.payment_method||row.lines.length!==b.lines.length||!row.lines.every(x=>b.lines.some(l=>l.id===x.id&&l.qty===x.qty&&l.price_paise===x.price_paise)))fail(409);
        return ok({...row,notification:wants?"duplicate":undefined})
      };
      const prior=await lookup();if(prior)return match(prior);
      try{
        const {whatsapp,...sale}=b;
        const [saved]=await call(rest+"sales_receipts?select="+receiptFields,"POST",{...sale,whatsapp_opt_in:wants});
        if(wants){
          saved.notification=await notifyCustomer(config,whatsapp.mobile,saved.number);
          console.log(JSON.stringify({id,notification:saved.notification}))
        }
        return ok(saved)
      }
      catch(e){if(e.status===409||e.status===400){const prior=await lookup();if(prior)return match(prior)}throw e}
    }
    if(!deskRole)fail(403);
    const deskPlan=await access(action==="open-desk");
    if(deskPlan.state==="locked")fail(402);
    if(!["trial","paid","enterprise"].includes(deskPlan.state))fail(403);
    if(action==="open-desk")return ok(deskPlan);
    const branded=["paid","enterprise"].includes(deskPlan.state)
    const brandPath=rest+"desk_brand?select=company,logo"+scope
    if(action==="save-brand"){
      if(!admin||!branded)fail(403)
      const result=z.strictObject({
        company:z.string().trim().min(2).max(70).regex(/^[^\p{Cc}]*$/u),
        logo:z.string().max(23000).refine(s=>!s||(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(s)&&
          Buffer.from(s.slice(23),'base64').subarray(-2).toString('hex')==='ffd9'))
      }).safeParse(b)
      check(result.success)
      const existing=await call(brandPath)
      const saved=await call(existing.length?brandPath:rest+"desk_brand?select=company",existing.length?"PATCH":"POST",result.data)
      if(saved?.length!==1)fail(409)
      return ok({ok:true})
    }
    if(action==="domain"){
      if(!admin||org.desk_domain)fail(403)
      shape(b,"domain")
      await verifyDomain(b.domain,org.id,user.id)
      return ok({verified:true})
    }
    const assetFields="id,tag,name,kind,state,serial,custodian,location,warranty,revision"
    if(action==="save-asset"){
      if(!admin)fail(403)
      await attempts("ticket",ip,user.id)
      const plain=z.string().trim().max(120).regex(/^[^\p{Cc}]*$/u)
      const result=z.strictObject({id:z.uuid().nullable(),revision:z.int().nonnegative(),
        tag:z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{0,39}$/),
        name:plain.min(1),kind:z.enum(kinds),state:z.enum(conditions),serial:plain.max(100),
        custodian:plain,location:plain,warranty:z.iso.date().nullable()
      }).safeParse(b)
      check(result.success)
      const {id:asset,revision,...fields}=result.data
      check(asset?revision>0:revision===0)
      const path=rest+"desk_assets?select=id"+(asset?"&id=eq."+asset+scope+"&revision=eq."+revision:"")
      const rows=await call(path,asset?"PATCH":"POST",fields)
      if(rows.length!==1)fail(409)
      record=rows[0].id
      return ok({id:record})
    }
    if(action==="desk"){
      async function collect(table,columns,order){
        const rows=[]
        for(;;){
          const page=await call(rest+table+"?select="+columns+scope+"&order="+order+",id.asc&limit=500&offset="+rows.length)
          rows.push(...page)
          if(page.length<500)return rows
        }
      }
      const [brand,tickets,techs,assets]=await Promise.all([branded?call(brandPath):[],
        collect("tickets",ticketFields,"created_at.desc"),collect("technicians",admin?"name,email,phone,user_id":"name","name"),
        collect("desk_assets",assetFields,"tag")])
      return ok({brand:brand[0]||null,branded,assets,required:org.desk_mfa||!org.desk_only,dedicated:org.desk_only,tickets:tickets.map(({ticket_internal_notes:n,...ticket})=>({...ticket,notes:(Array.isArray(n)?n[0]:n)?.entries||[]})),roster:techs.map(x=>x.name),admin,personal:p.role==="technician",...(admin?{team:techs.map(({user_id,...t})=>({...t,joined:!!user_id})),domain:org.desk_domain,record:domainRecord(org.id)}:{})});
    }
    if(action==="technician"){
      if(!admin)fail(403);
      shape(b,"name email phone gmail_approved starter");check(strong(b.starter))
      const {gmail_approved,starter,...input}=b
      const contact=deskContact(input,true),domain=contact.email.split('@')[1]
      check(domain==="gmail.com"?gmail_approved===true:gmail_approved===false&&domain===org.desk_domain)
      await call(rest+"rpc/elloling_desk_invite","POST",{person:contact.name,addr:contact.email,mobile:contact.phone,approved:gmail_approved,starter})
      return ok({ok:true})
    }
    if(!admin&&!["status","progress"].includes(action))fail(403)
    if(action==="progress"){
      shape(b,"id from status note")
      check(typeof b.id==="string"&&uuid.test(b.id)&&statuses.includes(b.from)&&statuses.includes(b.status)&&typeof b.note==="string"&&b.note.length<=1000&&(b.status!==b.from||b.note.trim()))
      record=b.id
      const rows=await call(rest+"tickets?id=eq."+b.id+scope+"&status=eq."+encodeURIComponent(b.from)+"&select=id","PATCH",{
        status:b.status,notes:[{text:p.full_name+" · "+b.from+" → "+b.status+(b.note.trim()?" · "+b.note.trim():"")}]
      })
      if(rows.length!==1)fail(409)
      return ok({ok:true})
    }
    if(action==="require-mfa"){
      if(!admin||!org.desk_only)fail(403)
      shape(b,"required");check(typeof b.required==="boolean")
      await call(rest+"rpc/elloling_change_factor","POST",b)
      return ok({ok:true})
    }
    if(action==="save-ticket"){
      await attempts("ticket",ip,user.id)
      const short=z.string().max(120)
      const schema=z.strictObject({
        asset_id:z.uuid().nullable().optional(),id:z.uuid().nullable(),revision:z.int().nonnegative(),subject:z.string().trim().min(1).max(180),
        customer:short,email:z.string().max(254),phone:short,customer_type:z.enum(types),
        category:z.enum(cats),mode:z.enum(modes),priority:z.enum(priorities),technician:short,
        billing:z.enum(bills),description:z.string().trim().min(1).max(3000),status:z.enum(statuses),
        invoice:z.string().max(80),cost:z.number().min(0).max(99999999),note:z.string().max(1000),
        desk_details:z.strictObject({subcategory:short.optional(),item:short.optional(),due:z.iso.datetime(),type:z.enum(workTypes),group:short,department:short,source:short,
          urgency:short,impact:short,tags:short,resolution:z.string().max(3000),watch:z.boolean(),
          tasks:z.array(z.strictObject({name:z.string().min(1).max(200),done:z.boolean()})).max(60)})
      })
      const parsed=schema.safeParse(b);check(parsed.success)
      const {id:ticketId,revision,note,...body}=parsed.data
      if((ticketId||body.asset_id)&&!admin)fail(403)
      check(validPath(body.category,body.desk_details.subcategory,body.desk_details.item))
      if(["Resolved","Closed"].includes(body.status))check(body.desk_details.resolution.trim()&&!body.desk_details.tasks.some(t=>!t.done))
      const contact=deskContact({customer:body.customer,email:body.email,phone:body.phone})
      const path=rest+"tickets?select=id,number,assignment_id,technician,status,asset_id"+(ticketId?"&id=eq."+ticketId+scope+"&revision=eq."+revision:"")
      const prior=ticketId?(await call(path))[0]:null
      if(ticketId&&!prior)fail(409)
      const changes=[body.status]
      if(prior&&prior.technician!==body.technician)changes.push((prior.technician||'Unassigned')+" → "+(body.technician||'Unassigned'))
      if(prior&&body.asset_id!==undefined&&body.asset_id!==prior.asset_id)changes.push(body.asset_id?'Asset linked':'Asset removed')
      const notes=ticketId?[{text:[p.full_name,...changes].join(' · ').slice(0,290)+(note.trim()?" · "+note.trim():"")}]:[]
      const [row]=await call(path,ticketId?"PATCH":"POST",{...body,...contact,notes})
      if(!row)fail(409)
      record=row.id
      return ok({number:row.number,notification:prior?.assignment_id!==row.assignment_id?await notifyAssignment(row.assignment_id,org.id):undefined})
    }
    if(action==="ticket"){
      await attempts("ticket",ip,user.id);
      const contact=deskContact({customer:b.customer,phone:b.phone,email:b.email});
      shape({...b,...contact},"subject customer customer_type phone email category mode priority technician billing description");
      check(str(b.subject,180)&&str(b.description,3000)&&types.includes(b.customer_type)&&cats.includes(b.category)&&modes.includes(b.mode)&&priorities.includes(b.priority)&&bills.includes(b.billing)&&typeof b.technician==="string"&&b.technician.length<=120);
      const [created]=await call(rest+"tickets?select=id,number,assignment_id","POST",{...b,...contact,status:b.technician?"Assigned":"Ticket Created",notes:[]});
      record=created.id;return ok({ok:true,number:created.number,notification:await notifyAssignment(created.assignment_id,org.id)});
    }
    if(action==="status"){
      shape(b,"id from status")
      check(typeof b.id==="string"&&uuid.test(b.id)&&statuses.includes(b.from)&&statuses.includes(b.status)&&b.from!==b.status)
      record=b.id
      const path=rest+"tickets?id=eq."+b.id+scope+"&status=eq."+encodeURIComponent(b.from)+(b.status==="Assigned"?"&technician=not.eq.":"")
      const changed=await call(path+"&select=id","PATCH",{
        status:b.status,notes:[{text:p.username+" · "+b.from+" → "+b.status}]
      })
      if(changed.length!==1)fail(409)
      return ok({ok:true})
    }
    shape(b,"id status priority technician billing invoice cost note");
    check(typeof b.id==="string"&&uuid.test(b.id)&&statuses.includes(b.status)&&priorities.includes(b.priority)&&bills.includes(b.billing)&&typeof b.technician==="string"&&b.technician.length<=120&&typeof b.invoice==="string"&&b.invoice.length<=80&&typeof b.cost==="number"&&b.cost>=0&&b.cost<=99999999&&typeof b.note==="string"&&b.note.length<=1000);
    record=b.id;
    const path=rest+"tickets?id=eq."+b.id+scope;
    const [t]=await call(path+"&select=status,technician,assignment_id");
    if(!t)fail(403);
    const {id:ticketId,note,...props}=b;
    const notes=[{text:p.username+" · "+(note||t.status+" → "+b.status)}];
    if(t.technician!==b.technician)await attempts("ticket",ip,user.id)
    const guard=t.assignment_id?"&assignment_id=eq."+t.assignment_id:"&assignment_id=is.null"
    const rows=await call(path+guard+"&select=id,assignment_id","PATCH",{...props,notes});if(!rows.length)fail(409);
    return ok({ok:true,notification:rows[0].assignment_id!==t.assignment_id?await notifyAssignment(rows[0].assignment_id,org.id):undefined});
  }catch(e){
    if(e.status===401)issue(null);
    return reply(e.status||503,{error:"Request could not be completed.",id});
  }
}