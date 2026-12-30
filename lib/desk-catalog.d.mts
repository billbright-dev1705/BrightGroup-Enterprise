export const catalog:Record<string,Record<string,string[]>>
export const kinds:string[],conditions:string[],workTypes:string[],categories:string[]
export function validPath(category:string,subcategory?:string,item?:string):boolean
export function suggestedPriority(impact:string,urgency:string):string
