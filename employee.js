"use strict";
let factor;
function message(s){($("signed").hidden?$("message"):$("account-message")).textContent=s}
function reset(){
 $("login-shell").hidden=false;$("signed").hidden=true;$("login").hidden=false;$("verify").hidden=true;
 $("secret").textContent="";$("verify").reset();$("login").reset();$("back").click()
}
async function display(p){
 if(p.restart){reset();return}
 if(p.mfa){
   factor=p.factor;$("verify").hidden=false;$("login").hidden=true;
   $("instruction").textContent=p.secret?"Add this setup key to your authenticator app. Choose a time-based code. Keep the key private.":"Enter the current code from your authenticator.";
   $("secret").textContent=p.secret||"";$("verify").elements.code.focus();return
 }
 $("secret").textContent="";$("verify").reset();$("login-shell").hidden=true;$("signed").hidden=false;
 for(const [id,v] of Object.entries({"profile-name":p.full_name,"profile-user":p.username,"full-name":p.full_name,"profile-username":p.username,organization:p.organization,role:p.role,plan:[p.desk?"Desk":"",p.billing?"Billing":""].filter(Boolean).join(" · "),"profile-email":p.email,avatar:p.full_name.slice(0,1).toUpperCase(),expiry:"Session token expires "+new Date(p.expiry*1000).toLocaleTimeString()}))$(id).textContent=v;
 $("admin-panel").hidden=p.role!=="admin";
 if(p.role==="admin"){
   const rows=await request("directory");
   if(location.hash==="#staff")document.querySelector('[data-section="groups"]').click();
   $("employees").replaceChildren(...rows.map(row=>{
     const tr=el("tr"),cell=el("td")
     for(const v of [row.username,row.full_name,row.role])tr.append(el("td",v))
     if(row.role==="admin")cell.textContent="Administrator"
     else{
       const remove=el("button","Remove","text-button")
       remove.type="button";remove.setAttribute("aria-label","Remove "+row.username)
       remove.onclick=async()=>{
         if(!confirm("Remove "+row.username+" from "+p.organization+"? This ends their staff access to this organization, including Desk and Billing. Existing records will remain."))return
         remove.disabled=true
         try{
           await request("revoke",{id:row.id})
           tr.remove();message("Staff access removed.")
         }catch{remove.disabled=false;message("Unable to remove staff access. Refresh and check your administrator permissions.")}
       }
       cell.append(remove)
     }
     tr.append(cell);return tr
   }))
 }
}
function next(){if(!$("username").reportValidity())return;$("password-row").hidden=false;$("password").disabled=false;$("next").hidden=true;$("signin").hidden=false;$("back").hidden=false;$("username").readOnly=true;$("password").focus()}$("next").addEventListener("click",next);$("back").addEventListener("click",()=>{$("password-row").hidden=true;$("password").disabled=true;$("password").value="";$("next").hidden=false;$("signin").hidden=true;$("back").hidden=true;$("username").readOnly=false;$("username").focus()});
function listen(id,fn){
 const f=$(id);
 f.onsubmit=async e=>{
  e.preventDefault();message("");
  if(id==="login"&&$("password").disabled)return next();
  const data=Object.fromEntries(new FormData(f));
  const btn=f.querySelector('button:not([type="button"])');btn.disabled=true;
  try{await fn(data)}catch(e){message(e.status===429?e.message:id==="login"||id==="verify"?"Unable to sign in. Check your details or contact your administrator.":"Request unsuccessful. Check access and password requirements.")}
  finally{btn.disabled=false;for(const x of f.querySelectorAll('[type="password"],[name="code"]'))x.value=""}
 }
}
listen("login",async d=>display(await request("login",d)));
listen("verify",async d=>display(await request("verify",{factor,...d})));
listen("change",async d=>{await request("password",d);location.replace("/employees.html")});
listen("create",async d=>{await request("create",d);$("create").reset();await display(await request("session"));message("Staff account created.")});
$("logout").onclick=$("cancel").onclick=async()=>{try{await request("logout")}finally{location.replace("/employees.html")}};
for(const b of document.querySelectorAll("[data-section]"))b.addEventListener("click",()=>{for(const x of document.querySelectorAll("[data-section]"))x.removeAttribute("aria-current");b.setAttribute("aria-current","page");for(const p of document.querySelectorAll("[data-panel]"))p.hidden=p.dataset.panel!==b.dataset.section;$("section-title").textContent=b.textContent.trim().slice(1).trim();$("account-message").textContent=""});const toggle=$("launcher-toggle"),launcher=$("launcher");toggle.addEventListener("click",()=>{launcher.hidden=!launcher.hidden;toggle.setAttribute("aria-expanded",String(!launcher.hidden));if(!launcher.hidden)$("app-search").focus()});document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!launcher.hidden){launcher.hidden=true;toggle.setAttribute("aria-expanded","false");toggle.focus()}});$("app-search").addEventListener("input",()=>{const q=$("app-search").value.trim().toLowerCase();for(const a of launcher.querySelectorAll("[data-app]"))a.hidden=!a.dataset.app.toLowerCase().includes(q)});
request("session").then(display).catch(e=>{if(e.status!==401)message("Workspace unavailable. Try signing in again.")});