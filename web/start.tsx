import {hydrateRoot} from 'react-dom/client'
import {Page, type PageId} from './pages'
import {Insights} from './insights'
const root = document.getElementById('root')!
hydrateRoot(root,<><Page page={root.dataset.page as PageId}/><Insights/></>)
