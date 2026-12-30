"use strict";
const statuses=['Ticket Created','Assigned','Diagnosis','Awaiting Approval','In Progress','Awaiting Spare Parts','Awaiting Customer Response','On Hold','Quality Check','Resolved','Closed','Reopened','Cancelled'];const cats=['HW – Hardware','SW – Software','NW – Networking','PR – Printer','DR – Data recovery','DM – Data migration','CL – Cloud','OS – OS installation','RM – Remote','PM – Preventive maintenance','IN – Installation','WA – Warranty'];const types=['IND','RET','SMB','STP','COR','MFG','AMC'];const priorities=['P1 – Critical','P2 – High','P3 – Medium','P4 – Low'];const modes=['On-site','Remote','Workshop','Pickup and delivery'];const bills=['Chargeable','AMC Covered','Warranty','Complimentary','Quotation Required'];
let quick="",saving=false,feedback=""
const sections={
 Open:t=>active(t),
 Unassigned:t=>active(t)&&!t.technician,
 Critical:t=>active(t)&&t.priority===priorities[0],
 Resolved:t=>t.status==="Resolved",
 Closed:t=>t.status==="Closed"
}
const tone=value=>value.startsWith("P1")||value==="Reopened"?"rose":
 ["Assigned","Diagnosis","Ticket Created"].includes(value)||value.startsWith("P3")?"violet":
 ["Resolved","Closed"].includes(value)||value.startsWith("P4")?"mint":
 value==="Cancelled"?"gray":"amber"
