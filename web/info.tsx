import {ArrowUpRight,Mail,Phone,MessageCircle} from 'lucide-react'
export const enquiries='https://wa.me/917305792178?text=Hello%20Elloling%2C%20I%20would%20like%20a%20product%20demo.'
const mail=<a href="mailto:contact@elloling.com">contact@elloling.com</a>

export function Contact(){
 return <article className="wrap infoPage"><div className="infoIntro">
  <small>ELLOLING · CONTACT</small>
  <h1>Let’s talk about your business.</h1>
  <p>Tell us what you sell or how you handle support. We can walk you through a sale, set up a Desk trial or discuss Enterprise pricing.</p>
  <a className="btn" href={enquiries} rel="noreferrer"><MessageCircle/> Chat on WhatsApp <ArrowUpRight/></a>
 </div><div className="reach mint"><h2>Get in touch</h2>
  <div><Phone/> <a href="tel:+917305792178">7305792178</a></div><div><Mail/> {mail}</div>
  <p>For account help, share only your product and a short description. Keep passwords, verification codes, bank details and customer records private.</p>
  <a className="textLink" href="/faq">Browse common questions <ArrowUpRight/></a>
 </div></article>
}
const answers=[
 ['Can I try Bright Billing before I subscribe?','Yes. Start a seven-day trial with Google or verified email. You can also practise checkout in a demo with fictional products.','/brightbilling','Explore Bright Billing'],
 ['What happens after seven days?','An unpaid trial locks. Billing Plus costs ₹399 monthly. Eligible never-paid Billing accounts are scheduled for deletion ten days after lock unless payment is under review. Desk Subscription costs ₹499 monthly and has its own trial. Enterprise is exempt from the Desk trial lock.','/brightdesk#pricing','See Desk plans'],
 ['How do I join a Desk team?','Ask your admin for the workspace link and a temporary password. Confirm your invited email, sign in and enter the temporary password to join. Set up an authenticator if prompted. Adding staff does not restart the trial.','/contact','Contact sales'],
 ['How do I renew my plan?','Use the plan screen to pay for one month through Razorpay. Access updates after Razorpay confirms payment. At your counter, verify customer payments separately before recording a sale.','/brightbilling#pricing','Check Billing pricing'],
 ['Does Bright Billing issue GST tax invoices?','It currently provides non-GST receipts. You can print a receipt or save it as a PDF.','/blog/pos-billing-software-first-sale','Practise a first sale'],
 ['Where do I report a security issue?','Contact Elloling with the product name, the approximate time and a description. Leave out personal records and credentials.','/security','Read our incident plan']
]
export function FAQ(){
 return <article className="wrap policy block faqPage"><h1>Frequently asked questions</h1>
 {answers.map(([q,a,path,label])=><details key={q}><summary>{q}</summary><p>{a}</p>
 <a className="textLink" href={path}>{label} <ArrowUpRight/></a></details>)}</article>
}
export function Privacy(){
 return <article className="wrap block policy"><h1>Privacy notice</h1><p>Elloling · 28 December 2026</p>
 <h2>When you visit or contact us</h2><p>We use Vercel for hosting and web analytics. Public page views and product enquiry clicks help us understand demand. Choosing WhatsApp opens a service operated by Meta. You decide whether to send a message. We use your enquiry and contact details to reply. Formspree processes Enterprise enquiries, including your name, role, company, email, phone number, region and team size, and forwards them to Elloling. We use your email to confirm your callback request.</p>
 <h2>When you use a workspace</h2><p>We use account details and sign-in events to verify your identity, prevent abuse and manage access. Supabase provides authentication and database services. Google sign-in is optional for Billing. When a security check appears, Cloudflare processes browser and network signals to help prevent automated abuse. Your business decides what customer, product, order or support details to record. Authorized staff can access records within their assigned workspace and role.</p>
 <p>Razorpay processes subscription payments. We keep payment identifiers, amounts and confirmation dates to manage access. Do not send passwords, UPI PINs, full card details or private medical information in tickets or messages.</p>
 <h2>Retention and service providers</h2><p>Eligible never-paid Billing trials are scheduled for removal ten days after lock. Pending payment review pauses that cleanup. Desk trial expiry locks the workspace. We may retain records needed for accounting, security or legal duties. Hosting and database providers may process data outside India.</p>
 <h2>Requests and complaints</h2><p>To request access, correction, erasure, withdrawal of consent or a review of a complaint, email {mail}. Include your product and organization. We may ask you to verify your identity. For records held by a shop or service provider, contact that business first.</p>
 <p><a href="/security">Report an incident</a> · <a href="/help.html#terms">Terms and refunds</a></p></article>
}
export function Security(){
 return <article className="wrap block policy incident"><h1>Incident response plan</h1>
 <p>Elloling · Bright Billing and Bright Desk · 28 December 2026</p>
 <p>Report a suspected incident to {mail} or call <a href="tel:+917305792178">7305792178</a>. Share the time, product and symptoms. Leave out customer data and credentials.</p>
 <h2>First response</h2><p>Akash Bill Bright leads the response. Record the first notice time in IST, affected systems and decisions. Preserve original logs and isolate affected services. The technical lead revokes exposed keys and sessions, limits access and redeploys verified code.</p>
 <h2>Reporting and customer contact</h2><p>The incident lead assesses the applicable CERT-In directions immediately. For covered incidents, file the initial report within six hours of noticing the incident or being notified. Use incident@cert-in.org.in and follow up with confirmed findings. Keep a record of the submission.</p>
 <p>The support lead coordinates with affected businesses and counsel. Inform affected people through verified channels about the impact, protective actions and next update. Assess additional notification duties without delaying the initial report.</p>
 <h2>Recovery</h2><p>The technical lead checks access boundaries, restores into isolation when necessary and validates record counts and integrity before reopening. Keep required logs securely in India for a rolling 180 days. The incident lead documents causes, assigns fixes and verifies each one before closure.</p>
 <p><a href="https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf">CERT-In directions</a> · <a href="/privacy">Privacy notice</a></p></article>
}
