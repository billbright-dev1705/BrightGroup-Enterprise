import {Resolver} from 'node:dns/promises'
import {config,rpc} from './database.mjs'
import {fail} from './security.mjs'
export const domainRecord=team=>'brightdesk-verification='+team
export async function verifyDomain(domain,team,owner_id,lookup=new Resolver({timeout:2500,tries:2})){
 if(typeof domain!=='string'||domain.length>240||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)||domain==='gmail.com')fail(400)
 let rows
 try{rows=await lookup.resolveTxt('_brightdesk.'+domain)}catch{fail(400)}
 if(!rows.some(row=>row.join('')===domainRecord(team)))fail(400)
 const r=await rpc(config(process.env),'desk_domain',{team,owner_id,domain_name:domain})
 if(!r?.verified)fail(409)
}
