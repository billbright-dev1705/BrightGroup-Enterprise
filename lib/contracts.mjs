import {z} from 'zod'
import {fail} from './security.mjs'

const email=z.string().trim().max(254),password=z.string().min(1).max(256)
const id=z.uuidv4(),utr=z.string().regex(/^\d{12}$/)
const code=z.string().min(10).max(256)
const empty={},login={email,password}
const command=z.strictObject({
 action:z.enum(['createStore','save','archive','settings','transfer','receiveTransfer','cancelTransfer',
   'stockCount','dropDraft','abandon','checkout','draft','sale','return']),
 section:z.string().max(40).optional(),storeId:z.union([z.literal(''),id]).optional(),
 // Each operation's values and business rules are validated again by retail.apply.
 data:z.record(z.string(),z.unknown())
})
const shapes={
 providers:empty,google:empty,session:empty,logout:empty,overview:empty,plan:empty,
 login,signup:login,register:login,link:{email},exchange:{code},owner:{code},
 factor:{code:z.string().regex(/^\d{6}$/)},
 read:{before:z.number().int().positive().optional()},
 write:{command,version:z.number().int().nonnegative(),request:id},
 open:{months:z.union([z.literal(1),z.literal(6)])},cancel:{id},submit:{id,utr},
 approve:{id,utr,matched:z.number().int().positive(),confirmed:z.literal(true)},reject:{id}
}
const billing=z.discriminatedUnion('action',Object.entries(shapes).map(([name,fields])=>
 z.strictObject({action:z.literal(name),channel:z.literal('email'),...fields})))
const staff=z.strictObject({action:z.string().regex(/^[a-z-]{2,24}$/),data:z.record(z.string(),z.unknown())})
export function validate(scope,input){
 const result=(scope==='billing'?billing:staff).safeParse(input)
 if(!result.success)fail(400,'Invalid request.')
 return result.data
}
