import {Enterprise} from './enterprise'
import {Contact,FAQ,Privacy,Security,enquiries} from './info'
import {useState, useRef, useEffect} from 'react'
import {ArrowRight, ArrowUpRight, ArrowLeft, Menu, X, ChevronDown, ReceiptText, Headset, Barcode, Package, Printer, TicketCheck, Users, ListChecks, Plus, Minus, Store, CircleCheck} from 'lucide-react'
import {industries} from '../lib/industries.mjs'
import {Counter, money, Photo, products} from './pos'

import {guides} from './guides'
import {Blog, Article, ReadingList, BillingQuestions} from './blog'
export {guides}

const articles = Object.fromEntries(guides.map(g=>[g.slug,['articles/'+g.slug+'.html',g.title,g.description]])) as Record<typeof guides[number]['slug'],string[]>
export const pages = {
  ...articles,
  faq:['faq.html','Bright Billing and Desk FAQ','Learn how the seven-day trials, paid plans, receipts, staff logins and Razorpay checkout work.'],
  contact:['contact.html','Contact Elloling for sales and support','Contact Elloling by phone, email or WhatsApp to request a Bright Billing or Desk demo, arrange support or discuss Enterprise.'],
  privacy:['privacy.html','Elloling privacy notice','Learn how Elloling handles account, business, payment and enquiry data and how to make a privacy request.'],
  security:['security.html','Report a security incident to Elloling','How to report a security issue affecting Bright Billing or Bright Desk and how the team responds.'],
  blog:['blog.html','Retail POS, inventory and service ticket blog','Explore practical guides for Indian shops and service teams. Compare POS software, set up inventory, practise a sale and track repairs.'],
  home:['index.html','Billing software and help desk for small businesses in India','Explore Bright Billing for retail POS and stock management, and Bright Desk for repair tickets. Try the demos and find the right workspace for your team.'],
  billing:['brightbilling.html','Bright Billing – Retail POS billing software in India','Find items by SKU, track inventory and print non-GST receipts with Bright Billing. Try the point of sale free for 7 days. Plus starts at ₹399 monthly.'],
  desk:['brightdesk.html','Bright Desk – IT ticketing and asset management software','Track IT support tickets, assign technicians and link devices to repair history. Try the Bright Desk demo or start a seven-day workspace trial in India.'],
  demo:['apps/billing/index.html','Try Bright Billing','Test a sample checkout with fictional products.'],
  help:['help.html','Help and policies','Account access, privacy, cancellations and support for Elloling.']
}
export type PageId = keyof typeof pages
const demo='/apps/billing/', login='/employees.html', email='contact@elloling.com'
function Brand(){
  return <a className="brand" href="/"><img src="/assets/elloling-el.svg" width="38" height="38" alt=""/><img className="brandName" width="119" height="18" src="/assets/elloling-wordmark.svg" alt="Elloling"/></a>
}
function LoginMenu(){
  const menu=useRef<HTMLDetailsElement>(null)
  useEffect(()=>{
    function outside(e:Event){
      if(menu.current?.open&&!menu.current.contains(e.target as Node))menu.current.open=false
    }
    function escape(e:KeyboardEvent){
      if(menu.current?.open&&e.key==='Escape'){
        menu.current.open=false
        menu.current.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('focusin',outside)
    document.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('focusin',outside)
      document.removeEventListener('keydown',escape)
    }
  },[])
  return <details className="loginMenu" ref={menu}>
    <summary>Log in <ChevronDown size={15}/></summary>
    <div><a href="/billingsys/email"><ReceiptText/>Bright Billing</a>
    <a href="/desk/login"><Headset/>Bright Desk</a></div>
  </details>
}
function Header({page}:{page:PageId}){
  const [open,set]=useState(false)
  const toggle=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    function escape(e:KeyboardEvent){if(open && e.key==='Escape'){set(false);toggle.current?.focus()}}
    document.addEventListener('keydown',escape)
    return ()=>document.removeEventListener('keydown',escape)
  },[open])
  return <header><div className="wrap top">
    <Brand/>
    <button className="hamburger" aria-controls="links" aria-expanded={open} aria-label="Navigation" ref={toggle} onClick={()=>set(!open)}>{open?<X/>:<Menu/>}</button>
    <nav className={open?'open':''} id="links" aria-label="Main" onClick={()=>set(false)}>
      <a href="/brightbilling" aria-current={page==='billing'?'page':undefined}>Billing</a>
      <a href="/brightdesk" aria-current={page==='desk'?'page':undefined}>Desk</a>
      <a href={page==='home'||page==='billing'||page==='desk'?'#pricing':'/brightbilling#pricing'}>Pricing</a>
      <a href="/blog" aria-current={page==='blog'?'page':undefined}>Blog</a>
      <a href="/contact" aria-current={page==='contact'?'page':undefined}>Contact</a>
    </nav>
    <div className="right">{page==='billing'?<><a href="/billingsys/email">Log in</a><a className="btn white" href="/billingsys/create">Sign up</a></>:
      page==='desk'?<><a href="/desk/login">Desk login</a><a className="btn white" href="/desk/preview">Try demo</a></>:<LoginMenu/>}</div>
  </div></header>
}
function Footer(){
  return <footer><div className="wrap"><Brand/><div className="footLinks">
    <a href="/brightbilling">Billing</a><a href="/brightdesk">Desk</a><a href="/blog">Blog</a><a href="/privacy">Privacy</a>
    <a href="/help.html#terms">Terms &amp; refunds</a><a href="/help.html">Help</a><a href="/faq">FAQ</a><a href="/security">Security</a><a href="/contact">Contact us</a><a href={enquiries} rel="noreferrer">WhatsApp</a>
  </div></div><small>© 2026 Elloling</small></footer>
}
function Home(){
  return <>
    <section className="photoHero">
      <img className="backdrop" src="/assets/merchant-shop.webp" alt="A business owner checking an order beside packed merchandise" fetchPriority="high"/>
      <div className="wrap heroText"><h1>Every sale.<br/>Every service call<span>.</span></h1>
      <p>Retail billing software and a help desk for Indian businesses. Check stock, print receipts and follow every repair from call to pickup.</p>
      <div className="actions"><a className="btn lime" href="/brightbilling"><ReceiptText/> Bright Billing</a><a className="btn deskButton" href="/brightdesk"><Headset/> Bright Desk</a></div></div>
      <a className="scroll" href="#products" aria-label="Explore products"><ChevronDown/></a>
    </section>
    <section className="wrap block" id="products">
      <h2>Choose your workspace.</h2>
      <div className="pair">
        <article><div className="stage mint"><Register/></div><h3>Bright Billing</h3><p>Scan a product, check the total and print a receipt while the customer is still at the counter.</p><a className="textLink" href="/brightbilling">Explore Billing <ArrowRight/></a><a className="productLogin" href="/billingsys/email">Billing login</a></article>
        <article><div className="stage lavender"><Queue/></div><h3>Bright Desk</h3><p>Turn support requests into tickets. See who’s handling each issue and follow the repair through to completion.</p><a className="textLink" href="/brightdesk">Explore Desk <ArrowRight/></a><a className="productLogin" href="/desk/login">Desk login</a></article>
      </div>
    </section>
  </>
}

