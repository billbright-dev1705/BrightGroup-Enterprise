// Shared by the browser widget and the server's Siteverify check.
export function challengeAction(product,action){
  if(action==='portal')return 'desk_portal'
  const prefix=product==='desk'?'desk':'billing'
  return prefix+(action==='recover'?'_recovery':'_auth')
}
