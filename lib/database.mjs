import {fail} from './security.mjs'

export const project='https://iauwbyvjbjgqeguglhkl.supabase.co'
// Supabase's legacy public anon identifier, used only by server-side user-scoped calls.
export const publicKey=process.env.BILLINGSYS_SUPABASE_PUBLISHABLE?.trim()||"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlhdXdieXZqYmpncWVndWdsaGtsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMTI4MDEsImV4cCI6MjExMjg4ODgwMX0.X8mq8gyw-JWiiZFyxJDjtMCEBgDBl-Gg7HhTh_LRjek"
const base=project+'/rest/v1/rpc/billingsys_'
export function config(env){
  // The general Vercel integration can belong to another project. Never mix pairs.
  const dedicated=env.BILLINGSYS_SUPABASE_SECRET?.trim()
  const db=(dedicated||(env.SUPABASE_PROJECT_REF?.trim()===new URL(base).hostname.split('.')[0]&&(env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY))||'').trim()
  const matchesDb=dedicated?dedicated.startsWith('sb_secret_'):!env.SUPABASE_PROJECT_REF||env.SUPABASE_PROJECT_REF.trim()===new URL(base).hostname.split('.')[0]
  const origin=env.BILLINGSYS_ORIGIN||'https://brightgroup-tau.vercel.app'
  const authKey=env.BILLINGSYS_SUPABASE_PUBLISHABLE?.trim()||publicKey
  const ready=Boolean(matchesDb&&db&&env.BILLINGSYS_EMAIL_DISABLED!=='true')
  return {db,authKey,matchesDb,origin,ready}
}
export async function rpc(c,action,data){
  const headers={'Content-Type':'application/json',apikey:c.db}
  if(!c.db.startsWith('sb_secret_'))headers.Authorization='Bearer '+c.db
  const r=await fetch(base+action,{method:'POST',redirect:'error',headers,body:JSON.stringify(data),signal:AbortSignal.timeout(8500)})
  if(r.status===401||r.status===403)fail(503,'Database connection needs administrator attention.')
  if(!r.ok)fail(503,'Storage unavailable. Retry the same request before starting another sale.')
  return r.json()
}
