import {hash,fail} from './security.mjs'

// Keep the private path out of public bundles, discoverable redirects and the sitemap.
// This check is only for routing. Authentication is enforced independently.
export const consoleOrigin='https://brightgroup-tau.vercel.app'
const pathId='09e9b4d60dec0dfb42f71beabd76fccac108ad8c1b7bc64af1bee431b37cba76'
const accountId='7962ed9247210724865351b5b44f6bd6c7984902bd1ca2f372b2531f8558a61e'
const exclusive=new Set(['link','owner','factor','overview','register','approve','reject'])
export const ownerAddress=email=>typeof email==='string'&&hash(email.trim().toLowerCase())===accountId
export function correctEntry(path,host){
 return 'https://'+host===consoleOrigin&&typeof path==='string'&&hash(path)===pathId
}
export function entryFor(req){
 const path=(req.url||'').split('?')[0]
 const slug=req.query?.consoleEntry
 if(path.startsWith('/billingsys/')&&!['/billingsys/create','/billingsys/email'].includes(path))return path
 if(slug!==undefined)return typeof slug==='string'?'/billingsys/'+slug:'invalid'
 return ''
}
export function consoleRequest(req){
 const action=req.body?.action,path=req.headers['x-platform-entry']
 if(path===undefined&&!exclusive.has(action))return false
 if(!correctEntry(path,req.headers.host)||req.headers.origin!==consoleOrigin||
   !(exclusive.has(action)||['session','logout'].includes(action)))fail(403,'You are not authorized.')
 return true
}
