import {useState, type ReactNode} from 'react'
import {Eye, EyeOff, Clock3} from 'lucide-react'

export function Access({desk=false,trial=false,children}:{desk?:boolean,trial?:boolean,children:ReactNode}){
 return <main className="access">
   <a className="wordmark" href={desk?'/brightdesk':'/brightbilling'}>
     <img src="/assets/elloling-el.svg" width="34" height="34" alt=""/>
     <img className="elName" src="/assets/elloling-wordmark.svg" width="111" height="17" alt="Elloling"/>
     <span>{desk?'Bright Desk':'Bright Billing'}</span>
   </a>
   <section className="authPanel">
     {children}
     {trial&&<div className="trialNotice"><Clock3 aria-hidden="true"/><div><strong>7-day free trial</strong>
       <small>{desk?'Desk Subscription locks after 7 days if unpaid. ₹399/month. Enterprise is exempt.':'Unpaid trial workspaces lock after 7 days. Billing Plus is ₹399/month.'}</small>
       {desk&&<a className="planContact" href="/brightdesk#pricing">Plans and Enterprise contact</a>}
     </div></div>}
   </section>
   <div className="legal"><a href="/help.html#privacy">Privacy</a> · <a href="/help.html#terms">Terms</a></div>
 </main>
}

export function Password({signup=false,maxLength=256}:{signup?:boolean,maxLength?:number}){
 const [visible,show]=useState(false)
 return <div className="passwordField">
   <label>Password<input type={visible?'text':'password'} name="password" autoComplete={signup?'new-password':'current-password'} minLength={signup?12:1} maxLength={signup?72:maxLength} required/></label>
   <button type="button" className="bare" aria-label={visible?'Hide password':'Show password'} onClick={()=>show(!visible)}>{visible?<EyeOff/>:<Eye/>}</button>
 </div>
}
