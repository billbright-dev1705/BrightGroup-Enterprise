import {useState,type FormEvent} from 'react'
import {ArrowRight,Check,CircleCheck,Phone} from 'lucide-react'

export function Enterprise({billing=false}:{billing?:boolean}){
 const product=billing?'Bright Billing':'Bright Desk'
 const [status,set]=useState('idle')
 const busy=status==='busy'
 async function submit(event:FormEvent<HTMLFormElement>){
   event.preventDefault()
   if(busy)return
   const form=event.currentTarget, fields=new FormData(form)
   const value=(k:string)=>String(fields.get(k)||'').trim()
   const body={name:value('first')+' '+value('last'),company:value('company'),job:value('job'),
    region:value('region'),product,email:value('email'),phone:value('phone'),
    people:Number(value('people')),website:value('website'),consent:fields.has('consent')}
   set('busy')
   try{
     const response=await fetch('/api/enquiry',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},
       body:JSON.stringify(body),signal:AbortSignal.timeout(22000)})
     const data=await response.json()
     if(response.ok&&data.ok===true){form.reset();set(data.confirmed?'sent':'received')}
     else set(response.status===400?'invalid':response.status===429?'limit':'error')
   }catch{set('error')}
 }
 const benefits=billing?['Plan your stores, registers and staff access','Walk through inventory, checkout and receipts','Discuss training and rollout costs']:
 ['Set priorities and route tickets to technicians','Choose who can see customer information','Discuss onboarding, team size and pricing']
 return <section id="enterprise" className="callback"><div className="wrap callbackGrid">
  <div className="salesIntro"><strong>{product} Enterprise</strong>
   <h2>Speak with a customer relations officer.</h2>
   <p>Tell us about your business. Our sales team will call you during business hours to discuss your setup and a custom quote.</p>
   <ul>{benefits.map(line=><li key={line}><Check size={20}/>{line}</li>)}</ul>
   <a href="tel:+917305792178"><Phone size={17}/> +91 73057 92178</a>
   <a href="mailto:contact@elloling.com">contact@elloling.com</a>
  </div>
  <div className="callbackCard">
  {['sent','received'].includes(status)?<div role="status"><CircleCheck size={36}/><h3>We received your request.</h3>
   <p>Our agent will call you during business hours.</p><p>{status==='sent'?'Check your inbox for a confirmation email.':'Email confirmation is unavailable. You don’t need to submit again.'}</p></div>:
  <form onSubmit={submit} method="post">
   <h3>Request a sales call</h3><p>For {product} Enterprise teams of up to 9,000 people.</p>
   <div className="salesFields">
    <label>First name<input name="first" autoComplete="given-name" maxLength={49} required/></label>
    <label>Last name<input name="last" autoComplete="family-name" maxLength={49} required/></label>
    <label>Job title<input name="job" autoComplete="organization-title" maxLength={80} required/></label>
    <label>Company<input name="company" autoComplete="organization" maxLength={120} required/></label>
    <label>Team size<input name="people" type="number" min="1" max="9000" placeholder="1–9,000" required/></label>
    <label>Country or region<input name="region" autoComplete="country-name" defaultValue="India" maxLength={65} required/></label>
    <label>Company email<input type="email" name="email" autoComplete="email" required maxLength={254}/></label>
    <label>Phone number<input type="tel" name="phone" autoComplete="tel" placeholder="+91 00000 00000" maxLength={24} required/></label>
   </div>
   <input hidden tabIndex={-1} name="website" autoComplete="off"/>
   <label className="salesConsent"><input required type="checkbox" name="consent"/><span>I agree to a call and email from Elloling about this request. <a href="/privacy" target="_blank" rel="noopener">Privacy notice</a></span></label>
   {status==='invalid'&&<p role="alert">Check both names, company details, phone number and team size.</p>}
   {status==='limit'&&<p role="alert">Please wait a few minutes before trying again.</p>}
   {status==='error'&&<p role="alert">We couldn’t confirm delivery. Call +91 73057 92178 for assistance.</p>}
   <button type="submit" disabled={busy}>{busy?'Sending…':'Request a call'} <ArrowRight size={18}/></button>
  </form>}
  </div>
 </div></section>
}
