"use strict";
try {sessionStorage.removeItem("bright.enterprise.session.v1")}catch{}
let workspaceProof=""
async function request(action,data={}){
 let security
 try{if(["login","desk-code","desk-register"].includes(action))security=window.verifySignIn?.()}
 catch(e){throw Object.assign(e,{humanCheck:true})}
 const response=await fetch("/api/v1/workspace",{method:"POST",cache:"no-store",credentials:"same-origin",
   headers:{...security,"Content-Type":"application/json","X-Workspace":"1",...(/^\/desk\/login/.test(location.pathname)&&location.search&&new URLSearchParams(location.search).get("workspace")?{"X-Desk-Workspace":new URLSearchParams(location.search).get("workspace")}:{}),...(workspaceProof?{"X-Workspace-CSRF":workspaceProof}:{})},body:JSON.stringify({action,data})});
 if(!response.ok){
   const path=location.pathname;
   if(response.status===402 && /^(?:\/desk\/|\/apps\/amc\/)/.test(path))location.replace('/desk/login');
   if(response.status===401 && !path.startsWith("/employees") && !/^\/desk\/login(?:\.html|\/)?$/.test(path)){
     location.replace(/^\/desk(?:\/|$)/.test(path)?"/desk/login":"/employees.html");
   }
   throw Object.assign(Error(response.status===429?"Too many requests. Wait up to 15 minutes.":response.status===403?"Access unavailable. Check your workspace permissions.":"Action failed. Check the details and try again."),{status:response.status});
 }
 workspaceProof=response.headers.get("X-Workspace-CSRF")||""
 return response.json()
}
function el(tag,value,cls){
 const n=document.createElement(tag);
 if(value!==undefined)n.textContent=value;
 if(cls)n.className=cls;
 return n
}
const $=id=>document.getElementById(id);
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});