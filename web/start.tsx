import {hydrateRoot} from 'react-dom/client'
import {Page, type PageId} from './pages'
const root = document.getElementById('root')!
hydrateRoot(root,<Page page={root.dataset.page as PageId}/>)
