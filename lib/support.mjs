import {z} from 'zod'
import {fail} from './security.mjs'
import {verifySignup} from './validation.mjs'
const text=(n=100)=>z.string().trim().min(1).max(n)
const short=z.string().trim().max(120)
const profile=z.strictObject({first:text(),last:text(),company:text(140),phone:z.string().regex(/^[ +()0-9-]{0,24}$/),
 industry:text(),size:text(20),focus:z.array(text()).min(1).max(15)})
const report=z.strictObject({requester:z.email().max(254),subject:text(160),description:text(4000)})
const ticket=report.extend({agent:short,group:short,category:text(),department:short,tags:short,
 status:z.enum(['Open','Pending','Resolved','Closed']),source:z.enum(['Phone','Email','Portal','Walk-in','Chat']),
 priority:z.enum(['Low','Medium','High','Urgent']),impact:text(25),urgency:text(25),type:text(60),
 due:z.iso.datetime(),resolution:z.string().trim().max(3000),watch:z.boolean(),
 tasks:z.array(z.strictObject({name:text(200),done:z.boolean()})).max(60)})
const workspace=z.uuidv4().optional()
const payload=z.discriminatedUnion('op',[
 z.strictObject({op:z.literal('teams')}),
 z.strictObject({op:z.literal('accept'),workspace:z.uuidv4(),invitation:z.uuidv4()}),
 z.strictObject({op:z.literal('add-staff'),name:text(80),email:z.string().trim().toLowerCase().pipe(z.email().max(254))}),
 z.strictObject({op:z.literal('remove-staff'),id:z.uuidv4()}),
 z.strictObject({op:z.literal('profile'),details:profile}),
 z.strictObject({op:z.literal('branding'),published:z.boolean(),logo:z.string().max(47000).regex(/^data:image\/(png|webp|jpeg);base64,[a-zA-Z0-9+/]+={0,2}$/).nullable()}),
 z.strictObject({op:z.literal('load'),workspace,before:z.int().positive().optional()}),
 z.strictObject({op:z.literal('create'),workspace,details:ticket}),
 z.strictObject({op:z.literal('edit'),workspace,id:z.int().positive(),revision:z.int().positive(),details:ticket,note:z.string().trim().max(2000)})
])
export async function service(call,key_hash,body){
 const sku=body.product==='desk'?'desk':'billing'
 const parsed=payload.safeParse(body.data)
 if(!parsed.success)fail(400,'Check all required fields, lengths and email addresses.')
 const data=parsed.data
 if(sku!=='desk'&&(data.workspace||!['load','profile'].includes(data.op)))fail(403)
 if(['edit','create'].includes(data.op)&&['Resolved','Closed'].includes(data.details.status)){
   if(!data.details.resolution)fail(400,'Add a resolution note before closing or resolving a ticket.')
   if(data.details.tasks.some(t=>!t.done))fail(400,'Complete the remaining tasks before closing.')
 }
 const result=await call('support',{key_hash,sku,payload:data})
 if(!result)fail(403,'Check your subscription and workspace access.')
 if(result.problem==='duplicate')fail(409,'This email already has a staff entry. Remove an expired invitation before adding it again.')
 if(result.problem==='self')fail(400,'You already administer this workspace.')
 if(result.conflict)fail(409,'Ticket changed. Refresh before saving.')
 return result
}
export async function portal(c,body,call,limit){
 const parsed=z.strictObject({site:z.uuidv4(),report:report.optional()}).safeParse(body.data)
 if(!parsed.success)fail(400,'Check the support link, email and issue details.')
 const {site,report:fields}=parsed.data
 if(fields){await limit('support:portal');await verifySignup(c,body)}
 const issue=fields?{...fields,source:'Portal',priority:'Medium',status:'Open',category:'General',type:'Incident',
   impact:'Low',urgency:'Low',agent:'',group:'',department:'',tags:'',resolution:'',tasks:[],watch:false,
   due:new Date(Date.now()+86400000).toISOString()}:null
 const result=await call('portal',{site,issue})
 if(!result)fail(404,'This support portal is unavailable.')
 return fields?result:{...result,siteKey:c.captchaSecret?c.siteKey:''}
}
