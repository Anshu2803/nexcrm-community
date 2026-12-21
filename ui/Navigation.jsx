import {useState} from 'react'
import {Link} from 'react-router-dom'
import {Star,Layers3,ChevronDown,X,PanelLeft} from 'lucide-react'
const spaces={
  'All tools':null,
  'Sales':['Sales','Activities'],
  'Support':['Support','Activities','contacts','accounts','products'],
  'Marketing':['campaigns','leads','contacts','accounts','Activities'],
  'Operations':['Commerce','Activities','accounts','contacts','cases']
}
function stored(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}
}
export function useNavigation(m,routes,nav){
  const key='nx-layout-'+m.actor
  const [prefs,update]=useState(()=>stored(key,{space:'All tools',pins:[],compact:false}))
  const [closed,toggle]=useState([])
  const patch=p=>{
    update({...prefs,...p})
    try{localStorage.setItem(key,JSON.stringify({...prefs,...p}))}catch{/* In-memory layout */}
  }
  const allowed=spaces[prefs.space]
  const visible=nav.map(([heading,links])=>[heading,links.filter(k=>!allowed||heading==='Company'||heading==='Workspace'||allowed.includes(k)||allowed.includes(heading))]).filter(([,links])=>links.length)
  const label=({section,id})=>{
    if(!routes[section]||!m.admin&&['purchases','vendors','settings'].includes(section))return ''
    if(!id)return routes[section][0]
    if(section==='reports')return id==='custom'?'Custom report':id
    const rows=section==='accounts'?[...m.accounts,...m.contacts]:section==='forecast'?m.deals:section==='cases'?m.crm_cases:section==='documents'?m.docs:m[section]
    const record=Array.isArray(rows)&&rows.find(r=>r.id===id)
    return record?.name||record?.title
  }
  const favorite={section:m.section,id:m.id}
  const same=p=>p.section===m.section&&p.id===m.id
  const pinned=prefs.pins.some(same)
  const pin=label(favorite)?<button className="pin" aria-pressed={pinned} title={pinned?'Unpin this view':'Pin this view'} onClick={()=>{
    patch({pins:pinned?prefs.pins.filter(p=>!same(p)):[favorite,...prefs.pins].slice(0,12)})
    m.notify(pinned?'Removed from favorites':'Pinned to favorites')
  }}><Star size={19} fill={pinned?'currentColor':'none'}/></button>:null
  const selector=<div className="space-picker"><Layers3 size={15}/><select aria-label="Teamspace" value={prefs.space} onChange={e=>patch({space:e.target.value})}>
    {Object.keys(spaces).map(k=><option key={k}>{k}</option>)}</select><ChevronDown size={14}/></div>
  const pins=prefs.pins.length?<section><h3>Favorites</h3>{prefs.pins.map((p,i)=>label(p)&&<div className="favorite" key={i}>
    <Link to={m.url(p.section,p.id)}><Star size={13}/><span>{label(p)}</span></Link>
    <button title="Unpin" onClick={()=>patch({pins:prefs.pins.filter(item=>item!==p)})}><X size={14}/></button>
  </div>)}</section>:null
  const density=<button aria-pressed={prefs.compact} title="Toggle compact layout" className="density" onClick={()=>patch({compact:!prefs.compact})}><PanelLeft size={17}/></button>
  function heading(k){
    const open=!closed.includes(k)
    return <h3><button aria-expanded={open} onClick={()=>toggle(open?[...closed,k]:closed.filter(t=>t!==k))}>{k}<ChevronDown size={12}/></button></h3>
  }
  return {pin,selector,pins,density,heading,closed,visible,compact:prefs.compact}
}