const badge=value=>el("span",value,"tag "+tone(value))
function shortStatus(t){
 const select=el("select",undefined,"statePicker "+tone(t.status))
 select.setAttribute("aria-label","Status for "+t.number)
 for(const status of statuses){
   const option=new Option(status,status)
   if(status==="Assigned"&&!t.technician)option.disabled=true
   select.append(option)
 }
 select.value=t.status
 select.disabled=saving
 select.onchange=async()=>{
   const status=select.value
   select.value=t.status
   if(saving||status===t.status)return
   if(["Cancelled","Closed"].includes(status)&&!confirm("Set "+t.number+" to "+status+"?"))return
   saving=true
   const notice=$("deskNotice")
   notice.textContent="Updating "+t.number+"…"
   select.disabled=true
   try{
     await request("status",{id:t.id,from:t.status,status})
     t.status=status
     feedback=t.number+" · "+status
   }catch(e){
     feedback=e.status===409?"The ticket changed. Review the latest status.":"Update failed. Check your connection and try again."
   }
   try{({tickets,roster,admin,team=[],domain="",record="",personal=false}=await request("desk"))}catch{feedback+=" Refresh the page to sync the queue."}
   saving=false
   if(!selected&&["Dashboard","Tickets","My tickets"].includes(page))render()
 }
 return select
}
let personal=false,team=[],domain="",record=""
let tickets=[],roster=[],admin=false,page="Dashboard",selected=null,statusFilter="",priorityFilter="",tech="";
const active=t=>!["Resolved","Closed","Cancelled"].includes(t.status);
const requester=t=>t.customer||t.email||t.phone||"Unknown"
const contactLine=t=>[t.customer,t.email,t.phone].filter(Boolean).join(" · ")
const button=(text,fn,cls)=>{const b=el("button",text,cls);b.type="button";b.onclick=fn;return b};
const field=(title,key,options,value="",required=false)=>{
 const l=el("label",undefined,"field"),i=el(options?"select":key==="note"||key==="description"?"textarea":"input");
 i.name=key;i.autocomplete="off";i.required=required;i.maxLength=({note:1000,description:3000,subject:180,invoice:80})[key]||120;
 if(options)for(const v of options)i.append(new Option(v||"Unassigned",v));
 if(key==="phone"){i.type="tel";i.maxLength=22;i.placeholder="10 digits or +country code"}
 if(key==="email"){i.type="email";i.maxLength=254;i.placeholder="name@company.com"}
 if(key==="cost"){i.type="number";i.min=0;i.max=99999999;i.step=".01"}
 i.value=value||options?.[0]||"";l.append(el("span",title),i);return l
};
function validPhone(value,optional=false){
 return optional&&!value||/^(?:[0-9]{10}|\+[1-9][0-9]{7,14})$/.test(String(value).replace(/[ ()-]/g,""))
}
function save(form,label,action,build,done){
 const b=el("button",label,"primary");b.type="submit";form.append(b);
 form.onsubmit=async e=>{
  e.preventDefault();b.disabled=true;
  try{
    const result=await request(action,build(Object.fromEntries(new FormData(form))))
    done?.(result)
    try{await load()}catch{feedback="Saved. Refresh the page to see the latest information.";render()}
  }
  catch(e){
   const error=form.querySelector(".formError")
   const message=action==="technician"&&e.status===409?"That technician name or email already exists.":e.status?e.message:"Unable to save. Check your connection."
   if(error)error.textContent=message
   else alert(message)
  }
  finally{b.disabled=false}
 }
}
function navigate(p,view=""){quick=view;feedback="";page=p;selected=null;statusFilter=priorityFilter=tech=$("search").value="";render()}
const mailStatus=r=>r.notification==="accepted"?" · Assignment email accepted by Gmail.":r.notification==="pending"?" · Email pending. Share the Desk sign-in link.":r.notification?" · Email not confirmed. Contact the technician directly.":""
let subscription,canPay=false
function settings(v){
 if(admin){
  const f=el("form",undefined,"panel teamPanel")
  if(subscription?.state!=="enterprise"){
   const panel=el("section",undefined,"panel teamPanel")
   panel.append(el("h2","Bright Desk · ₹499 per month"),el("p","One month per payment. Remaining time carries over. No automatic renewal."))
   if(subscription?.until)panel.append(el("p","Access through "+new Date(subscription.until).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})))
   const note=el("p",canPay?"Refresh after payment to check your access.":"Online payments are temporarily paused. Contact Elloling for help with access.")
   if(canPay){
    const pay=el("button","Pay ₹499 with Razorpay")
    pay.type="button"
    pay.onclick=async()=>{
     pay.disabled=true
     try{const result=await request("desk-checkout");if(!result.url)throw Error();location.assign(result.url)}
     catch{note.textContent="Checkout unavailable. Please try again shortly.";pay.disabled=false}
    }
    panel.append(pay)
   }
   panel.append(note);v.append(panel)
  }
  f.append(el("h2","Workspace domain"))
  if(domain)f.append(el("p","Company email addresses must end in @"+domain+". Gmail addresses require individual approval."))
  else{
   const input=field("Company domain","domain",null,"",true)
   input.querySelector("input").placeholder="company.in"
   f.append(el("p","Add a TXT record at your DNS provider. Use _brightdesk as the host and the value below. Then enter the domain without www or https. Once verified it cannot be changed here."),
    el("code",record),input,el("p","DNS changes can take time. If verification fails, check the record and try again later.","guide"))
   save(f,"Verify domain","domain",b=>({domain:b.domain.trim().toLowerCase()}),()=>{feedback="Company domain verified."})
  }
  v.append(f)
 }
 const a=el("a","Account settings");a.href="/employees.html";v.append(a)
}
function teamForm(v){
 const f=el("form",undefined,"panel teamPanel"),grid=el("div",undefined,"staffFields")
 const email=field("Work email","email",null,"",true),phone=field("Phone","phone",null,"",true)
 grid.append(field("Technician name","name",null,"",true),phone,email)
 const approval=el("label",undefined,"approval"),checkbox=el("input")
 checkbox.type="checkbox";approval.hidden=true;approval.append(checkbox,el("span","I approve this Gmail address for our workspace."))
 const err=el("p",undefined,"formError");err.setAttribute("role","alert")
 const address=email.querySelector("input")
 address.oninput=()=>{approval.hidden=!address.value.trim().toLowerCase().endsWith("@gmail.com");checkbox.checked=false;err.textContent=""}
 f.append(el("h2","Add a technician"),el("p",domain?"Use @"+domain+" or approve a Gmail address.":"Verify your domain in Settings to use company addresses. You can approve individual Gmail addresses now."),grid,approval,err)
 save(f,"Add technician","technician",b=>({...b,email:b.email.trim(),gmail_approved:checkbox.checked}),()=>{feedback="Technician added. Share the login link and ask them to accept your invitation."})
 const submit=f.onsubmit
 f.onsubmit=e=>{
   e.preventDefault()
   const suffix=address.value.trim().toLowerCase().split("@")[1]
   if(!validPhone(phone.querySelector("input").value)){err.textContent="Enter 10 digits or include the country code.";return}
   if(suffix==="gmail.com"?!checkbox.checked:!domain||domain!==suffix){
     err.textContent=suffix==="gmail.com"?"Confirm Gmail approval to continue.":"Enter a matching company address or an approved Gmail address.";return
   }
   err.textContent=""
   return submit(e)
 }
 const link=location.origin+"/desk/login"
 const copy=button("Copy login link",async()=>{try{await navigator.clipboard.writeText(link);copy.textContent="Link copied"}catch{err.textContent=link}})
 f.append(copy,el("p","Technicians sign in with the same address, verify their authenticator and select your team. Assignment emails link to this page.","guide"))
 v.append(f)
 for(const t of team){
   const row=el("div",undefined,"person")
   row.append(el("strong",t.name),el("span",[t.email,t.phone].filter(Boolean).join(" · ")),el("span",t.joined?"Joined":"Invited","tag "+(t.joined?"mint":"violet")),
    button(tickets.filter(x=>active(x)&&x.technician===t.name).length+" open",()=>{navigate("Tickets","Open");tech=t.name;render()}))
   v.append(row)
 }
}
async function load(){({tickets,roster,admin,team=[],domain="",record="",personal=false}=await request("desk"));render()}
function render(){
 const v=$("view");v.replaceChildren()
 $("new").hidden=personal
 const menu=personal?["My tickets"]:["Dashboard","Tickets","Customers","Technicians","Reports","Settings"]
 if(personal)page="My tickets"
 $("nav").replaceChildren(...menu.map(p=>button(p,()=>navigate(p),p===page?"active":"")));
 const notice=el("div",feedback,"deskNotice");notice.id="deskNotice";notice.setAttribute("role","status");v.append(notice);
 const current=tickets.find(t=>t.id===selected);if(current)return detail(current);
 v.append(el("h1",page),el("p",(personal?"Assigned to you · ":"Service management · ")+tickets.length+" tickets","sub"));
 if(page==="Dashboard"||page==="Reports"){
  const cards=el("div",undefined,"cards");
  for(const [label,predicate] of Object.entries(sections)){
   const c=button(label,()=>navigate("Tickets",label),"card")
   c.append(el("strong",tickets.filter(predicate).length));cards.append(c)
  }
  v.append(cards)
 }
 if(page==="Reports"){for(const s of statuses)v.append(el("p",s+" · "+tickets.filter(t=>t.status===s).length));return}
 if(page==="Settings")return settings(v)
 if(page==="Customers"){for(const name of new Set(tickets.map(requester)))v.append(el("p",name+" · "+tickets.filter(t=>requester(t)===name).length+" tickets"));return}
 if(page==="Technicians"){
  if(admin)return teamForm(v)
  for(const name of roster)v.append(button(name+" · "+tickets.filter(t=>active(t)&&t.technician===name).length+" open",()=>{page="Tickets";tech=name;render()}));
  if(!roster.length)v.append(el("p","No technicians assigned."));return
 }
 const head=el("div",undefined,"queueHead")
 head.append(el("h2","Service queue"),el("span",tickets.filter(t=>["Resolved","Closed"].includes(t.status)).length+" of "+tickets.length+" resolved or closed"))
 v.append(head)
 const tools=el("div",undefined,"toolbar");
 function filter(title,list,val,fn){const s=el("select");s.setAttribute("aria-label",title);s.append(new Option(title,""));for(const x of list)s.append(new Option(x,x));s.value=val;s.onchange=()=>{fn(s.value);render()};tools.append(s)}
 filter("All tickets",Object.keys(sections),quick,x=>{quick=x;statusFilter=priorityFilter=tech=""})
 filter("All statuses",statuses,statusFilter,x=>statusFilter=x);filter("All priorities",priorities,priorityFilter,x=>priorityFilter=x);if(!personal)filter("All technicians",roster,tech,x=>tech=x);
 const q=$("search").value.toLowerCase();
 const rows=tickets.filter(t=>(!quick||sections[quick](t))&&(!statusFilter||t.status===statusFilter)&&(!priorityFilter||priorityFilter===t.priority)&&(!tech||tech===t.technician)&&[t.number,t.subject,t.customer,t.phone,t.email,t.technician].join(" ").toLowerCase().includes(q));
 tools.append(button("Refresh",async()=>{try{await load()}catch{notice.textContent="Unable to refresh. Check your connection."}}),button("Clear",()=>navigate(page)),button("Export CSV",()=>exportTickets(rows)));v.append(tools);
 v.append(el("p",rows.length+" matching · Select a subject for details or change a status in the queue.","guide"));
 if(!rows.length){v.append(el("p",tickets.length?"No matching tickets. Clear filters to see all requests.":personal?"No tickets are assigned to you yet.":"Choose New ticket to log your first service request.","panel"));return}
 const wrap=el("div",undefined,"scroll"),table=el("table"),tr=el("tr");
 for(const h of ["Ticket","Customer","Status","Priority","Technician"])tr.append(el("th",h));table.append(tr);
 for(const t of rows){
   const row=el("tr"),summary=el("td")
   summary.append(el("small",t.number+" · "+new Date(t.created_at).toLocaleDateString("en-IN")),button(t.subject,()=>{selected=t.id;feedback="";render()},"subject"))
   row.append(summary)
   for(const [label,value] of [["Customer",el("span",requester(t))],["Status",shortStatus(t)],["Priority",badge(t.priority)],["Technician",el("span",t.technician||"Unassigned")]]){
     const cell=el("td");cell.dataset.label=label;cell.append(value);row.append(cell)
   }
   table.append(row)
 }
 wrap.append(table);v.append(wrap)
}
function exportTickets(rows){
 const keys=["number","subject","customer","status","priority","technician"];
 const csv=[keys.join(","),...rows.map(t=>keys.map(k=>'"'+String(k==="customer"?requester(t):t[k]||"").replace(/^\s*[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"').join(","))].join("\r\n");
 const a=el("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="desk-tickets.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function detail(t){
 const c=el("div",undefined,"layout"),p=el("div",undefined,"panel"),f=el("form",undefined,"panel");
 $("view").append(button("← Back",()=>{selected=null;render()}),el("h1",t.subject),el("p",t.number+" · "+contactLine(t)+" · "+t.category,"sub"),c);
 p.append(badge(t.status),badge(t.priority),el("h3","Issue","s0"),el("p",t.description,"s3"),el("h3","Private activity","s0"));
 if(!t.notes.length)p.append(el("p","No staff updates yet. Add an internal note to record the next step.","guide"))
 for(const n of t.notes.slice().reverse())p.append(el("div",new Date(n.at).toLocaleString("en-IN")+" · "+n.text,"note"));
 if(personal){
   f.append(field("Status","status",statuses,t.status),field("Internal note","note"))
   f.elements.namedItem("note").placeholder="Record the diagnosis or fix"
   save(f,"Save progress","progress",b=>({...b,id:t.id,from:t.status}),()=>{feedback="Progress saved for "+t.number})
   c.append(p,f);return
 }
 f.append(field("Status","status",statuses,t.status),field("Priority","priority",priorities,t.priority),field("Technician","technician",["",...roster],t.technician),field("Billing type","billing",bills,t.billing),field("Invoice reference","invoice",null,t.invoice),field("Estimated cost (₹)","cost",null,String(t.cost)),field("Internal note","note"));
 const assigned=f.elements.namedItem("technician")
 assigned.onchange=()=>{if(assigned.value&&f.elements.namedItem("status").value==="Ticket Created")f.elements.namedItem("status").value="Assigned"}
 const picker=f.elements.namedItem("status")
 picker.onchange=()=>{picker.className=tone(picker.value)}
 picker.onchange()
 f.elements.namedItem("note").placeholder="What did you check, fix or hand over?"
 save(f,"Save changes","update",b=>({...b,cost:Number(b.cost),id:t.id,status:b.technician&&b.status===statuses[0]?"Assigned":!b.technician&&b.status==="Assigned"?statuses[0]:b.status}),r=>{feedback="Changes saved for "+t.number+mailStatus(r)});c.append(p,f)
}
$("new").onclick=()=>{
 const m=$("modal"),f=el("form"),g=el("div",undefined,"grid");
 const contacts=el("fieldset",undefined,"requester")
 contacts.append(el("legend","Customer · enter at least one"))
 const who=el("div",undefined,"contactInputs")
 who.append(field("Name","customer"),field("Phone","phone"),field("Email","email"))
 contacts.append(who)
 const subject=field("What needs fixing?","subject",null,"",true)
 subject.querySelector("input").placeholder="For example, printer won’t feed paper"
 const priority=el("fieldset",undefined,"priorities")
 priority.append(el("legend","Priority"))
 const options=el("div",undefined,"priorityOptions")
 for(const [i,value] of priorities.entries()){
   const label=el("label",undefined,tone(value)),radio=el("input")
   radio.type="radio";radio.name="priority";radio.value=value;radio.checked=i===2
   label.append(radio,el("strong","P"+(i+1)),el("span",value.split(" – ")[1]))
   options.append(label)
 }
 priority.append(options)
 const extra=el("details",undefined,"extra")
 for(const [title,k,opts] of [["Customer type","customer_type",types],["Category","category",cats],["Mode","mode",modes],["Billing type","billing",bills]])g.append(field(title,k,opts))
 extra.append(el("summary","Service details · type, category, mode and billing"),g)
 const err=el("p",undefined,"formError")
 err.setAttribute("role","alert")
 f.append(contacts,subject,priority,field("Assign technician","technician",["",...roster]),field("Description (optional)","description"),extra,err,button("Cancel",()=>m.close()))
 save(f,"Create ticket","ticket",b=>({...b,description:b.description.trim()||b.subject}),result=>{
   m.close();navigate("Tickets");feedback="Ticket "+result.number+" created."+mailStatus(result)
 })
 const submit=f.onsubmit
 f.onsubmit=e=>{
   e.preventDefault()
   const data=new FormData(f)
   if(!["customer","phone","email"].some(key=>String(data.get(key)||"").trim())){
     err.textContent="Enter a customer name, phone number or email."
     f.elements.namedItem("customer").focus();return
   }
   if(!validPhone(data.get("phone"),true)){err.textContent="Enter a 10-digit phone number or include the country code.";return}
   err.textContent=""
   return submit(e)
 }
 const title=el("h1","New ticket")
 title.id="ticketTitle";m.setAttribute("aria-labelledby",title.id)
 m.replaceChildren(title,f);m.showModal()
};
$("search").oninput=()=>{feedback="";page="Tickets";selected=null;render()};
$("account").onclick=async()=>{try{await request("logout")}finally{location.replace("/desk/login")}};
async function openDesk(){
 const session=await request("session")
 if(!session.desk){location.replace("/desk/login");return}
 const plan=await request("open-desk")
 subscription=plan;canPay=session.checkout===true
 if(plan.until){
   const remaining=Date.parse(plan.until)-Date.parse(plan.serverTime)
   if(remaining>0&&remaining<2147483000)setTimeout(()=>location.replace("/desk/login"),remaining+100)
 }
 document.querySelector("header span").textContent=session.organization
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