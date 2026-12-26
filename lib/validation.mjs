import {challengeAction} from './challenge.mjs'
import {z} from 'zod'
import {fail} from './security.mjs'

const record=z.record(z.string(),z.unknown())
export const staffRequest=z.strictObject({action:z.string().regex(/^[a-z-]{2,24}$/),data:record})
const fields={
  login:{email:z.string().max(254),password:z.string().max(256)},
  link:{email:z.string().max(254)},owner:{code:z.string().max(256)},
  factor:{code:z.string().regex(/^\d{6}$/)},open:{months:z.union([z.literal(1),z.literal(6)])},
  read:{before:z.int().positive().nullable().optional()},
  write:{version:z.int().nonnegative(),request:z.uuidv4(),command:z.strictObject({action:z.string().max(64),storeId:z.union([z.literal(''),z.uuidv4()]).optional(),
    section:z.string().max(48).optional(),data:record})},
  cancel:{id:z.uuidv4()}
}
const guard={consent:z.boolean().optional(),captcha:z.string().max(2048).optional()}
const payment={...fields.cancel,utr:z.string().regex(/^\d{12}$/)}
const schemas={...fields,providers:{},google:guard,invoice:fields.cancel,signup:{...fields.login,...guard,name:z.string().trim().min(1).max(80).optional()},
  login:{...fields.login,...guard},start:{},desk:{data:record},portal:{data:record,...guard},recover:{...fields.link,...guard},reset:{code:z.string().max(256),password:z.string().max(72)},exchange:fields.owner,
  session:{},logout:{},overview:{},plan:{},reject:fields.cancel,submit:payment,
  approve:{...payment,confirmed:z.literal(true),matched:z.int().positive()}}
const actions=new Map(Object.entries(schemas).map(([action,shape])=>[action,
  z.strictObject({channel:z.literal('email'),product:z.enum(['billing','desk']).optional(),action:z.literal(action),...shape})]))
export function validateBilling(body){
  if(!actions.get(body?.action)?.safeParse(body).success)fail(400,'Invalid submission.')
}

export async function verifySignup(c,body,send=fetch){
  if(body.consent!==true)fail(400,'Please review and accept the privacy notice.')
  if(!c.siteKey||!c.captchaSecret)fail(503,'Account verification is temporarily unavailable.')
  if(!body.captcha||body.captcha.length>2048)fail(400,'Complete the security check.')
  const response=await send('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
    method:'POST',body:new URLSearchParams({secret:c.captchaSecret,response:body.captcha}),
    redirect:'error',signal:AbortSignal.timeout(6000)})
  if(!response.ok)fail(503,'Account verification is temporarily unavailable.')
  const result=await response.json()
  if(result.success!==true||result.hostname!==new URL(c.origin).hostname||result.action!==challengeAction(body.product,body.action))
    fail(400,'Complete the security check again.')
}
