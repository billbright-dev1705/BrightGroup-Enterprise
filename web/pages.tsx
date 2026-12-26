import {useState, useRef, useEffect} from 'react'
import {ArrowRight, ArrowUpRight, ArrowLeft, Menu, X, ChevronDown, ReceiptText, Headset, Barcode, Package, Printer, TicketCheck, Users, ListChecks, Plus, Minus, Store, CircleCheck} from 'lucide-react'
import {industries} from '../lib/industries.mjs'
import {Counter, money, Photo, products} from './pos'

export const pages = {
  home:['index.html','Billing and service tickets','Run your shop counter and manage service tickets with Bright Billing and Bright Desk.'],
  billing:['brightbilling.html','Bright Billing POS','Try a point of sale for Indian shops. Look up products, adjust quantities and print non-GST receipts.'],
  desk:['brightdesk.html','Bright Desk','Create a support ticket, assign an agent, track deadlines and record the fix. Explore Bright Desk with sample tickets.'],
  demo:['apps/billing/index.html','Try Bright Billing','Test a sample checkout with fictional products.'],
  help:['help.html','Help and policies','Account access, privacy, cancellations and support for BGOC Workspace.']
}
export type PageId = keyof typeof pages
const demo='/apps/billing/', login='/employees.html', email='contact.brightgroup@gmail.com'
function Brand(){
  return <a className="brand" href="/"><img src="/assets/brand-icon.webp" width="38" height="38" alt=""/><b>BGOC</b> Workspace</a>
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
    <a href="/employees.html"><Headset/>Bright Desk · Staff</a></div>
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
      <a href={page==='help'||page==='demo'?'/#pricing':'#pricing'}>Pricing</a>
      <a href="/help.html" aria-current={page==='help'?'page':undefined}>Help</a>
    </nav>
    <div className="right">{page==='billing'?<><a href="/billingsys/email">Log in</a><a className="btn white" href="/billingsys/create">Sign up</a></>:
      page==='desk'?<><a href={login}>Staff login</a><a className="btn white" href="/apps/amc/">Open Desk</a></>:
      <LoginMenu/>}</div>
  </div></header>
}
function Footer(){
  return <footer><div className="wrap"><Brand/><div className="footLinks">
    <a href="/brightbilling">Billing</a><a href="/brightdesk">Desk</a><a href="/help.html#privacy">Privacy</a>
    <a href="/help.html#terms">Terms &amp; refunds</a><a href={'mailto:'+email}>Contact us</a>
  </div></div><small>© 2026 BGOC Workspace · Bright Group</small></footer>
}
function Home(){
  return <>
    <section className="photoHero">
      <img className="backdrop" src="/assets/merchant-shop.webp" alt="A business owner checking an order beside packed merchandise" fetchPriority="high"/>
      <div className="wrap heroText"><h1>Every sale.<br/>Every service call<span>.</span></h1>
      <p>Bill products and services, manage orders and track support tickets. Built for small businesses across India.</p>
      <div className="actions"><a className="btn lime" href="/brightbilling"><ReceiptText/> Bright Billing</a><a className="btn deskButton" href="/brightdesk"><Headset/> Bright Desk</a></div></div>
      <a className="scroll" href="#products" aria-label="Explore products"><ChevronDown/></a>
    </section>
    <section className="wrap block" id="products">
      <h2>Choose your workspace.</h2>
      <div className="pair">
        <article><div className="stage mint"><Register/></div><h3>Bright Billing</h3><p>Scan a product, check the total and print a receipt while the customer is still at the counter.</p><a className="textLink" href="/brightbilling">Explore Billing <ArrowRight/></a><a className="productLogin" href="/billingsys/email">Billing login</a></article>
        <article><div className="stage lavender"><Queue/></div><h3>Bright Desk</h3><p>Turn support requests into tickets. See who’s handling each issue and when a reply is due.</p><a className="textLink" href="/brightdesk">Explore Desk <ArrowRight/></a><a className="productLogin" href="/employees.html">Desk staff login</a></article>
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
const stages=['Open','Pending','Resolved']
function Queue(){
  const [states,set]=useState([0,1,2])
  return <div className="queue"><div className="screenTop"><Headset size={20}/>Support queue<span>Sample tickets</span></div>
  {tickets.map((label,i)=><div className="ticket" key={label}>
    <div><small>INC-100{i+1} · {['Nila','Dev','Alex'][i]}</small><strong>{label}</strong></div>
    <select className={'status s'+states[i]} aria-label={label+' status'} value={states[i]} onChange={e=>set(states.map((v,k)=>i===k?Number(e.target.value):v))}>
      {stages.map((s,j)=><option key={s} value={j}>{s}</option>)}</select>
  </div>)}<div className="queueEnd" aria-live="polite"><CircleCheck size={17}/>{states.filter(x=>x===2).length} of 3 resolved</div></div>
}
function Product({billing}:{billing:boolean}){
  const features=billing?[
    [Barcode,'Find items fast','Scan a barcode with a keyboard scanner or type a product name to add it to the bill.'],
    [Package,'Know what’s left','Check available stock as you sell. The staff counter updates quantities when you record a sale.'],
    [Printer,'Hand over a receipt','Confirm cash, UPI or card payment separately, then print a non-GST receipt or save a PDF.']
  ] as const:[
    [TicketCheck,'Capture the issue','Record the problem and its priority. Give the customer one ticket number to follow up on.'],
    [Users,'Assign the work','Choose an agent, set a due date and keep notes with the ticket for the next shift.'],
    [ListChecks,'Record the fix','Find overdue tickets, add a resolution note and close the issue. The ticket history keeps the details together.']
  ] as const
  return <>
    <section className={'productHero '+(billing?'mint':'lavender')}><div className="wrap split">
      <div><div className="label">{billing?<ReceiptText/>:<Headset/>} {billing?'Bright Billing POS':'Bright Desk'}</div>
      <h1>{billing?<>Keep the line<br/>moving.</>:<>Every ticket.<br/>One inbox.</>}</h1>
      <p>{billing?'From retail counters to wholesale orders, bill products and services, track stock and print receipts.':'See urgent requests first, assign each issue to a teammate and follow it through to a fix.'}</p>
      <div className="actions"><a className="btn" href={billing?'/billingsys/email':'/desk/preview'}>{billing?'Log in':'Try the ticket demo'} <ArrowUpRight/></a>
      {billing&&<a className="textLink" href="/pos">Open POS <ArrowUpRight/></a>}
      <a className="textLink" href={billing?'/admin/preview':'/employees.html'}>{billing?'Try the demo':'Staff login'} <ArrowRight/></a></div></div>
      <div className="showcase">{billing?<Register/>:<Queue/>}</div>
    </div></section>
    <section id="features" className="wrap block"><h2>{billing?'From scan to receipt.':'From first report to resolution.'}</h2>
    <div className="features">{features.map(([Icon,title,detail])=><article key={title}><Icon size={32}/><h3>{title}</h3><p>{detail}</p></article>)}</div></section>
    {billing&&<section className="paper block" id="interactive-counter"><div className="wrap"><h2>Try a sale.</h2><p>Pick a few items and preview the receipt. No account or payment needed.</p><Counter compact/></div></section>}
  </>
}
function BillingPrice(){
  return <section className="pricing" id="pricing"><div className="wrap">
    <div><h2>Try Plus free for 7 days.</h2><p>Start with a verified email. No card required and no automatic renewal.</p><a href="/billingsys/create" className="btn lime">Start free trial <ArrowRight/></a></div>
    <div><h3>₹399 a month</h3><p>Pay ₹1,794 for six months and save ₹600. That’s ₹299 per month. Pay by UPI in Settings after signup.</p><a className="textLink" href="/billingsys/email">Log in <ArrowUpRight/></a></div>
  </div></section>

}
function PlanChoice(){
  return <section className="pricing choices" id="pricing"><div className="wrap">
    <div><h2>Bright Billing Plus</h2><h3>₹399 a month</h3><p>Start with a 7-day trial. Pay ₹1,794 for six months and save ₹600.</p><a className="textLink" href="/brightbilling#pricing">Billing plans <ArrowRight/></a></div>
    <div><h2>Bright Desk Plus</h2><h3>₹299 a month</h3><p>Desk has its own subscription. You can use it independently of Billing.</p><a className="textLink" href="/brightdesk#pricing">Desk plan <ArrowRight/></a></div>
  </div></section>
}
function DeskPrice(){
  return <section className="pricing deskPrice" id="pricing"><div className="wrap">
    <div><h2>Bright Desk Plus</h2><p>₹299 a month, billed separately from Bright Billing. Website support forms and custom logos are planned for Plus.</p><a className="btn lime" href="/desk/preview">Try the ticket demo <ArrowRight/></a></div>
    <div><h3>Already on the team?</h3><p>Sign in with your staff account to work on real tickets. Ask your administrator for an invitation if you need access.</p><a className="textLink" href="/apps/amc/">Open staff workspace <ArrowUpRight/></a></div>
  </div></section>
}
function Help(){
  return <article className="wrap block policy"><h1>Workspace help</h1><h2>Account access</h2>
  <p>Create a Bright Billing account with a verified email or Google. Contact your organization administrator for Desk access. Administrators need an authenticator app to sign in. Never share your password, UPI PIN, card details or verification codes with support.</p>
  <a className="textLink" href={login}>Log in <ArrowRight/></a>
  <h2 id="privacy">Privacy</h2><p>We use Vercel Web Analytics for page visits. Managed accounts use Supabase Auth. Bright Group records account creation and sign-in activity for administration. Public samples run in your browser. Use fictional information only. Merchant sign-in uses Supabase Auth with email verification or Google. Temporary address digests limit sign-in and signup attempts. Shop owners control their catalogue, customer records and receipts. The admin preview uses temporary sample data. Staff accounts, service tickets, sales records and security events are processed using Supabase and Vercel to operate the workspace. Authorized staff in your organization can access shared records. Keep medical details and payment credentials out of tickets and receipts.</p>
  <p>For access, correction, deletion, withdrawal of consent or a suspicious message, contact your administrator or <a href={'mailto:'+email}>{email}</a>. Include only your organization and reference number. Records needed for accounting or security may have to be retained.</p>
  <h2 id="terms">Pilot terms, cancellations and refunds</h2><p>Staff access is invitation-only. Merchant accounts are separate from staff access. Use this pilot with test data while your organization verifies its workflow. A sample receipt is not proof of payment or a tax invoice. Online payments are disabled. Recording a payment or return does not move funds. For a retail refund or cancellation, contact the shop that issued your receipt. For workspace access or cancellation requests, contact Bright Group before transferring any funds.</p></article>
}
export function Page({page}:{page:PageId}){
  if(page==='demo')return <div className="paper demo"><header><div className="wrap top"><a className="textLink" href="/brightbilling"><ArrowLeft/> Bright Billing</a><a href="/billingsys/email">Merchant login</a></div></header><main className="wrap"><Counter/></main></div>
  return <><a className="skip" href="#main">Skip to content</a><Header page={page}/><main id="main">
    {page==='home'?<Home/>:page==='help'?<Help/>:<Product billing={page==='billing'}/>}
    {page==='home'&&<PlanChoice/>}{page==='billing'&&<Industries/>}{page==='billing'&&<BillingPrice/>}{page==='desk'&&<DeskPrice/>}</main><Footer/></>
}