function Industries(){
  const [index,set]=useState(0)
  const [name,field,example,detail]=industries[index]
  return <section className="wrap industry" id="industries"><div>
    <h2>What do you sell?</h2><p>Choose your business type to see how a sale works.</p>
    <div className="filters">{industries.map(([title],i)=><button key={title} aria-pressed={i===index} onClick={()=>set(i)}>{title}</button>)}</div></div>
    <article aria-live="polite"><div className="label"><Store/>{name}</div><h3>{detail}</h3><p><b>{field}</b><br/>{example}</p>
      <a className="textLink" href={'/admin/preview?industry='+encodeURIComponent(name)+'#point-of-sale'}>Try this counter <ArrowRight/></a></article>
  </section>
}
function Register(){
  const [qty,set]=useState(2)
  return <div className="device"><div className="screen">
    <div className="screenTop"><Store size={18}/> Market Studio <span>Sample POS</span></div>
    <div className="registerBody"><div className="tiles">{products.slice(0,6).map((p,i)=><div key={i}><Photo id={i}/>{p.name}</div>)}</div>
    <div className="order"><strong>Current sale</strong>
      <div>Journal <b>{money(qty*9000)}</b></div>
      <div className="step"><button aria-label="One fewer journal" disabled={qty===1} onClick={()=>set(qty-1)}><Minus/></button>{qty}<button aria-label="One more journal" disabled={qty===10} onClick={()=>set(qty+1)}><Plus/></button></div>
      <div>Tote bag <b>₹120</b></div><div className="sum" aria-live="polite">Total <b>{money(qty*9000+12000)}</b></div>
      <a href={demo+'?quantity='+qty}>Try checkout <ArrowRight size={15}/></a>
    </div></div>
  </div></div>
}
const tickets=['Printer repair','Laptop screen replacement','Network setup']
const stages=['Assigned','In Progress','Resolved']
function Queue(){
  const [states,set]=useState([0,1,2])
  return <div className="queue"><div className="screenTop"><Headset size={20}/>Service queue<span>Sample tickets</span></div>
  {tickets.map((label,i)=><div className="ticket" key={label}>
    <div><small>BG-AMC-000{i+1} · {['Nila','Dev','Alex'][i]}</small><strong>{label}</strong></div>
    <select className={'status s'+states[i]} aria-label={label+' status'} value={states[i]} onChange={e=>set(states.map((v,k)=>i===k?Number(e.target.value):v))}>
      {stages.map((s,j)=><option key={s} value={j}>{s}</option>)}</select>
  </div>)}<div className="queueEnd" aria-live="polite"><CircleCheck size={17}/>{states.filter(x=>x===2).length} of 3 resolved</div></div>
}
const scenarios=[
 {label:'IT support',title:'A whole floor loses Wi-Fi.',desc:'Start with the incident affecting the most people. Link the router and hand the ticket to your network technician. The next shift can see which device failed and who took the call.',name:'Reception router',tag:'NW-101',owner:'Priya',type:'Incident',category:'Networking',sub:'Connectivity',item:'Wi-Fi',priority:'P1 · Critical',stage:'In progress',tone:'s1',steps:['Check the switch and router','Restore access on both floors','Confirm the fix with reception']},
 {label:'Repair centres',title:'A printer comes back with the same fault.',desc:'Search the asset tag before opening another repair. Check the last fix and the warranty date, then assign the job to the right bench.',name:'Laser printer',tag:'PR-080',owner:'Meera',type:'Problem',category:'Printer',sub:'Printing',item:'Paper jam',priority:'P2 · High',stage:'Pending',tone:'s0',steps:['Review previous repairs','Inspect tray 1 and pickup rollers','Test with the customer’s paper']},
 {label:'Office teams',title:'A new colleague needs a laptop.',desc:'Find a device in stock, assign a technician and set a due date. Track setup in the ticket, then update the asset register when the device changes hands.',name:'Office laptop',tag:'IT-120',owner:'Karthik',type:'Service request',category:'Employee services',sub:'Lifecycle',item:'Onboarding',priority:'P3 · Medium',stage:'Resolved',tone:'s2',steps:['Select a laptop from stock','Install approved applications','Record who received the laptop']}
]
function DeskTour(){
 const [index,choose]=useState(0),example=scenarios[index]
 return <section className="tourBand" id="asset-management"><div className="wrap block">
 <div className="label"><Package/> Bright Desk in practice</div>
 <h2>From a support ticket to a device’s service history.</h2>
 <div className="tourTabs" role="group" aria-label="Choose a support example">{scenarios.map((s,i)=><button key={s.label} aria-pressed={index===i} onClick={()=>choose(i)}>{s.label}</button>)}</div>
 <div className="tourGrid" aria-live="polite">
 <div><h3>{example.title}</h3><p>{example.desc}</p>
 <ol>{example.steps.map((step,i)=><li key={step}><span>{i+1}</span>{step}</li>)}</ol>
 <a className="textLink" href="/desk/preview">Try it in the demo <ArrowRight/></a></div>
 <article><div className="tourHead"><span>Sample ticket · #10{8-index}</span><b className={example.tone}>{example.stage}</b></div>
 <div className="tourDevice"><Package size={25}/><div><strong>{example.name}</strong><small>{example.tag} · {example.type}</small></div></div>
 <dl>{[['Priority',example.priority],['Technician',example.owner],['Category',example.category],['Subcategory',example.sub],['Item',example.item]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></article>
 </div></div></section>
}
function DeskFAQ(){
 const questions=[
 ['Can I edit a ticket or change technicians?', 'Yes. Open the ticket, change the details or choose another technician, and save. The activity history records the handover. The previous technician loses access to that assignment.'],
 ['What can I track in the IT asset register?', 'Record an asset tag, serial number, location, assigned person and warranty date. Filter by devices in stock, in use, in repair or retired. Open a device to see its linked tickets.'],
 ['How does Desk help prioritise incidents?', 'Choose impact and urgency to see a suggested priority from P1 (critical) through P4 (low). The administrator decides whether to apply it. A broken keyboard and a company-wide network outage can take different paths.'],
 ['Can my team use ITIL-style categories?', 'Choose a work type such as incident, service request, problem or change. Then narrow the affected service by category, subcategory and item. For example, choose Networking, Connectivity and Wi-Fi.'],
 ['Who can see my company’s records?', 'Workspace admins manage the asset register and tickets. Technicians see tickets assigned to them and the assets linked to that work. Your admin can require an authenticator for the team.'],
 ['What happens after the trial?', 'Desk Subscription is ₹499 a month. Access locks after seven days if unpaid. Enterprise customers arrange terms with sales. Bright Billing is sold separately.']
 ]
 return <section className="wrap block deskAnswers"><h2>Questions about Bright Desk</h2>
 {questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}
 <div className="actions"><a className="btn" href="/desk/login?create=1">Create a workspace <ArrowRight/></a>
 <a className="textLink" href="/blog/repair-service-ticket-tracking">Read the repair ticket guide <ArrowRight/></a></div>
 </section>
}
function Product({billing}:{billing:boolean}){
  const features=billing?[
    [Barcode,'Find items fast','Scan a barcode with a keyboard scanner or type a product name to add it to the bill.'],
    [Package,'Know what’s left','Check available stock as you sell. The staff counter updates quantities when you record a sale.'],
    [Printer,'Hand over a receipt','Confirm cash, UPI or card payment separately, then print a non-GST receipt or save a PDF.']
  ] as const:[
    [TicketCheck,'Capture the issue','Enter a name, a phone number or an email. Categorise the issue and choose a priority from P1 to P4.'],
    [Users,'Assign the work','Assign a technician, edit the details or reassign a job. Keep private notes with the ticket for the next shift.'],
    [ListChecks,'Track the repair','Link the affected device, set a due date and follow the job from diagnosis to the final quality check.']
  ] as const
  return <>
    <section className={'productHero '+(billing?'mint':'lavender')}><div className="wrap split">
      <div><div className="label">{billing?<ReceiptText/>:<Headset/>} {billing?'Bright Billing POS':'Bright Desk'}</div>
      <h1>{billing?<>Keep the line<br/>moving.</>:<>IT tickets.<br/>One inbox.</>}</h1>
      <p>{billing?'POS billing software for Indian shops. Find products by name or SKU, track stock and print a non-GST receipt in one checkout.':'Help desk software for IT teams and repair centres. Assign technicians, track equipment and see what fixed the last issue. Try changing a status in the sample queue.'}</p>
      <div className="actions"><a className="btn" href={billing?'/billingsys/create':'/desk/login?create=1'}>{billing?'Create account':'Create workspace'} <ArrowUpRight/></a>
      {billing&&<a className="textLink" href="/pos">Open POS <ArrowUpRight/></a>}
      <a className="textLink" href={billing?'/admin/preview':'/desk/preview'}>{billing?'Try the demo':'Try the ticket demo'} <ArrowRight/></a></div></div>
      <div className="showcase">{billing?<Register/>:<Queue/>}</div>
    </div></section>
    <section id="features" className="wrap block"><h2>{billing?'From scan to receipt.':'From first call to fix.'}</h2>
    <div className="features">{features.map(([Icon,title,detail])=><article key={title}><Icon size={32}/><h3>{title}</h3><p>{detail}</p></article>)}</div></section>
    {!billing&&<DeskTour/>}
    {billing&&<section className="paper block" id="interactive-counter"><div className="wrap"><h2>Try a sale.</h2><p>Pick a few items and preview the receipt. No account or payment needed.</p><Counter compact/></div></section>}
  </>
}
function Pricing({billing=false}:{billing?:boolean}){
  if(billing)return <><section className="pricing" id="pricing"><div className="wrap">
    <div><h2>Bright Billing Plus</h2><p>Your first seven days are free. Sign up with a verified email or Google.</p><a href="/billingsys/create" className="btn lime">Create account <ArrowRight/></a></div>
    <div><h3>₹399 a month</h3><p>Pay for one month at a time through Razorpay. No automatic renewal.</p><a className="textLink" href="#enterprise">Request an Enterprise sales call <ArrowRight/></a><a className="textLink" href="/billingsys/email">Log in <ArrowUpRight/></a></div>
  </div></section><Enterprise billing/></>
  return <><section className="pricing choices deskPrice" id="pricing"><div className="wrap">
    <div><h2>Desk Subscription</h2><h3>₹499 a month</h3>
      <p>Your team gets 7 days free from the first workspace visit. Unpaid workspaces lock when the trial ends. Billing is sold separately.</p>
      <a className="btn lime" href="/desk/login?create=1">Create account <ArrowUpRight/></a>
      <div><a className="textLink" href="/desk/login">Staff login <ArrowRight/></a></div></div>
    <div><h2>Desk Enterprise</h2><h3>Custom quote</h3>
      <p>Talk to us about your team, setup and pricing. Enterprise workspaces are exempt from the 7-day trial lock.</p>
      <a href="#enterprise" className="btn lime enterpriseOpen">Request a sales call <ArrowRight/></a>
      <a className="textLink" href="tel:+917305792178">7305792178 <ArrowUpRight/></a><br/>
      <a className="textLink" href="mailto:contact@elloling.com">contact@elloling.com <ArrowUpRight/></a></div>
  </div></section>
  <Enterprise/></>
}
function PlanChoice(){
  return <section className="pricing choices" id="pricing"><div className="wrap">
    <div><h2>Bright Billing Plus</h2><h3>₹399 a month</h3><p>Start with a 7-day trial. Pay for one month at a time through Razorpay. No automatic renewal.</p><a className="textLink" href="/brightbilling#pricing">Billing plans <ArrowRight/></a></div>
    <div><h2>Bright Desk</h2><h3>₹499 a month</h3><p>Subscription includes a 7-day trial. For Enterprise, contact Elloling for pricing and setup.</p><a className="textLink" href="/brightdesk#pricing">Compare Desk plans <ArrowRight/></a></div>
  </div></section>
}

function Help(){
  return <article className="wrap block policy"><h1>Workspace help</h1><h2>Account access</h2>
  <p>Create a Bright Billing account with a verified email or Google. For Desk, confirm your email with a code and sign in with your password. Your company may require an authenticator. Company administrators can create a workspace. Technicians need an invitation. <a href="/brightdesk#pricing">Desk Subscription</a> costs ₹499 monthly. Its 7-day trial starts on the team's first visit and locks if unpaid. Enterprise is exempt. Call <a href="tel:+917305792178">7305792178</a> or email <a href="mailto:contact@elloling.com">contact@elloling.com</a> for setup or renewal. Administrators need an authenticator app to sign in. Never share your password, UPI PIN, card details or verification codes with support.</p>
  <a className="textLink" href={login}>Staff login <ArrowRight/></a>
  <h2 id="privacy">Privacy</h2><p>We use Vercel Web Analytics for page visits. Managed accounts use Supabase Auth. Elloling records account creation and sign-in activity for administration. Public samples run in your browser. Use fictional information only. Merchant sign-in uses Supabase Auth with email verification or Google. Temporary address digests limit sign-in and signup attempts. Shop owners control their catalogue, customer records and receipts. The admin preview uses temporary sample data. Staff accounts, service tickets, sales records and security events are processed using Supabase and Vercel to operate the workspace. Authorized staff in your organization can access shared records. Keep medical details and payment credentials out of tickets and receipts.</p>
  <p>For access, correction, deletion, withdrawal of consent or a suspicious message, contact your administrator or <a href={'mailto:'+email}>{email}</a>. Include only your organization and reference number. Records needed for accounting or security may have to be retained.</p>
  <h2 id="terms">Pilot terms, cancellations and refunds</h2><p>Technician access is invitation-only. Merchant accounts are separate from staff access. Use this pilot with test data while your organization verifies its workflow. A sample receipt is not proof of payment or a tax invoice. Recording a retail payment or return does not move funds. For a retail refund or cancellation, contact the shop that issued your receipt. Subscription payments through Razorpay cover one month without automatic renewal. For subscription cancellations, refund requests or access issues, email contact@elloling.com with your workspace and payment ID. Never share a PIN or card number.</p></article>
}
export function Page({page}:{page:PageId}){
  const article=guides.find(g=>g.slug===page)
  if(page==='demo')return <div className="paper demo"><header><div className="wrap top"><a className="textLink" href="/brightbilling"><ArrowLeft/> Bright Billing</a><a href="/billingsys/email">Merchant login</a></div></header><main className="wrap"><Counter/></main></div>
  return <><a className="skip" href="#main">Skip to content</a><Header page={page}/><main id="main">
    {page==='contact'?<Contact/>:page==='privacy'?<Privacy/>:page==='security'?<Security/>:page==='faq'?<FAQ/>:article?<Article guide={article}/>:page==='blog'?<Blog/>:page==='home'?<Home/>:page==='help'?<Help/>:<Product billing={page==='billing'}/>}
    {page==='home'&&<PlanChoice/>}{page==='billing'&&<Industries/>}{(page==='billing'||page==='desk')&&<Pricing billing={page==='billing'}/>}
    {page==='billing'&&<BillingQuestions/>}{page==='desk'&&<DeskFAQ/>}
    {(page==='home'||page==='billing')&&<ReadingList/>}</main><Footer/></>
}
