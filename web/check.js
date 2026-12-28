// Shared by the three sign-in screens. Leave the widget outside React-managed
// children and never put the response into a URL or persistent storage.
;(() => {
 const {site,action}=document.currentScript.dataset
 let api,box,id,token=''
 function mount(){
   const next=document.querySelector('[data-security-check]')
   if(next===box)return
   if(id!==undefined)api.remove(id)
   box=next
   token=''
   id=undefined
   if(!box||!api)return
   id=api.render(box,{sitekey:site,action,size:'compact','response-field':false,
     callback:value=>{token=value},
     'expired-callback':()=>{token=''},
     'error-callback':()=>{token=''}
   })
 }
 window.verifySignIn=()=>{
   if(!token)throw Error('Complete the security check. If it does not load, refresh this page.')
   const answer=token
   token=''
   api.reset(id)
   return {'X-Human-Check':answer}
 }
 const script=document.createElement('script')
 script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
 script.onload=()=>{
   api=window.turnstile
   new MutationObserver(mount).observe(document.documentElement,{childList:true,subtree:true})
   mount()
 }
 script.onerror=()=>{
   const node=document.querySelector('[data-security-check]')
   if(node)node.textContent='Verification failed to load. Refresh this page to retry.'
 }
 document.head.append(script)
})()
