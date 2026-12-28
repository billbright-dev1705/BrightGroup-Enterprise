import {useEffect,useRef,useState,type FormEvent} from 'react'
import {ArrowUpRight,ArrowRight,X,CircleCheck,Users} from 'lucide-react'

export function Enterprise(){
 const dialog=useRef<HTMLDialogElement>(null)
 const [status,set]=useState<'idle'|'busy'|'sent'|'invalid'|'limit'|'error'>('idle')
 const [online,ready]=useState(false)
 useEffect(()=>{ready(!!document.querySelector('meta[name="enterprise-relay"]'))},[])
 const busy=status==='busy'
 async function submit(event:FormEvent<HTMLFormElement>){
   event.preventDefault()
   if(busy)return
   const form=event.currentTarget
   const data=new FormData(form)
   const body={name:String(data.get('name')).trim(),phone:String(data.get('phone')).trim(),
    email:String(data.get('email')).trim(),people:Number(data.get('people')),website:data.get('website'),consent:data.has('consent')}
   if(!/^[\p{L}\p{M} .’'-]{2,100}$/u.test(body.name)||!/^\+?\d{7,15}$/.test(body.phone.replace(/[ ()-]/g,''))){
     set('invalid');return
   }
   if(!online){
     const lines=['I would like a Bright Desk Enterprise quote.','','Full name • '+body.name,'Company email • '+body.email,
       'Phone • '+body.phone,'Team size • '+body.people,'','Please contact me about this enquiry.']
     set('idle')
     location.href='mailto:contact@elloling.com?subject=Bright%20Desk%20Enterprise%20enquiry&body='+encodeURIComponent(lines.join('\r\n'))
     return
   }
   set('busy')
   try{
     const response=await fetch('/api/enquiry',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},
       body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})
     if(response.ok&&(await response.json()).ok===true){form.reset();set('sent')}
     else set(response.status===400?'invalid':response.status===429?'limit':'error')
   }catch{set('error')}
 }
 return <>
  <button type="button" aria-haspopup="dialog" className="btn lime enterpriseOpen" onClick={()=>dialog.current?.showModal()}>
    Enquire about Enterprise <ArrowUpRight/>
  </button>
  <dialog ref={dialog} aria-labelledby="enterprise-heading" className="enterpriseDialog"
    onClose={()=>{if(status==='sent')set('idle')}}>
   <button type="button" aria-label="Close enquiry" className="closeEnquiry" onClick={()=>dialog.current?.close()}><X size={20}/></button>
   <div className="enterpriseLabel"><Users size={18}/> Bright Desk Enterprise</div>
   <h2 id="enterprise-heading">{status==='sent'?'Enquiry received':'Tell us about your team'}</h2>
   {status==='sent'?<div role="status"><p><CircleCheck size={19}/> Thank you. Elloling will contact you about setup and pricing.</p>
     <button className="btn" onClick={()=>dialog.current?.close()}>Done</button></div>:
    <form method="post" onSubmit={submit}>
     <p>We’ll use these details to discuss your requirements and prepare a quote.</p>
     <label>Full name<input name="name" autoComplete="name" required minLength={2} maxLength={100} placeholder="Your name"/></label>
     <label>Company email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@company.com"/></label>
     <div className="teamFields">
      <label>Contact number<input name="phone" type="tel" autoComplete="tel" required minLength={7} maxLength={24} placeholder="+91 98765 43210"/></label>
      <label>People in your team<input name="people" type="number" inputMode="numeric" min={1} max={9000} required step={1} placeholder="1 to 9,000"/></label>
     </div>
     <input type="text" hidden aria-hidden="true" tabIndex={-1} name="website" autoComplete="off"/>
     <label className="agreeEnquiry"><input type="checkbox" name="consent" required/><span>I agree to Elloling contacting me about this enquiry. <a href="/privacy" target="_blank" rel="noopener">Privacy notice</a></span></label>
     {status==='invalid'&&<p role="alert">Check your name, company email, phone number (7–15 digits) and team size (1–9,000).</p>}
     {status==='limit'&&<p role="alert">Too many attempts. Please wait a few minutes or call 7305792178.</p>}
     {status==='error'&&<p role="alert">We couldn’t confirm delivery. Call <a href="tel:+917305792178">7305792178</a> or email <a href="mailto:contact@elloling.com">contact@elloling.com</a>.</p>}
     {!online&&<p className="enquiryHint">Your email app will open with a draft for contact@elloling.com. Review it and press Send there.</p>}
     <button className="btn" disabled={busy}>{busy?'Sending…':online?'Send enquiry':'Open email draft'}<ArrowRight size={18}/></button>
    </form>}
  </dialog>
 </>
}
