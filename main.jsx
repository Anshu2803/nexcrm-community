import {createRoot} from 'react-dom/client'
import {BrowserRouter,HashRouter} from 'react-router-dom'
import Root from './App'
createRoot(document.getElementById('root')).render(import.meta.env.MODE==='showcase'||location.protocol==='file:'?
  <HashRouter><Root/></HashRouter>:<BrowserRouter><Root/></BrowserRouter>)
