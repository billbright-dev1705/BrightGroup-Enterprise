import {createRoot} from 'react-dom/client'
import {Desk} from './desk'

// No auth client or API transport is loaded by the public demo.
async function offline():Promise<never>{throw new Error('Only sample tickets are available here.')}
createRoot(document.getElementById('desk')!).render(
  <Desk demo staffPreview api={offline} email="agent@example.invalid" logout={()=>location.assign('/brightdesk')}/>
)
