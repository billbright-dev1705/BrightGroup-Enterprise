import {createRoot} from 'react-dom/client'
import {Desk} from '../desk'

// Isolated from the staff client. The demo's CSP also blocks network connections.
createRoot(document.getElementById('desk')!).render(
  <Desk demo email="demo@example.invalid"
    api={async()=>{throw Error('Demo changes stay in this browser.')}}
    logout={()=>location.assign('/brightdesk')}/>
)
