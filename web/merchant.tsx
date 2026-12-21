import {createRoot} from 'react-dom/client'
import {Managed} from './managed'
import {Insights} from './insights'
import {Admin} from './admin'

const app=createRoot(document.getElementById('merchant')!)
if(location.pathname==='/admin/preview'){
 app.render(<><Admin preview api={async()=>{throw Error('Preview is offline.')}} logout={()=>location.assign('/brightbilling')}/><Insights/></>)
}else app.render(<Managed/>)
