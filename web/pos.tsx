import {useEffect, useRef, useState} from 'react'
import {ArrowRight, Search, Plus, Minus, X, Printer, ShoppingBasket, Trash2, ReceiptText} from 'lucide-react'

export const money=(n:number)=>'₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:n%100?2:0})
type Product={name:string,price:number,group:string,sku:string}
type Line=Product & {qty:number}
export const products:Product[]=[
  {name:'Croissant',price:9000,group:'Bakery',sku:'BAK001'},
  {name:'Cappuccino',price:12000,group:'Drinks',sku:'DRK001'},
  {name:'Brownie',price:8000,group:'Bakery',sku:'BAK002'},
  {name:'Iced latte',price:14000,group:'Drinks',sku:'DRK002'},
  {name:'Muffin',price:7500,group:'Bakery',sku:'BAK003'},
  {name:'Cookie',price:4500,group:'Bakery',sku:'BAK004'},
  {name:'Sourdough',price:16000,group:'Bakery',sku:'BAK005'},
  {name:'Notebook',price:10000,group:'Gifts',sku:'DEMO001'},
  {name:'Gift box',price:7200,group:'Gifts',sku:'DEMO003'}
]
export function Photo({id}:{id:number}){return <span aria-hidden="true" className={'pic pic'+id}/>}
const starter=(qty:number)=>[{...products[0],qty},{...products[1],qty:1}]
const paise=(value:string)=>Math.round(Number(value)*100)
export function Counter({compact=false}:{compact?:boolean}){
  const [lines,set]=useState<Line[]>(compact?starter(2):[])
  const [query,search]=useState(''), [group,filter]=useState('All')
  const [method,pay]=useState('Cash'), [discount,reduce]=useState('')
  const custom=useRef<HTMLDialogElement>(null), receipt=useRef<HTMLDialogElement>(null)
  const lastId=useRef(0)
  useEffect(()=>{
    const qty=Number(new URLSearchParams(location.search).get('croissants'))
    if(!compact && Number.isInteger(qty)&&qty>0&&qty<=10)set(starter(qty))
  },[compact])
  const subtotal=lines.reduce((s,l)=>s+l.price*l.qty,0)
  const off=paise(discount)
  const valid=Number.isSafeInteger(off)&&off>=0&&off<=subtotal&&/^\d*(\.\d{0,2})?$/.test(discount)
  const total=subtotal-(valid?off:0)
  const count=lines.reduce((s,l)=>s+l.qty,0)
  const term=query.trim().toLowerCase()
  const matches=products.filter(p=>term?
    (p.name+' '+p.sku).toLowerCase().includes(term)||'10000000000'+p.sku.slice(-1)===term&&p.group==='Gifts'
    :group==='All'||p.group===group)
  function change(sku:string,delta:number){
    set(prev=>prev.map(l=>l.sku===sku?{...l,qty:Math.min(999,l.qty+delta)}:l).filter(l=>l.qty>0))
  }
  function add(p:Product){
    if(lines.some(l=>l.sku===p.sku))change(p.sku,1)
    else set(prev=>[...prev,{...p,qty:1}])
    if(term){search('');filter('All')}
  }
  function clear(){set([]);reduce('');pay('Cash');search('');filter('All')}
  useEffect(()=>{
    function preview(e:KeyboardEvent){
      if(e.ctrlKey&&e.key.toLowerCase()==='b'&&!custom.current?.open&&count&&valid){
        e.preventDefault();receipt.current?.showModal()
      }
    }
    document.addEventListener('keydown',preview)
    return ()=>document.removeEventListener('keydown',preview)
  },[count,valid])
  return <div className="pos">
    {!compact&&<div className="demoTitle"><h1>Sample counter</h1><p>Use fictional items only. Nothing is saved and no payment is collected.</p></div>}
    <div className="catalog">
      <label className="find"><Search size={21}/><input type="search" id="search" autoComplete="off" value={query} placeholder="Search items or scan a code" aria-label="Search items or scan a code" onChange={e=>search(e.target.value)} onKeyDown={e=>{
        if(e.key==='Enter'&&term&&matches.length)add(matches[0])
      }}/></label>
      <div className="filters">{['All','Bakery','Drinks','Gifts'].map(g=><button key={g} aria-pressed={group===g&&!term} onClick={()=>{filter(g);search('')}}>{g}</button>)}</div>
      <div className="grid">{matches.map(p=><button key={p.sku} className="product" onClick={()=>add(p)} aria-label={'Add '+p.name+' '+money(p.price)}>
        <Photo id={products.indexOf(p)}/><strong>{p.name}</strong><span>{money(p.price)}</span>
      </button>)}</div>
      {!matches.length&&<p role="status">No match. Search for another item or add a custom item.</p>}
      <button className="textLink addCustom" onClick={()=>custom.current?.showModal()}><Plus/> Add custom item</button>
    </div>
    {count>0&&<a className="jump" href="#sale">View sale ({count}) <b>{valid?money(total):'Review discount'} <ArrowRight size={18}/></b></a>}
    <section id="sale" className="cart">
      <div className="between"><h3>Current sale</h3><button className="clear" disabled={!count} onClick={clear}>Clear</button></div>
      {!count&&<div className="empty"><ShoppingBasket size={36}/><p>Select an item to start a sale.</p></div>}
      {lines.map(l=><div className="cartLine" key={l.sku}>
        <div className="between"><strong>{l.name}</strong><b>{money(l.price*l.qty)}</b></div>
        <div className="between"><div className="step">
          <button aria-label={'Decrease '+l.name} onClick={()=>change(l.sku,-1)}><Minus/></button>
          {l.qty}<button aria-label={'Increase '+l.name} disabled={l.qty>=999} onClick={()=>change(l.sku,1)}><Plus/></button>
        </div><button className="trash" aria-label={'Remove '+l.name} onClick={()=>change(l.sku,-l.qty)}><Trash2 size={17}/></button></div>
      </div>)}
      <div className="between"><span>Subtotal ({count})</span><b>{money(subtotal)}</b></div>
      <label className="between">Discount (₹)<input type="number" min="0" step="0.01" max={subtotal/100} value={discount} aria-invalid={!valid} placeholder="0.00" onChange={e=>reduce(e.target.value)}/></label>
      {!valid&&<p role="alert">Enter up to {money(subtotal)} with at most two decimals.</p>}
      <div className="between total" aria-live="polite">Total <b id="sample-total">{valid?money(total):'—'}</b></div>
      <div className="pay">{['Cash','UPI','Card'].map(m=><button key={m} aria-pressed={method===m} onClick={()=>pay(m)}>{m}</button>)}</div>
      <button className="btn" id="complete" disabled={!count||!valid} onClick={()=>receipt.current?.showModal()}>Preview receipt <ArrowRight/></button>
      <small>Sample only · No payment collected</small>
    </section>
    <dialog ref={custom} aria-labelledby="custom-title"><form onSubmit={e=>{
      e.preventDefault()
      const form=e.currentTarget, data=new FormData(form)
      const name=String(data.get('name')).trim(), price=paise(String(data.get('price')))
      if(!name||price<1||price>10000000)return
      add({name,price,sku:'custom'+(++lastId.current),group:'Custom'})
      form.reset();custom.current?.close()
    }}><div className="between"><h3 id="custom-title">Custom item</h3><button type="button" aria-label="Close" onClick={()=>custom.current?.close()}><X/></button></div>
      <label>Item name<input name="name" maxLength={60} required pattern={'.*\\S.*'} /></label>
      <label>Unit price (₹)<input name="price" type="number" min=".01" step=".01" max="100000" required/></label>
      <button className="btn">Add to sale</button></form></dialog>
    <dialog id="receipt" ref={receipt} aria-labelledby="receipt-heading">
      <div id="receipt-content"><ReceiptText size={32}/><h3 id="receipt-heading">Sample receipt</h3>
      <p>Corner Bakery · {method}</p>
      {lines.map(l=><div className="between" key={l.sku}><span>{l.name} × {l.qty}</span><b>{money(l.qty*l.price)}</b></div>)}
      {!!off&&<div className="between">Discount <b>−{money(off)}</b></div>}
      <div className="between total">Total <b>{money(total)}</b></div>
      <p>No payment collected. This sample is not a GST tax invoice.</p></div>
      <div className="actions"><button className="btn" onClick={()=>window.print()}><Printer/> Print / PDF</button>
      <button id="done" onClick={()=>receipt.current?.close()}>Back to sale</button></div>
    </dialog>
  </div>
}
