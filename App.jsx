import Tour from './ui/Tour'
import Agent from './ui/Agent'
import {migrateAccounts} from './lib/accounts'
import {TeamMessages,Approvals,Reminders} from './ui/Collaboration'
import {createSync} from './lib/offline'
import Sync,{Unlock,SyncBadge} from './ui/Sync'
import {useNavigation} from './ui/Navigation'
import {Bot,Cloud,Files} from 'lucide-react'
import Documents from './ui/Documents'
import {useSyncExternalStore,useEffect,useRef,useState,useMemo,createElement} from 'react'
import {Link,useLocation,useNavigate} from 'react-router-dom'
import {House,Users,Building2,BriefcaseBusiness,ClipboardCheck,Headset,ChartNoAxesCombined,
  Settings2,Sparkles,ContactRound,Menu,Search,RefreshCw,LogOut,X,Plus,Boxes,Workflow,ChevronDown} from 'lucide-react'
import {exampleWorkspace} from './lib/workspaceDemo'
import {defaults,mutate,settings,empty} from './lib/business'
import {customerAccounts,configureCurrency,matches} from './lib/workspace'
import {analyse} from './lib/intelligence'
import {ListChecks,Package,Store,FileText,ShoppingCart,Receipt,Truck,BookOpen,CalendarDays,Megaphone,ChartColumn} from 'lucide-react'
import {names} from './lib/commerce'
import {Operations,OperationsDialog,Workqueue} from './ui/Operations'
import Commerce from './ui/Commerce'
import Reports from './ui/Reports'
import Install from './ui/Install'
import Pipeline from './ui/Pipeline'
import Accounts from './ui/Accounts'
import Cases from './ui/Cases'
import RecordDialog from './ui/RecordDialog'
import {Directory,Board,Tasks,Edit} from './ui/Sales'
import {Home,Assistant,Team,Preferences} from './ui/Office'
import './ui/workspace.css'
import './style.css'
import './ui/design.css'

const demo=import.meta.env.MODE==='showcase'
const firstLink=new URLSearchParams(demo?'':window.location.hash.slice(1))
const routes={
  agent:['CRM agent',Bot,Agent],
  sync:['Sync & backup',Cloud,Sync],documents:['Documents',Files,Documents],home:['Home',House,Home],assistant:['AI insights',Sparkles,Assistant],
  leads:['Leads',ContactRound,Board],contacts:['Contacts',Users,Directory],accounts:['Accounts',Building2,Accounts],
  deals:['Deals',BriefcaseBusiness,Board],forecast:['Forecasts',ChartNoAxesCombined,Pipeline],
  tasks:['Activities',ClipboardCheck,Tasks],cases:['Service cases',Headset,Cases],
  queue:['Workqueue',ListChecks,Workqueue],reports:['Reports',ChartColumn,Reports],campaigns:['Campaigns',Megaphone,Operations],
  products:['Products',Package,Operations],vendors:['Vendors',Store,Operations],meetings:['Meetings',CalendarDays,Operations],
  solutions:['Solutions',BookOpen,Operations],quotes:['Quotes',FileText,Commerce],orders:['Sales orders',ShoppingCart,Commerce],
  invoices:['Invoices',Receipt,Commerce],purchases:['Purchase orders',Truck,Commerce],
  team:['Employees',Boxes,Team],settings:['Automation',Workflow,Preferences]
}
const restricted=['settings','vendors','purchases']
const adminCreates=['products','vendors','purchases','campaigns']
const nav=[['Workspace',['home','queue','agent','assistant','reports','documents','sync']],['Sales',['leads','contacts','accounts','deals','forecast','campaigns']],
  ['Activities',['tasks','meetings']],['Commerce',['products','quotes','orders','invoices','vendors','purchases']],
  ['Support',['cases','solutions']],['Company',['team','settings']]]
