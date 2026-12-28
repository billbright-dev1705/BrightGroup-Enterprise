import {ArrowRight, ArrowLeft, Barcode, Download, Package, Printer, ReceiptText, TicketCheck} from 'lucide-react'
import {guides, guidePath, type Guide} from './guides'

function SaleSlip(){
  return <div className="slipArt mint" aria-hidden="true">
    <div className="slip">
      <strong>Market Studio</strong><small>Sample sale · 001</small>
      <div>2 × Notebook <b>₹180</b></div><div>Tote bag <b>₹120</b></div>
      <div>Discount <b>−₹30</b></div><div>Total <b>₹270</b></div>
      <Barcode size={45}/><Barcode size={45}/><Barcode size={45}/>
    </div>
    <span>10% off</span>
  </div>
}
export function ReadingList({current}:{current?:Guide}){
  return <section className="wrap reading">
    <div className="readTitle"><h2>{current?'Keep reading':'From the blog'}</h2><a className="textLink" href="/blog">All guides <ArrowRight/></a></div>
    <GuideLinks items={guides.filter(g=>g!==current).slice(0,3)}/>
  </section>
}
function GuideLinks({items}:{items:readonly Guide[]}){
  return <div className="guideLinks">{items.map(g=>{
    const i=guides.indexOf(g)
    const Icon=[Barcode,Package,ReceiptText,TicketCheck][i]
    return <a key={g.slug} href={guidePath(g)}><span className={'topic tone'+i}><Icon size={19}/>{g.topic}</span>
      <h3>{g.title}</h3><p>{g.description}</p><span className="textLink">Read guide <ArrowRight/></span></a>
  })}</div>
}
function Trial(){
  return <aside className="trialPanel"><div><h2>Try Bright Billing free for 7 days.</h2>
    <p>Run a sale with your own products. No card required. Plus costs ₹399 a month after your trial.</p></div>
    <div><a className="btn lime" href="/billingsys/create">Start free trial <ArrowRight/></a>
    <a className="textLink" href="/admin/preview">Try the demo <ArrowRight/></a></div>
  </aside>
}
export function Blog(){
  const [first,...rest]=guides
  return <div className="wrap journal">
    <h1>The Elloling blog<span>.</span></h1>
    <p>Practical guides for shop owners, cashiers and service teams in India.</p>
    <a className="leadStory" href={guidePath(first)}><SaleSlip/><div><strong>Featured · {first.topic}</strong>
      <h2>{first.title}</h2><p>{first.description}</p><span className="btn lime">Read the comparison <ArrowRight/></span>
    </div></a>
    <GuideLinks items={rest}/><Trial/>
  </div>
}
export function Article({guide:g}:{guide:Guide}){
  const desk=g.topic==='Bright Desk'
  return <>
    <article className="wrap story">
      <a className="textLink" href="/blog"><ArrowLeft/> Elloling blog</a>
      <h1>{g.title}</h1><div className="byline">{g.topic} · Elloling · <time dateTime="2026-12-28">28 December 2026</time></div>
      <p className="intro">{g.intro}</p>
      {g.sections.map(([title,...paragraphs])=><section key={title}><h2>{title}</h2>{paragraphs.map(p=><p key={p}>{p}</p>)}</section>)}
      {g===guides[0]&&<p>Check <a href="https://www.shopify.com/in/pos/pricing">Shopify’s India POS plans</a> and <a href="/brightbilling#pricing">Bright Billing pricing</a> for current options.</p>}
      <section className="takeaway"><h2>Quick checklist</h2><ul>{g.checklist.map(t=><li key={t}>{t}</li>)}</ul>
        <a className="textLink" href={'/downloads/'+g.slug+'.txt'} download><Download/> Download guide (.txt)</a>
        <button className="textLink" onClick={()=>window.print()}><Printer/> Print or save PDF</button>
      </section>
      {desk?<div className="actions">
        <a className="btn" href="/desk/preview">Try the Desk demo <ArrowRight/></a>
        <a className="textLink" href="/brightdesk">Explore Bright Desk <ArrowRight/></a>
      </div>:<Trial/>}
    </article><ReadingList current={g}/>
  </>
}
export function BillingQuestions(){
  return <section className="wrap shopQuestions">
    <div><h2>Is Bright Billing right for your shop?</h2><a href={guidePath(guides[0])} className="textLink">Compare with Shopify POS <ArrowRight/></a></div>
    <div>
      <details open><summary>Can I use it without an online store?</summary><p>Yes. Bright Billing is a Shopify POS alternative for Indian shops focused on in-person sales. Set up your products, find them by SKU and record sales at the counter. If you need an online storefront, compare those requirements separately.</p></details>
      <details><summary>Does it track inventory?</summary><p>Yes. Enter stock for each product and record completed sales. Give sizes and colours separate SKUs so the count matches what you have on the shelf. <a href={guidePath(guides[1])}>Read the inventory guide</a>.</p></details>
      <details><summary>Can I issue GST invoices?</summary><p>Bright Billing currently prints non-GST receipts and lets you save them as PDFs. It does not issue GST tax invoices.</p></details>
      <details><summary>Does the POS collect payments?</summary><p>Collect cash, UPI or card payments separately. Confirm receipt of funds before you record the payment method on the bill.</p></details>
    </div>
  </section>
}
