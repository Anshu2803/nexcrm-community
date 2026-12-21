import {useEffect,useState,useRef} from 'react'
import {Download,X} from 'lucide-react'

let offer=null
const changed=()=>window.dispatchEvent(new Event('nex-install-state'))
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true
if(typeof window!=='undefined'&&import.meta.env.MODE!=='showcase'&&location.protocol!=='file:'){
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();offer=e;changed()})
  window.addEventListener('appinstalled',()=>{offer=null;changed()})
  if('serviceWorker' in navigator&&window.isSecureContext){
    navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).catch(()=>{})
  }
}

export default function Install(){
  const ref=useRef(null)
  const [hidden,hide]=useState(standalone)
  const [busy,setBusy]=useState(false)
  useEffect(()=>{
    const check=()=>hide(standalone())
    const done=()=>{hide(true);ref.current?.close()}
    window.addEventListener('nex-install-state',check)
    window.addEventListener('appinstalled',done)
    return ()=>{window.removeEventListener('nex-install-state',check);window.removeEventListener('appinstalled',done)}
  },[])
  async function install(){
    if(!offer){ref.current.showModal();return}
    const prompt=offer
    offer=null
    setBusy(true)
    try{
      await prompt.prompt()
      const result=await prompt.userChoice
      if(result.outcome==='accepted')hide(true)
    }catch{ref.current?.showModal()}
    finally{setBusy(false)}
  }
  if(hidden)return null
  return <>
    <button type="button" className="install" disabled={busy} onClick={install}><Download size={16}/>Install app</button>
    <dialog className="install-dialog" aria-labelledby="install-title" ref={ref}>
      <div><h2 id="install-title">Install Nex CRM</h2><button type="button" aria-label="Close instructions" onClick={()=>ref.current.close()}><X size={20}/></button></div>
      <p>Open your company’s CRM address in a regular browser window. If the app is already installed, look for Nex CRM on your device.</p>
      <p><b>Desktop or Android</b><br/>In Chrome or Edge, use the install icon in the address bar or the browser menu. On Android this may appear under Add to Home screen.</p>
      <p><b>iPhone or iPad</b><br/>Open the site in Safari. Tap Share, then Add to Home Screen. Enable Open as Web App if shown.</p>
      <p>Use your work sign-in. Open Sync & backup while connected and enable offline work on your own device.</p>
    </dialog>
  </>
}
