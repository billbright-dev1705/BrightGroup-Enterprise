import {z} from 'zod'
import {fail} from './security.mjs'
const name=z.string().trim().min(1).max(120).regex(/^[^\p{Cc}]+$/u)
const email=z.email().max(254).transform(v=>v.toLowerCase())
const phone=z.string().trim().max(22).regex(/^\+?[0-9 ()-]+$/)
 .transform(v=>v.replace(/[ ()-]/g,'')).pipe(z.string().regex(/^(?:\d{10}|\+[1-9]\d{7,14})$/))
const optional=field=>z.union([z.literal(''),field]).default('')
const requester=z.strictObject({customer:optional(name),phone:optional(phone),email:optional(email)})
 .refine(v=>v.customer||v.email||v.phone)
const technician=z.strictObject({name,phone,email})
export function deskContact(input,staff=false){
 const result=(staff?technician:requester).safeParse(input)
 if(!result.success)fail(400)
 return result.data
}
