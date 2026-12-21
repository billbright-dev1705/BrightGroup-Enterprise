export type Kind='products'|'customers'|'discounts'|'notes'|'campaigns'|'markets'
export type Row={purchasePrice?:number|null,vendor?:string,bins?:{location:string,units:number}[],unlimited?:boolean,id:string,name:string,archived:boolean,sku:string,price:number,stock:number,category:string,phone:string,email:string,company:string,description:string,kind:string,value:number}
export type Transfer={id:string,number:string,from:string,to:string,lines:{id:string,sku:string,name:string,qty:number}[],reference:string,note:string,status:'In transit'|'Received'|'Cancelled',created:string,closed?:string}
export const mainLocation:string
export function unitsAt(product:Row,location:string):number
export type Settings={industry?:string,name:string,address:string,phone:string,prefix:string,footer:string,width:string,showSku:boolean,threshold:number,methods:string[]}
export type Custom={id:string,qty:number,custom:true,name:string,price:number}
export type Line={id:string,qty:number,custom?:false}|Custom
type Details={reference?:string,referenceLabel?:string,note?:string,tags?:string}
export type Sale=Details&{lines:Line[],customer?:string,campaign?:string,market?:string,discount?:string,draft?:string}
export type Summary=Details&{lines:(Line&{name:string,sku:string,price:number,profit?:number})[],customer?:Row,campaign?:Row,market?:Row,discount?:Row,subtotal:number,reduction:number,total:number}
export function netLines(order:Receipt):{net:number,profit:number|null}[]
export type Receipt=Summary&{id:string,number:string,created:string,method:string,shop:Settings,ref?:string,reason?:string}
export type State=Record<Kind,Row[]>&{settings:Settings,next:number,returns:string[],drafts:(Summary&{created:string,id:string})[],transfers?:Transfer[]}
export type Command={action:string,section?:Kind,data:object}
export function initial():State
export function quote(state:State,data:Sale):Summary
export function apply(state:State,cmd:Command,id:string,now:string,original?:Receipt):{state:State,receipt:Receipt|null}

export function sampleStore(industry?:string):State
