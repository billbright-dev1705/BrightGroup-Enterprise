import {fail} from './security.mjs'

export const project='https://iauwbyvjbjgqeguglhkl.supabase.co'
// Dedicated keys only. The marketplace integration belongs to a separate staging project.
export const publicKey=process.env.BILLINGSYS_SUPABASE_PUBLISHABLE?.trim()||''
const base=project+'/rest/v1/rpc/billingsys_'
export function config(env){
  const db=env.BILLINGSYS_SUPABASE_SECRET?.trim()||''
  const authKey=env.BILLINGSYS_SUPABASE_PUBLISHABLE?.trim()||''
  const matchesDb=db.startsWith('sb_secret_')
  const origin=env.BILLINGSYS_ORIGIN||'https://brightgroup-tau.vercel.app'
  const ready=matchesDb&&authKey.startsWith('sb_publishable_')&&env.BILLINGSYS_EMAIL_DISABLED!=='true'
  return {db,authKey,matchesDb,origin,ready}
}
export async function rpc(c,action,data){
  const headers={'Content-Type':'application/json',apikey:c.db}
  if(!c.db.startsWith('sb_secret_'))fail(503,'Service unavailable.')
  const r=await fetch(base+action,{method:'POST',redirect:'error',headers,body:JSON.stringify(data),signal:AbortSignal.timeout(8500)})
  if(r.status===401||r.status===403)fail(503,'Database connection needs administrator attention.')
  if(!r.ok)fail(503,'Storage unavailable. Retry the same request before starting another sale.')
  return r.json()
}
