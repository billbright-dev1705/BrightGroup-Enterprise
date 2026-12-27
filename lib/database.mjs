import {fail} from './security.mjs'

const live='iauwbyvjbjgqeguglhkl'
const site='https://brightgroup-tau.vercel.app'
export function config(env){
  const preview=!!env.VERCEL_ENV&&env.VERCEL_ENV!=='production'
  const read=name=>env[(preview?'BILLINGSYS_STAGING_':'BILLINGSYS_')+name]?.trim()||''
  const ref=preview?read('SUPABASE_PROJECT_REF'):live
  const project='https://'+ref+'.supabase.co'
  const origin=read('ORIGIN')||(preview?'':site)
  const trusted=preview?[env.VERCEL_URL,env.VERCEL_BRANCH_URL].some(host=>host&&origin==='https://'+host&&origin!==site):true
  const db=read('SUPABASE_SECRET'),authKey=read('SUPABASE_PUBLISHABLE')
  const matchesDb=trusted&&/^https:\/\/[a-z0-9.-]+$/.test(origin)&&/^[a-z]{20}$/.test(ref)&&(!preview||ref!==live)
    &&/^sb_secret_[\w-]+$/.test(db)&&/^sb_publishable_[\w-]+$/.test(authKey)
  const ready=matchesDb&&read('EMAIL_DISABLED')!=='true'
  return {db,authKey,matchesDb,origin,ready,project,preview,
    siteKey:read('TURNSTILE_SITE_KEY'),captchaSecret:read('TURNSTILE_SECRET')}
}
export async function rpc(c,action,data){
  if(!c.matchesDb)fail(503,'Workspace connection unavailable.')
  const headers={'Content-Type':'application/json',apikey:c.db}
  const r=await fetch(c.project+'/rest/v1/rpc/billingsys_'+action,{method:'POST',redirect:'error',headers,body:JSON.stringify(data),signal:AbortSignal.timeout(8500)})
  if(r.status===401||r.status===403)fail(503,'Database connection needs administrator attention.')
  if(!r.ok)fail(503,'Storage unavailable. Retry the same request before starting another sale.')
  return r.json()
}
