import {useMemo,useState,type ReactNode} from 'react'
import {CalendarDays,ChartColumn,Download,MapPin,ScanBarcode,Settings,ArrowRight,Boxes} from 'lucide-react'
import {netLines,type Receipt} from '../lib/retail.mjs'

type Money=(value:number)=>string
type Props={
 orders:Receipt[],cash:Money,download:(rows:(string|number)[][],name:string)=>void,
 pos?:{store:string,open:()=>void,units:number,inventory:()=>void,settings:()=>void,analytics:()=>void,quick:ReactNode}
}
const day=86400000,hour=3600000,ist=5.5*hour
const periods=[[1,'Today'],[7,'Last 7 days'],[30,'Last 30 days'],[0,'All time']] as const
const formatDate=(t:number,year=false)=>new Date(t+ist).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:year?'2-digit':undefined,timeZone:'UTC'})
const sum=(rows:Receipt[],field:'subtotal'|'total'|'reduction'='total')=>rows.reduce((n,r)=>n+r[field],0)
const labels={total:'Net sales',gross:'Gross sales',orders:'Orders',refunds:'Returns',discounts:'Discounts',profit:'Gross profit',average:'Average order value'}
type Measure=keyof typeof labels
type Product={id:string,name:string,sku:string,units:number,net:number,profit:number,covered:number,lines:number}
function stats(rows:Receipt[]){
 const sales=rows.filter(r=>!r.ref)
 const products=new Map<string,Product>()
 let profit=0,covered=0,lines=0,coveredNet=0
 for(const order of rows){
   const amounts=netLines(order)
   order.lines.forEach((line,i)=>{
     const p=products.get(line.id)??{id:line.id,name:line.name,sku:line.sku,units:0,net:0,profit:0,covered:0,lines:0}
     const amount=amounts[i]
     p.units+=line.qty*(order.ref?-1:1)
     p.net+=amount.net
     p.lines++;lines++
     if(amount.profit!=null){
       p.profit+=amount.profit;profit+=amount.profit;coveredNet+=amount.net
       p.covered++;covered++
     }
     products.set(line.id,p)
   })
 }
 return {total:sum(rows),gross:sum(sales,'subtotal'),discounts:sum(sales,'reduction'),orders:sales.length,
   refunds:-sum(rows.filter(r=>r.ref))||0,average:sales.length?Math.round(sum(sales)/sales.length):0,
   profit,covered,lines,coveredNet,products:[...products.values()].sort((a,b)=>b.net-a.net)}
}
function report(orders:Receipt[],days:number){
 const now=Date.now(),today=Math.floor((now+ist)/day)*day-ist
 const first=orders.reduce((n,r)=>Math.min(n,Date.parse(r.created)),now)
 const length=days||Math.floor((now+ist)/day)-Math.floor((first+ist)/day)+1
 const start=days?today-(days-1)*day:Math.floor((first+ist)/day)*day-ist
 const step=days===1?hour:day*Math.max(1,Math.ceil(length/60))
 const count=Math.max(1,Math.floor((now-start)/step)+1)
 const group=(from:number)=>{
   const end=from+now-start
   const rows=orders.filter(r=>{const t=Date.parse(r.created);return t>=from&&t<=end})
   const bins=Array.from({length:count},()=>[] as Receipt[])
   for(const row of rows)bins[Math.floor((Date.parse(row.created)-from)/step)].push(row)
   const points=bins.map((bin,i)=>{
     const t=from+i*step
     const label=days===1?String(i).padStart(2,'0')+':00':formatDate(t,length>365)
     return {...stats(bin),label,range:step<=day?label:label+' – '+formatDate(Math.min(end,t+step-1),length>365)}
   })
   return {rows,points,values:stats(rows),range:days===1?formatDate(from):formatDate(from,true)+' – '+formatDate(end,true)}
 }
 return {current:group(start),previous:days?group(start-days*day):null}
}
type Group=ReturnType<typeof report>['current']
function points(values:number[],min:number,max:number){
 const x=(i:number)=>values.length===1?50:100*i/(values.length-1)
 return values.map((v,i)=>[x(i),100-(v-min)*100/(max-min||1)])
}
function Spark({values}:{values:number[]}){
 const series=points(values.length===1?[...values,...values]:values,Math.min(0,...values),Math.max(0,...values))
 return <svg className="spark" viewBox="0 -5 100 110" preserveAspectRatio="none" aria-hidden="true">
   <polyline fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" points={series.join(' ')}/>
 </svg>
}
function Chart({data,prior,measure,cash}:{data:Group,prior:Group|null,measure:Measure,cash:Money}){
 const [focus,hover]=useState<number|null>(null)
 const values=data.points.map(p=>p[measure]),prev=prior?.points.map(p=>p[measure])||[]
 const high=Math.max(0,...values,...prev),low=Math.min(0,...values,...prev)
 const step=Math.max(1,Math.ceil((high-low||400)/4))
 const floor=Math.floor(low/step)*step,top=Math.ceil(high/step)*step||(!low?4*step:0)
 const path=points(values,floor,top),old=points(prev,floor,top)
 const index=focus!=null&&focus<values.length?focus:null
 const compact=(n:number)=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR',notation:'compact',maximumFractionDigits:2})
 return <div className="salesChart">
   <div className="plot">
    {!data.rows.length&&!prior?.rows.length&&<small className="noSales">No transactions in this period</small>}
    {Array.from({length:Math.round((top-floor)/step)+1},(_,i)=><div key={i} className="gridLine" style={{top:i*step*100/(top-floor)+'%'}}><span>{compact(top-i*step)}</span></div>)}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-label={labels[measure]+' over time'} role="img">
     {old.length>0&&<polyline fill="none" stroke="#88c9fa" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" points={old.join(' ')}/>}
     <polyline fill="none" stroke="#0889ee" vectorEffect="non-scaling-stroke" points={path.join(' ')}/>
    </svg>
    {path.map(([x,y],i)=><button key={i} aria-label={data.points[i].range+' '+cash(values[i])+(prior?', previous '+cash(prev[i]):'')}
     style={{left:x+'%',width:(path.length===1?100:Math.min(30,100/(path.length-1)))+'%'}}
     onPointerEnter={()=>hover(i)} onPointerLeave={()=>hover(null)} onFocus={()=>hover(i)} onBlur={()=>hover(null)} onClick={()=>hover(i)}>
     {(index===i||path.length===1)&&<i style={{top:y+'%'}}/>}
    </button>)}
    {index!==null&&<div className="plotTip" style={{left:Math.min(80,Math.max(20,path[index][0]))+'%'}}>
     {data.points[index].range} <b>{cash(values[index])}</b>{prior&&<small>Previous {cash(prev[index])}</small>}
    </div>}
    <div className="axis">{data.points.map((p,i)=>i===0||i===path.length-1||i===Math.floor(path.length/2)&&path.length>3?<span key={i}>{p.label}</span>:null)}</div>
   </div>
   <div className="chartKey"><span>{data.range}</span>{prior&&<span>{prior.range}</span>}</div>
 </div>
}

export function Reports({orders,cash,download,pos}:Props){
 const [days,period]=useState(pos?30:1),[compare,setCompare]=useState(true)
 const [measure,setMeasure]=useState<'total'|'gross'>('total')
 const {current,previous}=useMemo(()=>report(orders,days),[orders,days])
 const prior=!pos&&compare?previous:null
 const {rows,values:v}=current
 function metric(key:Measure){
   const value=v[key],before=prior?.values[key],unknown=key==='profit'&&!v.covered
   const partialProfit=key==='profit'&&(unknown||prior?.values.covered!==prior?.values.lines||v.covered!==v.lines)
   const percentage=before&&!partialProfit?
     Math.round((value-before)*1000/Math.abs(before))/10:null
   return <div className="metric" key={key}><h2>{labels[key]}</h2>
    <div className="metricRow"><strong>{unknown?'—':key==='orders'?value:cash(value)}</strong>
    {!unknown&&key!=='profit'&&<Spark values={current.points.map(p=>p[key])}/>}</div>
    {prior&&<small>{percentage===null?'No comparison':(percentage>0?'↑ ':percentage<0?'↓ ':'')+Math.abs(percentage)+'% vs previous'}</small>}
   </div>
 }
 const selector=<label className="period"><CalendarDays/><select aria-label="Report period" value={days} onChange={e=>period(Number(e.target.value))}>
   {periods.map(([value,label])=><option key={value} value={value}>{label}</option>)}
 </select></label>
 if(pos)return <div className="reports posReport">
  <div className="spread heading"><h1><ScanBarcode/>Point of sale</h1><div className="tools">
    <button onClick={pos.inventory}><Boxes/>View inventory</button><button onClick={pos.settings}><Settings/>Store settings</button></div></div>
  <section className="reportCard registerCard">
   <div className="spread"><div><small><MapPin/> Main store</small><h2>{pos.store}</h2></div>
   <button className="primary" onClick={pos.open}>{pos.units?'Resume sale ('+pos.units+')':'Open register'}<ArrowRight/></button></div>
   {pos.quick}
  </section>
  <div className="spread"><h2>Analytics</h2>{selector}</div>
  <section className="reportCard"><h2>Gross sales</h2><strong className="salesFigure">{cash(v.gross)}</strong>
   <Chart data={current} prior={null} measure="gross" cash={cash}/>
  </section>
  <div className="kpis">{metric('orders')}{metric('discounts')}{metric('refunds')}</div>
  <button className="link" onClick={pos.analytics}>View full analytics <ArrowRight/></button>
 </div>
 const breakdown=[['Gross sales',v.gross],['Discounts',-v.discounts||0],['Returns',-v.refunds||0],['Net sales',v.total]] as const
 const methods=['Cash','UPI','Card'].map((name,i)=>{
   const paid=rows.filter(r=>r.method===name)
   return {name,color:['#0889ee','#8161df','#16ac94'][i],amount:sum(paid.filter(r=>!r.ref)),net:sum(paid)}
 })
 const paid=v.gross-v.discounts
 let cursor=0
 const slices=methods.map(m=>{
   const start=cursor
   cursor+=paid?100*m.amount/paid:0
   return m.color+' '+start+'% '+cursor+'%'
 })
 const maxProduct=Math.max(1,...v.products.map(p=>Math.abs(p.net)))
 return <div className="reports">
   <div className="spread heading"><h1><ChartColumn/>Analytics</h1>
   <button disabled={!rows.length} onClick={()=>download([['Receipt','Timestamp UTC','Payment','Subtotal INR','Discount INR','Net INR','Market','Campaign','Reference type','Reference'],...rows.map(r=>[r.number,r.created,r.method,r.subtotal/100,r.reduction/100,r.total/100,r.market?.name||'',r.campaign?.name||'',r.referenceLabel||'',r.reference||''])],'billingsys-sales')}><Download/>Export CSV</button></div>
   <div className="tools reportFilters">{selector}
    {days!==0&&<select aria-label="Compare with" value={compare?'yes':'no'} onChange={e=>setCompare(e.target.value==='yes')}>
     <option value="yes">{days===1?'Compare with yesterday':'Compare previous '+days+' days'}</option><option value="no">No comparison</option>
    </select>}
    <small>INR · IST{prior?' · Compared through the same time of day':''}</small>
   </div>
   <div className="kpis">{metric('total')}{metric('orders')}{metric('average')}{metric('profit')}</div>
   {v.covered<v.lines&&<small className="coverage">Gross profit includes {v.covered} of {v.lines} sold or returned lines. Items without a cost recorded at checkout are excluded.</small>}
   <div className="reportGrid">
    <section className="reportCard"><div className="spread"><h2>{labels[measure]} over time</h2>
      <select aria-label="Chart metric" value={measure} onChange={e=>setMeasure(e.target.value as 'total'|'gross')}><option value="total">Net sales</option><option value="gross">Gross sales</option></select></div>
     <strong className="salesFigure">{cash(v[measure])}</strong>
     <Chart data={current} prior={prior} measure={measure} cash={cash}/>
    </section>
    <section className="reportCard"><h2>Sales breakdown</h2>
     <div className="breakdown">{breakdown.map(([label,val])=><div className="spread" key={label}>{label}<b>{cash(val)}</b></div>)}</div>
     <div className="spread marginStat">Gross margin <b>{v.coveredNet>0?(100*v.profit/v.coveredNet).toFixed(1)+'%':'—'}</b></div>
     <small>After discounts and returns, for items with recorded costs.</small>
    </section>
    <section className="reportCard"><h2>Sales by product</h2>
     {v.products.length?<div className="productStats"><table><thead><tr><th>Product</th><th>Net units</th><th>Net sales</th><th>Gross profit</th></tr></thead>
     <tbody>{v.products.map(p=><tr key={p.id}><td>{p.name}<small>{p.sku||'Custom item'}</small><i style={{width:100*Math.abs(p.net)/maxProduct+'%'}}/></td>
      <td>{p.units}</td><td>{cash(p.net)}</td><td>{p.covered?cash(p.profit)+(p.covered<p.lines?'*':''):'—'}</td></tr>)}</tbody></table></div>:<p>No products sold or returned in this period.</p>}
     {v.products.some(p=>p.covered&&p.covered<p.lines)&&<small>* Only includes lines with a recorded cost.</small>}
    </section>
    <section className="reportCard"><h2>Payment breakdown</h2>
     <div className="payRing" style={{background:paid?'conic-gradient('+slices.join(',')+')':'#eef0f2'}}><div><small>Collected</small><b>{cash(paid)}</b></div></div>
     {methods.map(m=><div key={m.name} className="spread methodStat"><span><i style={{background:m.color}}/>{m.name}</span><b>{cash(m.net)}</b></div>)}
     <small>Ring shows collections. Totals by method include refunds.</small>
    </section>
   </div>
   <details className="reportCard"><summary>Daily net sales · IST</summary>
   {rows.length?[...rows.reduce((map,r)=>{
     const date=formatDate(Date.parse(r.created),true)
     return map.set(date,(map.get(date)||0)+r.total)
   },new Map<string,number>())].map(([date,value])=><div className="record" key={date}>{date}<b>{cash(value)}</b></div>):<p>No transactions in this period.</p>}</details>
 </div>
}
