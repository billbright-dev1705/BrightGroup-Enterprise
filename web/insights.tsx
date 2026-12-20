import {Analytics} from '@vercel/analytics/react'
export function Insights(){
 return <Analytics mode="production" beforeSend={event=>{
   const url=new URL(event.url,location.origin)
   if(event.type!=='pageview'||url.origin!==location.origin)return null
   return {...event,url:url.origin+url.pathname}
 }}/>
}
