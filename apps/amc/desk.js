"use strict";
const statuses=['Ticket Created','Assigned','Diagnosis','Awaiting Approval','In Progress','Awaiting Spare Parts','Awaiting Customer Response','On Hold','Quality Check','Resolved','Closed','Reopened','Cancelled'];const cats=['HW – Hardware','SW – Software','NW – Networking','PR – Printer','DR – Data recovery','DM – Data migration','CL – Cloud','OS – OS installation','RM – Remote','PM – Preventive maintenance','IN – Installation','WA – Warranty'];const types=['IND','RET','SMB','STP','COR','MFG','AMC'];const priorities=['P1 – Critical','P2 – High','P3 – Medium','P4 – Low'];const modes=['On-site','Remote','Workshop','Pickup and delivery'];const bills=['Chargeable','AMC Covered','Warranty','Complimentary','Quotation Required'];
let tickets=[],roster=[],admin=false,page="Dashboard",selected=null,statusFilter="",priorityFilter="",tech="";
const active=t=>!["Resolved","Closed","Cancelled"].includes(t.status);
const button=(text,fn,cls)=>{const b=el("button",text,cls);b.type="button";b.onclick=fn;return b};
const field=(title,key,options,value="",required=false)=>{
 const l=el("label",undefined,"field"),i=el(options?"select":key==="note"||key==="description"?"textarea":"input");
 i.name=key;i.autocomplete="off";i.required=required;i.maxLength=({note:1000,description:3000,subject:180,invoice:80})[key]||120;
 if(options)for(const v of options)i.append(new Option(v||"Unassigned",v));
 if(key==="phone"){i.type="tel";i.pattern="[0-9]{10}";i.maxLength=10}
 if(key==="cost"){i.type="number";i.min=0;i.max=99999999;i.step=".01"}
 i.value=value||options?.[0]||"";l.append(el("span",title),i);return l
};
function save(form,label,action,build,done){
 const b=el("button",label,"primary");b.type="submit";form.append(b);
 form.onsubmit=async e=>{
  e.preventDefault();b.disabled=true;
  try{await request(action,build(Object.fromEntries(new FormData(form))));done?.();await load()}
  catch(e){alert(e.status?e.message:"Unable to save. Check your connection.")}
  finally{b.disabled=false}
 }
}
function navigate(p){page=p;selected=null;statusFilter=priorityFilter=tech=$("search").value="";render()}
async function load(){({tickets,roster,admin}=await request("desk"));render()}
function render(){
 const v=$("view");v.replaceChildren();$("nav").replaceChildren(...["Dashboard","Tickets","Customers","Technicians","Reports","Settings"].map(p=>button(p,()=>navigate(p),p===page?"active":"")));
 const current=tickets.find(t=>t.id===selected);if(current)return detail(current);
 v.append(el("h1",page),el("p","Service management · "+tickets.length+" tickets","sub"));
 if(page==="Dashboard"||page==="Reports"){
  const cards=el("div",undefined,"cards");
  for(const [label,n] of [["Open",tickets.filter(active).length],["Unassigned",tickets.filter(t=>active(t)&&!t.technician).length],["Critical",tickets.filter(t=>active(t)&&t.priority===priorities[0]).length],["Resolved",tickets.filter(t=>t.status==="Resolved").length]]){
   const c=el("div",label,"card");c.append(el("strong",n));cards.append(c)
  }
  v.append(cards)
 }
 if(page==="Reports"){for(const s of statuses)v.append(el("p",s+" · "+tickets.filter(t=>t.status===s).length));return}
 if(page==="Settings"){const a=el("a","Account settings");a.href="/employees.html";v.append(a);return}
 if(page==="Customers"){for(const name of new Set(tickets.map(t=>t.customer)))v.append(el("p",name+" · "+tickets.filter(t=>t.customer===name).length+" tickets"));return}
 if(page==="Technicians"){
  if(admin){const f=el("form",undefined,"panel");f.append(field("Technician name","name",null,"",true));save(f,"Add technician","technician",b=>b);v.append(f)}
  for(const name of roster)v.append(button(name+" · "+tickets.filter(t=>active(t)&&t.technician===name).length+" open",()=>{page="Tickets";tech=name;render()}));
  if(!roster.length)v.append(el("p","No technicians assigned."));return
 }
 const tools=el("div",undefined,"toolbar");
 function filter(title,list,val,fn){const s=el("select");s.setAttribute("aria-label",title);s.append(new Option(title,""));for(const x of list)s.append(new Option(x,x));s.value=val;s.onchange=()=>{fn(s.value);render()};tools.append(s)}
 filter("All statuses",statuses,statusFilter,x=>statusFilter=x);filter("All priorities",priorities,priorityFilter,x=>priorityFilter=x);filter("All technicians",roster,tech,x=>tech=x);
 const q=$("search").value.toLowerCase();
 const rows=tickets.filter(t=>(!statusFilter||t.status===statusFilter)&&(!priorityFilter||priorityFilter===t.priority)&&(!tech||tech===t.technician)&&[t.number,t.subject,t.customer].join(" ").toLowerCase().includes(q));
 tools.append(button("Export CSV",()=>exportTickets(rows)));v.append(tools);
 if(!rows.length){v.append(el("p","No matching tickets.","panel"));return}
 const wrap=el("div",undefined,"scroll"),table=el("table"),tr=el("tr");
 for(const h of ["Ticket","Customer","Status","Priority","Technician"])tr.append(el("th",h));table.append(tr);
 for(const t of rows){const r=el("tr"),td=el("td");td.append(button(t.number+" · "+t.subject,()=>{selected=t.id;render()}));r.append(td);for(const x of [t.customer,t.status,t.priority,t.technician||"Unassigned"])r.append(el("td",x));table.append(r)}
 wrap.append(table);v.append(wrap)
}
function exportTickets(rows){
 const keys=["number","subject","customer","status","priority","technician"];
 const csv=[keys.join(","),...rows.map(t=>keys.map(k=>'"'+String(t[k]||"").replace(/^\s*[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"').join(","))].join("\r\n");
 const a=el("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="desk-tickets.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function detail(t){
 const c=el("div",undefined,"layout"),p=el("div",undefined,"panel"),f=el("form",undefined,"panel");
 $("view").append(button("← Back",()=>{selected=null;render()}),el("h1",t.subject),el("p",t.number+" · "+t.customer+" · "+t.phone+" · "+t.category,"sub"),c);
 p.append(el("h3","Issue"),el("p",t.description,"s3"),el("h3","Activity","s0"));
 for(const n of t.notes)p.append(el("div",new Date(n.at).toLocaleString("en-IN")+" · "+n.text,"note"));
 f.append(field("Status","status",statuses,t.status),field("Priority","priority",priorities,t.priority),field("Technician","technician",["",...roster],t.technician),field("Billing type","billing",bills,t.billing),field("Invoice reference","invoice",null,t.invoice),field("Estimated cost (₹)","cost",null,String(t.cost)),field("Internal note","note"));
 save(f,"Save changes","update",b=>({...b,cost:Number(b.cost),id:t.id,status:b.technician&&b.status===statuses[0]?"Assigned":!b.technician&&b.status==="Assigned"?statuses[0]:b.status}));c.append(p,f)
}
$("new").onclick=()=>{
 const m=$("modal"),f=el("form"),g=el("div",undefined,"grid");
 for(const [title,k,opts,val] of [["Customer","customer"],["Customer type","customer_type",types],["Phone (10 digits)","phone"],["Subject","subject"],["Category","category",cats],["Mode","mode",modes],["Priority","priority",priorities,priorities[2]],["Technician","technician",["",...roster]],["Billing type","billing",bills]])g.append(field(title,k,opts,val,k!=="technician"));
 f.append(g,field("Description","description",null,"",true),button("Cancel",()=>m.close()));
 save(f,"Create ticket","ticket",b=>b,()=>{m.close();navigate("Tickets")});m.replaceChildren(el("h1","New service ticket"),f);m.showModal()
};
$("search").oninput=()=>{page="Tickets";selected=null;render()};
$("account").onclick=async()=>{try{await request("logout")}finally{location.replace("/desk/login")}};
async function openDesk(){
 const session=await request("session")
 if(!session.desk){location.replace("/desk/login");return}
 const plan=await request("open-desk")
 if(plan.until){
   const remaining=Date.parse(plan.until)-Date.parse(plan.serverTime)
   if(remaining>0&&remaining<2147483000)setTimeout(()=>location.replace("/desk/login"),remaining+100)
 }
 await load()
 $("mode").textContent=plan.state==="enterprise"?"Enterprise":plan.state==="trial"?
   "Trial until "+new Date(plan.until).toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:"Asia/Kolkata"}):"Subscription"
 document.body.hidden=false
}
openDesk().catch(e=>{
 if(e.status===401)return;
 document.body.hidden=false;$("new").disabled=$("search").disabled=true;$("view").textContent="Desk access requires an authorized staff account.";
 $("account").textContent="Sign in";$("account").onclick=()=>location.replace("/desk/login")
});