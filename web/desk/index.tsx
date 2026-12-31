import {mount} from './workspace'
declare function request(action:string,data?:object):Promise<any>
void mount(request)
