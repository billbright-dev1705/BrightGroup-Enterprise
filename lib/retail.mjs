// Shared by the isolated practice counter and the server. The server always
// reloads the authoritative state and prices before accepting a command.
import {profileFor} from './industries.mjs'
export function initial(){
  return {settings:{industry:profileFor()[0],name:'My Store',address:'',phone:'',footer:'Thank you for shopping with us!',prefix:'BG',width:'80 mm',methods:['Cash','UPI','Card'],showSku:true,threshold:5},
    products:[],customers:[],discounts:[],campaigns:[],notes:[],markets:[],drafts:[],next:1,returns:[],transfers:[]}
}
export class InputError extends Error {}
function check(ok,message='Check the submitted values.'){if(!ok)throw new InputError(message)}
function str(value,max=100,optional=false){
  check(typeof value==='string'&&value.trim().length<=max&&(optional||value.trim())&&!/[\u0000-\u0008]/.test(value))
  return value.trim()
}
function num(value,limit,min=0){
  check(Number.isSafeInteger(value)&&value>=min&&value<=limit,'Enter a valid amount or quantity.')
  return value
}
function phone(value){
  const n=str(value,16,true).replace(/[ -]/g,'').replace(/^\+91/,'')
  check(!n||/^[6-9]\d{9}$/.test(n),'Enter a valid Indian mobile number.')
  return n
}
const sections=['products','customers','discounts','campaigns','notes','markets']
function find(rows,id){
  const row=rows.find(x=>x.id===id)
  check(row,'This record is no longer available.')
  return row
}
function unique(rows,id,key,v){
  check(!rows.some(x=>x.id!==id&&x[key].toLowerCase()===v.toLowerCase()),'This '+key+' already exists.')
}
function record(section,x,rows,id){
  const name=str(x.name)
  switch(section){
    case 'products':{
      const sku=str(x.sku,48).toUpperCase()
      check(/^[A-Z0-9_.-]+$/.test(sku),'Use letters, numbers, dots, underscores or hyphens for the SKU.')
      unique(rows,id,'sku',sku)
      // An omitted field from an older client preserves the existing cost.
      const cost=x.purchasePrice===undefined?{}:{purchasePrice:x.purchasePrice===null?null:num(x.purchasePrice,100000000)}
      return {name,sku,...cost,vendor:str(x.vendor??'',80,true),unlimited:x.unlimited===true,price:num(x.price,100000000,1),stock:num(x.stock,1000000),category:str(x.category,60,true)}
    }
    case 'customers':{
      const mobile=phone(x.phone)
      if(mobile)unique(rows,id,'phone',mobile)
      const email=str(x.email,150,true)
      check(!email||/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email),'Check the customer email.')
      return {name,phone:mobile,email,company:str(x.company,100,true)}
    }
    case 'discounts':{
      unique(rows,id,'name',name)
      check(['Fixed','Percent'].includes(x.kind))
      return {name:name.toUpperCase(),kind:x.kind,value:num(x.value,x.kind==='Fixed'?100000000:10000,1)}
    }
    case 'markets':case 'campaigns':
      unique(rows,id,'name',name)
      return {name,description:str(x.description,250,true)}
    case 'notes':return {name,description:str(x.description,1500)}
  }
}
export function quote(s,x){
  check(Array.isArray(x.lines)&&x.lines.length>0&&x.lines.length<=100,'Choose between 1 and 100 different items.')
  const seen=new Set()
  const lines=x.lines.map(line=>{
    if(line?.custom===true){
      const id=str(line.id,43)
      check(/^custom-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)&&!seen.has(id),'Invalid custom item.')
      seen.add(id)
      return {id,custom:true,name:str(line.name),sku:'',qty:num(line.qty,9999,1),price:num(line.price,100000000,1)}
    }
    const item=find(s.products,line?.id)
    check(!seen.has(item.id)&&!item.archived,'Choose each active product only once.')
    seen.add(item.id)
    const qty=num(line.qty,9999,1)
    check(item.unlimited||qty<=item.stock,'Insufficient stock for '+item.name+'.')
    return {id:item.id,name:item.name,sku:item.sku,qty,price:item.price,unlimited:!!item.unlimited}
  })
  const subtotal=lines.reduce((n,l)=>n+l.qty*l.price,0)
  check(subtotal<=10000000000,'Sale exceeds the supported limit.')
  const linked={}
  for(const [field,kind] of [['customer','customers'],['discount','discounts'],['market','markets'],['campaign','campaigns']]){
    if(x[field]){
      const row=find(s[kind],x[field])
      check(!row.archived,'Choose an active '+field+'.')
      linked[field]={id:row.id,name:row.name}
    }
  }
  const deal=x.discount&&find(s.discounts,x.discount)
  const reduction=deal?(deal.kind==='Fixed'?deal.value:Math.round(subtotal*deal.value/10000)):0
  check(reduction<=subtotal,'Discount exceeds the subtotal.')
  const note=str(x.note??'',500,true)
  const tags=[...new Set(str(x.tags??'',200,true).split(',').map(t=>t.trim().toLowerCase()).filter(Boolean))]
  check(tags.join(', ').length<=200&&tags.length<=10&&tags.every(t=>t.length<=32),'Use up to 10 tags of 32 characters each.')
  return {reference:str(x.reference??'',100,true),referenceLabel:profileFor(s.settings.industry)[1],note,tags:tags.join(', '),lines,subtotal,reduction,total:subtotal-reduction,...linked}
}
// Round cumulative shares so even a one-paisa discount is allocated exactly once.
// Returns use the original line snapshots with a negative sign.
export function netLines(order){
  const sign=order.ref?-1:1
  const subtotal=BigInt(Math.abs(order.subtotal)),discount=BigInt(Math.abs(order.reduction))
  let gross=0n,allocated=0
  return order.lines.map(line=>{
    const amount=line.price*line.qty
    gross+=BigInt(amount)
    const share=subtotal?Number((gross*discount+subtotal/2n)/subtotal):0
    const net=sign*(amount-share+allocated)
    allocated=share
    return {net,profit:line.profit==null?null:sign*line.profit}
  })
}
// The counter sells only Main store stock. Other locations are held per shop.
export const mainLocation='Main store'
export function unitsAt(product,location){
  return location===mainLocation?product.stock:product.bins?.find(b=>b.location===location)?.units??0
}
function move(product,location,change){
  const units=num(unitsAt(product,location)+change,1000000)
  if(location===mainLocation)product.stock=units
  else{
    product.bins=(product.bins||[]).filter(b=>b.location!==location)
    if(units)product.bins.push({location,units})
  }
}
function inTransit(s,id){
  return (s.transfers||[]).some(t=>t.status==='In transit'&&t.lines.some(l=>l.id===id))
}
function transfer(s,x,id,now){
  s.transfers??=[]
  check(s.transfers.length<2000,'Transfer limit reached.')
  const known=[mainLocation,...s.transfers.flatMap(t=>[t.from,t.to])]
  const location=v=>{
    const name=str(v,60).replace(/\s+/g,' ')
    return known.find(l=>l.toLowerCase()===name.toLowerCase())||name
  }
  const from=location(x.from),to=location(x.to)
  check(from.toLowerCase()!==to.toLowerCase(),'Choose a different destination.')
  check(Array.isArray(x.lines)&&x.lines.length>0&&x.lines.length<=100,'Choose 1 to 100 products.')
  const seen=new Set()
  const lines=x.lines.map(l=>{
    const p=find(s.products,l?.id)
    check(!p.archived&&!p.unlimited&&!seen.has(p.id),'Choose each active, tracked product once.')
    seen.add(p.id)
    const qty=num(l.qty,1000000,1)
    check(qty<=unitsAt(p,from),'Insufficient stock for '+p.name+' at '+from+'.')
    move(p,from,-qty)
    return {id:p.id,name:p.name,sku:p.sku,qty}
  })
  s.transfers.unshift({id,number:'TR-'+String(s.transfers.length+1).padStart(4,'0'),from,to,lines,
    reference:str(x.reference??'',100,true),note:str(x.note??'',500,true),status:'In transit',created:now})
}
export function apply(before,cmd,id,now,original=null){
  check(cmd&&typeof cmd==='object'&&cmd.data&&typeof cmd.data==='object')
  const s=structuredClone(before), x=cmd.data, k=cmd.section
  let receipt=null
  switch(cmd.action){
    case 'transfer':transfer(s,x,id,now);break
    case 'receiveTransfer':case 'cancelTransfer':{
      const t=find(s.transfers||[],x.id)
      check(t.status==='In transit','This transfer is already closed.')
      const received=cmd.action==='receiveTransfer'
      for(const line of t.lines)move(find(s.products,line.id),received?t.to:t.from,line.qty)
      t.status=received?'Received':'Cancelled'
      t.closed=now
      break
    }
    case 'stockCount':{
      const p=find(s.products,x.id)
      check(!p.unlimited&&!p.archived,'Choose an active tracked product.')
      check(p.stock===x.previous,'Stock changed. Check the current quantity.')
      p.stock=num(x.stock,1000000)
      break
    }
    case 'save':case 'archive':{
      check(sections.includes(k))
      const rows=s[k],old=x.id?find(rows,x.id):null
      if(k==='products'&&old&&(cmd.action==='archive'||x.unlimited===true))
        check(!old.bins?.length&&!inTransit(s,old.id),'Return all stock to Main store and close open transfers first.')
      if(cmd.action==='archive'){check(old);old.archived=!old.archived;break}
      const data=record(k,x,rows,x.id)
      if(old)Object.assign(old,data)
      else{check(rows.length<2000,'Catalogue limit reached.');rows.unshift({...data,id,archived:false})}
      break
    }
    case 'settings':{
      const methods=x.methods
      check(Array.isArray(methods)&&methods.length&&methods.length<=3&&new Set(methods).size===methods.length&&methods.every(v=>['Cash','Card','UPI'].includes(v)),'Select a payment method.')
      const prefix=str(x.prefix,8).toUpperCase()
      check(/^[A-Z0-9]+$/.test(prefix)&&['58 mm','80 mm','A4'].includes(x.width),'Check your receipt format or prefix.')
      s.settings={industry:profileFor(x.industry)[0],name:str(x.name,80),phone:phone(x.phone),address:str(x.address,240,true),footer:str(x.footer,200,true),prefix,width:x.width,methods,showSku:x.showSku===true,threshold:num(x.threshold,10000)}
      break
    }
    case 'dropDraft':find(s.drafts,x.id);s.drafts=s.drafts.filter(d=>d.id!==x.id);break
    case 'draft':case 'sale':{
      const sale=quote(s,x)
      if(x.draft){find(s.drafts,x.draft);s.drafts=s.drafts.filter(d=>d.id!==x.draft)}
      if(cmd.action==='draft'){
        check(s.drafts.length<100,'Finish or remove a draft first.')
        s.drafts.unshift({id,...sale,created:now});break
      }
      check(x.confirmed===true&&s.settings.methods.includes(x.method)&&sale.total===x.total,'Review the amount and confirm payment.')
      const amounts=netLines(sale)
      sale.lines.forEach((line,i)=>{
        if(line.custom)return
        const product=find(s.products,line.id)
        if(!line.unlimited)product.stock-=line.qty
        if(product.purchasePrice!=null)line.profit=amounts[i].net-product.purchasePrice*line.qty
      })
      receipt={...sale,method:x.method}
      break
    }
    case 'return':{
      check(original&&original.id===x.id&&!original.ref&&!s.returns.includes(x.id),'This sale cannot be returned.')
      check(x.confirmed===true,'Confirm the separate refund first.')
      for(const line of original.lines){
        if(line.custom||line.unlimited)continue
        const p=find(s.products,line.id)
        p.stock=num(p.stock+line.qty,1000000)
      }
      s.returns.push(x.id)
      receipt={...original,ref:original.number,reason:str(x.reason,200),total:-original.total,
        subtotal:-original.subtotal,reduction:-original.reduction}
      break
    }
    default:throw new InputError('Unknown action.')
  }
  if(receipt)Object.assign(receipt,{id,created:now,shop:s.settings,number:s.settings.prefix+'-'+String(s.next++).padStart(5,'0')})
  check(JSON.stringify(s).length<1000000,'Store data limit reached. Please contact support.')
  return {state:s,receipt}
}

export function sampleStore(industry){
 let s=initial();s.settings.name='Market Studio'
 s.settings.industry=profileFor(industry)[0]
 const examples=[['Journal',90,'Retail'],['Tote bag',120,'Retail'],['Mug',80,'Print'],['T-shirt',340,'Print'],['Mouse',450,'Retail'],['Box pack',180,'Bulk']]
 for(const [i,[name,price,category]] of examples.entries())s=apply(s,{action:'save',section:'products',data:{sku:'DEMO00'+(i+1),name,price:price*100,stock:24,category}},'item'+i,'').state
 return s
}