const url=(page,id)=>'/'+page+(id?'?id='+encodeURIComponent(id):'')
async function api(path,body,signal){
  if(demo)throw Error('The showcase only uses fictional records.')
  const deadline=AbortSignal.timeout(path==='agent/chat'?95000:path.startsWith('agent/')?75000:['upload','download','backup'].includes(path)?45000:8000)
  const r=await fetch('/api/'+path,{method:body?'POST':'GET',signal:signal?AbortSignal.any([signal,deadline]):deadline,cache:'no-store',
    headers:{'Content-Type':'application/json','X-Nex-Request':'1'},body:body?JSON.stringify(body):undefined})
    .catch(()=>{throw Object.assign(Error('Company server unavailable.'),{network:true})})
  if(r.status>=500&&r.status!==500)throw Object.assign(Error('Company server unavailable.'),{network:true})
  const value=await r.json()
  if(!r.ok)throw Object.assign(Error(value.error||'Please try again.'),{status:r.status})
  return value
}
const client=createSync(api)
function initial(){
  const {updated}=migrateAccounts(exampleWorkspace())
  return {company:{...defaults,name:'Summit Works'},profiles:[],...empty(),...updated,
    organizations:updated.organizations.map(r=>({...r,review:false})),auditLog:[],actor:'p0'}
}
function Access({state,refresh,problem}){
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  const join=firstLink.get('join')
  const setup=state.setup
  const submit=async e=>{
    e.preventDefault()
    setBusy(true)
    try{
      const form=Object.fromEntries(new FormData(e.currentTarget))
      await api(setup?'setup':join?'join':'login',{...form,code:setup?(firstLink.get('setup')||form.code):join})
      firstLink.delete('join');firstLink.delete('setup')
      history.replaceState(null,'','/')
      await refresh()
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <main className="access nx"><form onSubmit={submit} className="nx-panel nx-stack">
    <div className="brand"><span className="logo">N</span> Nex CRM</div>
    <h1>{setup?'Set up your company':join?'Join '+state.name:state.name?'Sign in to '+state.name:'Sign in to Nex CRM'}</h1>
    {problem&&<small role="status">{problem}</small>}
    {setup&&<>
      {!firstLink.get('setup')&&<label>Private setup code<input name="code" className="nx-field" required placeholder="From the server terminal"/></label>}
      <label>Company name<input className="nx-field" name="company" required maxLength={80}/></label>
      <label>Reporting currency<select name="currency" className="nx-field" defaultValue="INR">{['INR','USD','EUR','GBP','AED','CAD','AUD','SGD'].map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Administrator name<input name="name" className="nx-field" required maxLength={80}/></label></>}
    {(setup||!join)&&<label>Work email<input type="email" name="email" className="nx-field" required autoComplete="username"/></label>}
    <label>{setup||join?'Create a password · 12+ characters':'Password'}<input type="password" required name="password" autoComplete={setup||join?'new-password':'current-password'} className="nx-field" minLength={12} maxLength={200}/></label>
    {error&&<p role="alert">{error}</p>}
    <button className="nx-btn primary" disabled={busy}>{busy?'Please wait…':setup?'Create workspace':join?'Accept invitation':'Sign in'}</button>
    {!setup&&!join&&<Install/>}
    <small>{setup?'One company per installation. Keep your administrator credentials safe.':'Employees join by invitation. Contact your administrator for access or a password reset.'}</small>
  </form></main>
}
export default function Root(){
  const [preview,set]=useState(demo?initial:null)
  const sync=useSyncExternalStore(client.subscribe,client.get,client.get)
  const data=demo?preview:sync.data
  const refresh=client.refresh
  const problem=sync.message
  useEffect(()=>{
    if(demo)return
    const first=setTimeout(refresh,0)
    const timer=setInterval(()=>{if(!document.hidden)refresh()},15000)
    window.addEventListener('focus',refresh)
    window.addEventListener('online',refresh)
    return ()=>{clearTimeout(first);clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('online',refresh)}
  },[refresh])
  const actor=data?.actor
  useEffect(()=>{
    if(!actor||demo)return
    let last=Date.now(),sent=last,locked=false
    const check=()=>{
      if(!locked&&Date.now()-last>=900000){
        locked=true
        client.lock()
      }
    }
    const active=()=>{
      check()
      if(locked)return
      last=Date.now()
      if(last-sent>=15000){
        sent=last
        api('active',{}).catch(()=>refresh())
      }
    }
    const events=['keydown','pointerdown','pointermove','wheel','touchstart']
    events.forEach(k=>window.addEventListener(k,active,{passive:true}))
    window.addEventListener('focus',check)
    const timer=setInterval(check,1000)
    return ()=>{events.forEach(k=>window.removeEventListener(k,active));window.removeEventListener('focus',check);clearInterval(timer)}
  },[actor,data?.company?.name,refresh])
  if(!data)return <main className="access"><div>{problem||'Opening workspace…'}{problem&&<button onClick={refresh}>Retry</button>}</div></main>
  if(!demo&&sync.enrolled&&!sync.needLogin&&!data.actor&&!firstLink.has('join'))return <Unlock state={sync} client={client}/>
  if(!data.actor||firstLink.has('join'))return <Access state={data} problem={problem} refresh={refresh}/>
  if(!data.products)return <main className="access nx"><section className="nx-panel nx-pad nx-stack"><h1>Finish updating Nex CRM</h1>
    <p>Right-click the Nex CRM icon in the Windows notification area and choose Quit. Then double-click the Nex CRM shortcut again.</p>
    <p>For a shared workspace, ask your administrator to restart the company server.</p><button className="nx-btn" onClick={refresh}>Check again</button></section></main>
  configureCurrency(data.company.currency)
  return <Workspace key={data.actor} {...{data,set,refresh,problem,sync}}/>
}
function Workspace({data,set,refresh,problem,sync}){
  const {pathname,search}=useLocation(),navigate=useNavigate()
  const [side,setSide]=useState(()=>typeof window==='undefined'||window.innerWidth>=960)
  useEffect(()=>{
    const desktop=window.matchMedia('(min-width: 960px)')
    const resize=()=>setSide(desktop.matches)
    desktop.addEventListener('change',resize)
    return ()=>desktop.removeEventListener('change',resize)
  },[])
  const [dialog,open]=useState(null),[saving,busy]=useState(false),[error,warn]=useState('')
  const [query,searchFor]=useState(''),[create,setCreate]=useState(false),[now,tick]=useState(Date.now)
  const [brief,setBrief]=useState(null),[attempt,retry]=useState(0)
  const [toast,notify]=useState('')
  const {actor,profiles,company}=data
  const self=profiles.find(p=>p.id===actor),admin=self.role==='admin'
  const insights=useMemo(()=>analyse(data,now),[data,now])
  const signature=JSON.stringify(insights.counts)
  useEffect(()=>{
    const timer=setInterval(()=>tick(Date.now()),30000)
    return ()=>clearInterval(timer)
  },[])
  useEffect(()=>{
    if(!toast)return
    const timer=setTimeout(()=>notify(''),2600)
    return ()=>clearTimeout(timer)
  },[toast])
  useEffect(()=>{
    if(demo||!company.ai)return
    const controller=new AbortController()
    const timer=setTimeout(()=>api('analysis',{},controller.signal).then(v=>{
      if(!controller.signal.aborted)setBrief({...v,signature})
    }).catch(()=>{if(!controller.signal.aborted)setBrief({state:'offline',signature})}),700)
    return ()=>{controller.abort();clearTimeout(timer)}
  },[company.ai,signature,attempt])
  const raw=pathname.slice(1)
  const section=Object.hasOwn(routes,raw)&&(admin||!restricted.includes(raw))?raw:'home'
  const [title,,Page]=routes[section]
  const id=new URLSearchParams(search).get('id')
  const people=new Map(profiles.map(r=>[r.id,r])),customers=new Map(data.contacts.map(r=>[r.id,r]))
  const owner=id=>people.get(id)?.full_name||(id?'Inactive employee':'Unassigned')
  const contact=id=>customers.get(id)?.company||customers.get(id)?.name||'No account'
  const accounts=customerAccounts(data.contacts,data.leads,data.deals,data.tasks,data.crm_cases,data.organizations)
  const go=(page,id)=>navigate(url(page,id))
  function show(d){warn('');open(d);setCreate(false)}
  async function save(table,body,key){
    if(saving)return
    busy(true);warn('')
    try{
      const original=dialog?.row||dialog?.record||dialog?.deal
      const version=key?((original?.id===key?original:data[table]?.find(r=>r.id===key))?.version||0):undefined
      const change={table,body,id:key,version}
      let saved
      if(demo){
        const result=mutate(data,self,company,profiles,change)
        saved=result.id
        set(result.data)
      }else{
        if(table==='convert')change.version=dialog.lead.version
        saved=await client.write(change)
      }
      tick(Date.now());show(null);notify(demo?'Saved in this demo':client.get().count?'Saved on device. Check Sync.':'Saved')
      return saved
    }catch(e){warn(e.message)}finally{busy(false)}
  }
  const exportLog=async(kind,target)=>{
    if(demo)return true
    try{await api('export',{kind,target});return true}catch(e){warn(e.message);return false}
  }
  const lookup=useRef(null)
  useEffect(()=>{
    const keyboard=e=>{
      if(dialog||document.querySelector('dialog[open]'))return
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();lookup.current?.focus()}
      if(e.altKey&&e.key.toLowerCase()==='n'){e.preventDefault();setCreate(true);searchFor('')}
    }
    window.addEventListener('keydown',keyboard)
    return ()=>window.removeEventListener('keydown',keyboard)
  },[dialog])
  const m={...data,sync,syncClient:client,exportLog,admin,self,actor,people,customers,owner,contact,accounts,id,section,save,saving,now,open:show,url,go,refresh,
    api,notify,demo,insights,brief:brief?.signature===signature?brief:null,retry:()=>{setBrief(null);retry(v=>v+1)},
    configure:async input=>{if(demo)set({...data,company:settings(input)});else{await api('company',input);await refresh()}notify('Settings saved')},error}
  const layout=useNavigation(m,routes,nav)
  const [cursor,moveCursor]=useState(0)
  const results=query.trim()?['organizations','contacts','leads','deals','tasks','crm_cases','crm_touchpoints','docs',...Object.keys(names)].flatMap(k=>(data[k]||[]).filter(r=>matches(query,r.name,r.title,r.company,r.email,r.case_no,r.sku,r.party,r.locality,r.body)).slice(0,5)
    .map(r=>({id:k==='crm_touchpoints'?r.contact_id:r.id,title:r.name||r.title||r.body?.slice(0,60),path:({docs:'documents',organizations:'accounts',crm_touchpoints:'accounts',contacts:'accounts',crm_cases:'cases',deals:'forecast'})[k]||k}))):[]
  if(query.trim())for(const [path,[title]] of Object.entries(routes)){
    if(matches(query,title)&&(admin||!restricted.includes(path)))results.push({path,title})
  }
  const clear=()=>{searchFor('');setCreate(false);if(innerWidth<960)setSide(false)}
  return <div className={'shell nx-surface '+(layout.compact?'compact ':'')+(side?'expanded':'')} onKeyDown={e=>{if(e.key==='Escape')clear()}}>
    {side&&<><button className="scrim" aria-label="Close menu" onClick={()=>setSide(false)}/>
    <aside className="rail"><Link to="/" className="brand" onClick={clear}><span className="logo">N</span>Nex CRM</Link>
      <div className="company"><span>{company.name[0]}</span><b>{company.name}</b></div>
      {layout.selector}
      <nav>{layout.pins}{layout.visible.map(([heading,links])=><section key={heading}>{layout.heading(heading)}{!layout.closed.includes(heading)&&links.filter(k=>!restricted.includes(k)||admin).map(k=>
        <Link onClick={clear} key={k} to={url(k)} aria-current={section===k?'page':undefined}>{createElement(routes[k][1],{size:17})}{routes[k][0]}
        {k==='assistant'&&<em>{insights.actions.length}</em>}</Link>)}</section>)}</nav>
      {!demo&&<Install/>}
      <div className="who"><span>{self.full_name[0]}</span><div>{self.full_name}<small>{admin?'Administrator':'Employee'}</small></div>
      {!demo&&<button title="Sign out" onClick={()=>client.lock()}><LogOut size={17}/></button>}</div></aside></>}
    <div className="desk">
      <header className="top"><button aria-label="Toggle menu" onClick={()=>setSide(!side)}><Menu size={20}/></button>
        <div className="lookup"><Search size={17}/><input ref={lookup} placeholder="Search records · Ctrl K" aria-label="Search records" value={query} onFocus={()=>setCreate(false)} onChange={e=>{searchFor(e.target.value);moveCursor(0)}} onKeyDown={e=>{
          if(!results.length)return
          if(e.key==='Enter'){e.preventDefault();const hit=results[cursor]||results[0];go(hit.path,hit.id);clear()}
          if(['ArrowDown','ArrowUp'].includes(e.key)){
            e.preventDefault();const i=(cursor+(e.key==='ArrowDown'?1:-1)+results.length)%results.length
            moveCursor(i);lookup.current.parentElement.querySelectorAll('.dropdown a')[i]?.scrollIntoView({block:'nearest'})
          }
        }}/>
          {query&&<button aria-label="Clear search" onClick={()=>searchFor('')}><X size={15}/></button>}
          {query.trim()&&<div className="dropdown">{results.map((r,i)=><Link className={cursor===i?'highlight':''} to={url(r.path,r.id)} key={i} onClick={clear}>{r.title}<small>{routes[r.path][0]}</small></Link>)}{!results.length&&<p>No records found</p>}</div>}
        </div><div className="spacer"/>{layout.density}<TeamMessages m={m}/>
        {!demo&&<SyncBadge state={sync}/>}
        {demo?<button className="demo" title="Clear this session" onClick={()=>location.reload()}>Reset demo</button>:<button aria-label="Refresh records" onClick={refresh}><RefreshCw size={16}/></button>}
        <Link to="/assistant" className="spark" aria-label="AI insights"><Sparkles size={18}/></Link>
        <div className="new"><button className="quick" onClick={()=>{setCreate(!create);searchFor('')}}><Plus size={17}/>Create <ChevronDown size={14}/></button>
          {create&&<div className="dropdown">{[['organizations','Account'],['contacts','Contact'],['leads','Lead'],['deals','Deal'],['task','Activity'],['case','Service case'],...Object.entries(names).filter(([k])=>!['orders','invoices'].includes(k)&&(admin||!adminCreates.includes(k)))].map(([type,n])=><button key={type} onClick={()=>show({type})}>{n}</button>)}</div>}
        </div>
      </header>
      <main className="nx" onClick={clear}>
        {demo&&<div className="sample">Interactive preview · Use fictional data only. Employee sign-in is available in the local edition.</div>}
        {problem&&<div className="nx-notice" role="status">{problem} <Link className="nx-link" to="/sync">Review sync</Link></div>}
        {error&&!dialog&&<div role="alert">{error}<button onClick={()=>warn('')}>Dismiss</button></div>}
        <div className="nx-head"><div><p className="nx-eyebrow">{section==='home'?new Date(now).toLocaleDateString('en-GB',{weekday:'long',month:'long',day:'numeric'}):company.name}</p>
        <div className="view-title"><h1>{section==='home'?'Hello, '+self.full_name.split(' ')[0]:title}</h1>{layout.pin}</div></div>
        {section==='home'&&<button className="nx-btn" onClick={()=>show({type:'task'})}><Plus size={16}/>New activity</button>}
        {section==='assistant'&&admin&&<Link className="nx-btn" to="/settings"><Settings2 size={16}/>Settings</Link>}</div>
        <Tour m={m}/><Reminders m={m}/>
        <div className="scene nx-stack" key={section+id}>{section==='queue'&&<Approvals m={m}/>}<Page m={m}/></div>
        {dialog&&(dialog.type==='organizations'||dialog.type==='transition'||Object.hasOwn(names,dialog.type)?<OperationsDialog m={m} dialog={dialog} close={()=>show(null)}/>:['leads','deals','contacts','tasks'].includes(dialog.type)?<Edit m={m} dialog={dialog} close={()=>show(null)}/>:<RecordDialog m={m} dialog={dialog} close={()=>show(null)}/>)}
        {toast&&<div className="saved" role="status">{toast}</div>}
      </main>
    </div></div>
}
