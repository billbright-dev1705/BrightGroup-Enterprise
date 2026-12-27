"use strict";
const cart=new Map(),money=n=>(n/100).toLocaleString("en-IN",{style:"currency",currency:"INR"});
let state,editing=null,pending=null,active,working=false;
const button=(label,fn)=>{const b=el("button",label);b.type="button";b.onclick=fn;return b};
function update(){
 $("cart").replaceChildren();let total=0;
 for(const x of cart.values()){
   const row=el("div",undefined,"line"),qty=el("input");
   qty.type="number";qty.min=1;qty.max=Math.min(x.stock,9999);qty.value=x.qty;
   qty.setAttribute("aria-label","Quantity of "+x.name);
   qty.onchange=()=>{x.qty=Math.max(1,Math.min(+qty.max,Math.floor(+qty.value)||1));update()};
   row.append(el("strong",x.name),qty,el("b",money(x.qty*x.price_paise)),button("Remove",()=>{cart.delete(x.id);update()}));
   $("cart").append(row);total+=x.qty*x.price_paise
 }
 if(!cart.size)$("cart").append(el("p","Choose an item to begin."));
 $("total").textContent=money(total);$("paid").checked=false;$("save").disabled=true;$("result").textContent="";
}
function add(x){
 if(pending||working)return;
 const line=cart.get(x.id)||{...x,qty:0};
 if(line.qty>=Math.min(x.stock,9999)||(!cart.has(x.id)&&cart.size>=100)){$("notice").textContent="Stock or bill limit reached.";return}
 line.qty++;cart.set(x.id,line);$("search").value="";$("notice").textContent="";update();list();$("search").focus()
}
function list(){
 const q=$("search").value.trim().toLowerCase();$("items").replaceChildren();
 const rows=state.items.filter(x=>(x.sku+" "+x.name).toLowerCase().includes(q));
 if(!rows.length)$("items").append(el("p",q?"No matches.":state.admin?"Add your first item under Manage items.":"Ask your administrator to set up the catalogue or check workspace access."));
 for(const x of rows){
   const row=el("div",undefined,"line"),label=el("strong",x.name),addBtn=button("Add",()=>add(x));
   label.append(el("br"),el("small",x.sku+" · "+x.stock+" in stock"));addBtn.disabled=!x.stock;
   row.append(label,el("b",money(x.price_paise)));
   if(state.admin)row.append(button("Edit",()=>{
     if(cart.size){$("notice").textContent="Finish or clear the current bill before editing stock.";return}
     editing=x.id;$("catalog").open=true;const f=$("item").elements;
     f.sku.value=x.sku;f.sku.readOnly=true;f.name.value=x.name;f.price.value=(x.price_paise/100).toFixed(2);f.stock.value=x.stock;f.name.focus()
   }));
   row.append(addBtn);$("items").append(row)
 }
}
function receipt(r){
 $("invoice").hidden=!r.request_id||Date.parse(r.created_at)+45*86400000<=Date.now();
 active=r;$("send").reset();
 $("delivery").textContent=({accepted:"WhatsApp accepted the receipt request. Delivery is not confirmed.",failed:"Receipt saved. WhatsApp declined the message. You can send a draft below.",unknown:"Receipt saved. Check WhatsApp before resending.",duplicate:"Sale already recorded. No additional message was sent."})[r.notification]||"";
 $("send").hidden=r.notification==="accepted";$("receipt-title").textContent=state.name;
 $("lines").replaceChildren(el("p","Receipt #"+r.number+" · "+new Date(r.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST"));
 for(const x of r.lines){const row=el("div",undefined,"line");row.append(el("strong",x.name+" × "+x.qty),el("b",money(x.qty*x.price_paise)));$("lines").append(row)}
 $("lines").append(el("h3","Total "+money(r.total_paise)),el("p","Recorded as "+r.payment_method));
 $("receipt").showModal()
}
async function load(){
 state=await request("counter");$("shop").textContent=state.name+" · Billing";
 $("automatic").hidden=!state.automatic;$("catalog").hidden=!state.admin;$("history").replaceChildren();
 for(const r of state.receipts){
   const row=el("div",undefined,"line");row.append(el("strong","#"+r.number+" · "+new Date(r.created_at).toLocaleDateString("en-IN")),el("b",money(r.total_paise)),button("Receipt",()=>receipt(r)));$("history").append(row)
 }
 if(!state.receipts.length)$("history").append(el("p","No receipts yet."));
 list();$("gate").hidden=true;$("counter").hidden=false
}
$("search").oninput=list;
$("search").onkeydown=e=>{if(e.key==="Enter"){const x=state.items.find(x=>x.sku===$("search").value.trim().toUpperCase());if(x)add(x)}};
$("item").onreset=()=>{editing=null;$("item").elements.sku.readOnly=false};
$("item").onsubmit=async e=>{
 e.preventDefault();if(working||pending||cart.size){$("notice").textContent="Finish the current bill first.";return}
 working=true;const f=e.target.elements;
 try{
  await request("item",{id:editing,sku:f.sku.value.toUpperCase(),name:f.name.value.trim(),price_paise:Math.round(+f.price.value*100),stock:+f.stock.value});
  e.target.reset();$("notice").textContent="Item saved.";$("search").value="";await load()
 }catch(err){$("notice").textContent=err.status===409?"SKU already exists. Edit the existing item.":err.message}
 finally{working=false}
};
$("opt").onchange=()=>{$("destination").hidden=!$("opt").checked;$("recipient").required=$("opt").checked;if(!$("opt").checked)$("recipient").value=""};
$("paid").onchange=()=>{$("save").disabled=!cart.size||!$("paid").checked};
$("method").onchange=()=>{$("paid").checked=false;$("save").disabled=true};
function lock(value){for(const x of document.querySelectorAll("#counter .pair input,#counter .pair select,#counter .pair button:not(#save)")){if(value){x.dataset.disabled=String(x.disabled);x.disabled=true}else{x.disabled=x.dataset.disabled==="true"}}}
$("save").onclick=async()=>{
 if(!cart.size||working||!$("paid").checked)return;
 if(state.automatic&&$("opt").checked&&!$("recipient").reportValidity())return;
 working=true;$("save").disabled=true;
 if(!pending){
   pending={request_id:crypto.randomUUID(),payment_method:$("method").value,lines:[...cart.values()].map(({id,qty,price_paise})=>({id,qty,price_paise}))};if(state.automatic&&$("opt").checked)pending.whatsapp={mobile:$("recipient").value,consent:true};lock(true)
 }
 try{
   const saved=await request("sale",pending);
   pending=null;cart.clear();lock(false);$("opt").checked=false;$("opt").onchange();update();$("save").textContent="Record sale";receipt(saved);
   try{await load()}catch{$("notice").textContent="Sale saved. Refresh before starting another bill."}
 }catch(err){
   if([400,403,409].includes(err.status)){pending=null;lock(false);$("result").textContent="Sale rejected. Refresh to check stock, prices and access."; $("paid").checked=false;$("save").textContent="Record sale"}
   else{$("result").textContent="Could not confirm. Retry this same sale before starting another.";$("save").textContent="Retry same sale";$("save").disabled=false}
 }finally{working=false}
};
$("exit").onclick=async()=>{try{await request("logout")}finally{location.replace("/employees.html")}};
$("invoice").onclick=async()=>{
 try{
   const id=active.request_id;
   const {html}=await request("invoice",{request_id:id});
   const url=URL.createObjectURL(new Blob([html],{type:"text/html;charset=utf-8"}));
   const link=document.createElement("a");
   link.href=url;link.download="Bright-Billing-"+id+".html";link.click();
   setTimeout(()=>URL.revokeObjectURL(url),10000)
 }catch{$("delivery").textContent="Invoice unavailable. Only the cashier can download it for 45 days after checkout."}
};
$("print").onclick=()=>window.print();$("close").onclick=()=>$("receipt").close();
$("receipt").onclose=()=>{$("send").reset();active=null};
$("send").onsubmit=e=>{
 e.preventDefault();if(!$("consent").checked||!active||!e.target.reportValidity())return;
 const text="Thank you for your purchase. Your receipt reference is #"+active.number+". Please contact the shop for a copy.";
 window.open("https://wa.me/91"+$("mobile").value+"?text="+encodeURIComponent(text),"_blank","noopener,noreferrer");
 e.target.reset()
};
update();load().catch(()=>{$("status").textContent="Sign in with an authorized Billing account to continue."});