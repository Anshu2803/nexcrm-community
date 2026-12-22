import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {ArrowUpRight,Bot,CalendarDays,Check,ChevronRight,Database,Globe2,HardDrive,KeyRound,Mail,MessageCircle,Network,Plug,ShieldCheck,Sparkles,TrendingUp} from 'lucide-react'
import {LeadChat} from './LeadChat'
import {localReport} from '../lib/agent'
import './agent.css'

const tabs=[['chat','Lead chat',MessageCircle],['ask','Ask',Bot],['models','Providers',KeyRound],['sources','MCP connectors',Plug]]
const scopes={auto:'Automatic',overview:'Overview',pipeline:'Sales pipeline',priorities:'Priorities',search:'Record search'}
const suggestions=[
  ['pipeline','What is our weighted pipeline?',TrendingUp],
  ['priorities','What needs attention today?',CalendarDays],
  ['overview','Summarize my workspace',Database]
]
const base={id:'builtin',name:'Built-in analysis'}
const labels={crm_overview:'Workspace overview',crm_pipeline:'Sales pipeline',crm_priorities:'Priority review',crm_search:'Record search'}
const formValues=form=>Object.fromEntries(new FormData(form))
const canUse=(config,p)=>p.id==='builtin'||config.ai&&(!p.external||config.external)&&p.model&&(!p.requiresKey||p.hasKey)

// Capture the OAuth callback once, before the router mounts or the device unlock screen appears.
let callback
if(typeof window!=='undefined'&&import.meta.env.MODE!=='showcase'&&location.pathname==='/agent'){
  const params=new URLSearchParams(location.search)
  if(params.has('state')&&(params.has('code')||params.has('error'))){
    callback={state:params.get('state'),code:params.get('code')}
    history.replaceState(null,'','/agent')
  }
}

function ModelSettings({config,save,busy,load}){
  const [id,select]=useState(()=>config.providers.find(p=>p.id===config.preferred)?.id||'openrouter')
  const [ids,setIds]=useState(null)
  const p=config.providers.find(x=>x.id===id)
  const disabled=!config.protected||!config.ai||p.external&&!config.external
  return <section className="nx-panel nx-pad nx-stack">
    <div><h2>Bring your own model</h2><p>Save a model for your account. You choose which provider receives each question.</p></div>
    <label>Provider<select className="nx-field" value={id} disabled={busy} onChange={e=>{select(e.target.value);setIds(null)}}>
      {config.providers.filter(x=>x.id!=='builtin').map(x=><option value={x.id} key={x.id}>{x.name}</option>)}
    </select></label>
    <form key={id+p.model+String(p.hasKey)} className="nx-stack" onSubmit={e=>{
      e.preventDefault()
      const form=e.currentTarget
      save('provider',{provider:id,...formValues(form)},'Provider saved',()=>{if(form.elements.key)form.elements.key.value=''})
    }}>
      <div className="agent-note">
        <strong>{p.destination}</strong>
        {id==='openrouter'&&<p>Use your OpenRouter API key and a full text model ID. Lead chat uses the web plugin. Search costs extra even on free models. OpenRouter may route requests to other providers.</p>}
        {id==='openai'&&<p>Use an OpenAI API key and a GPT model available to your project. A ChatGPT sign-in alone cannot authenticate API requests.</p>}
        {id==='ollama'&&<p>Use an installed local model such as qwen2.5:1.5b. This choice only changes the agent. Automatic briefings keep their existing model.</p>}
        {id==='compatible'&&<p>The host administrator controls this OpenAI-compatible endpoint. Use the model alias configured on that server.</p>}
      </div>
      <label>Model ID<input name="model" className="nx-field" list="agent-models" defaultValue={p.model} autoComplete="off" required maxLength={160} disabled={disabled}/></label>
      {['ollama','openrouter'].includes(id)&&<div className="nx-actions">
        <button className="nx-link" type="button" disabled={disabled||busy} onClick={()=>load(id,setIds)}>Load available models</button>
        {ids&&<small>{ids.length} {ids.length===1?'model':'models'}. {ids.length?'Type in Model ID to filter.':id==='ollama'?'Check that a local model is installed.':'No matching models found.'}</small>}
        <datalist id="agent-models">{ids?.map(name=><option key={name} value={name}/>)}</datalist></div>}
      {id!=='ollama'&&<label>{p.hasKey?'Replace API key':p.requiresKey?'API key':'API key (optional)'}
        <input className="nx-field" type="password" name="key" autoComplete="new-password" required={p.requiresKey&&!p.hasKey} maxLength={4096} disabled={disabled}/>
        {p.hasKey&&<small>Key saved. Leave blank to keep it.</small>}</label>}
      <div className="nx-actions"><button className="nx-btn primary" disabled={disabled||busy}>Save provider</button>
        {(p.hasKey||p.model)&&<button className="nx-btn" type="button" disabled={busy} onClick={()=>save('provider',{provider:id,remove:true},'Provider reset')}>
          {p.hasKey?'Remove key and reset':'Reset model'}</button>}</div>
    </form>
    <small>Only the host stores your encrypted key. It stays out of the offline copy and CRM backups. To use LiteLLM or another compatible service, configure NEX_LLM_BASE_URL on the host.</small>
    <form className="nx-stack agent-note" onSubmit={e=>{
      e.preventDefault()
      const form=e.currentTarget
      save('brave',{key:formValues(form).searchKey},'Brave Search key saved',()=>form.reset())
    }}>
      <div><h2><Globe2 size={17}/>Brave Search</h2><p>Use this search service with Ollama or a compatible gateway. OpenRouter and OpenAI use their own web tools and need no extra key.</p></div>
      <label>{config.brave?'Replace Brave Search key':'Brave Search API key'}<input type="password" autoComplete="new-password" name="searchKey" className="nx-field" required maxLength={4096} disabled={busy||!config.external||!config.ai||!config.protected}/></label>
      <div className="nx-actions"><button className="nx-btn" disabled={busy||!config.external||!config.ai||!config.protected}>Save search key</button>
        {config.brave&&<button className="nx-link" type="button" disabled={busy} onClick={()=>save('brave',{remove:true},'Search key removed')}>Remove search key</button>}</div>
    </form>
  </section>
}

function Connectors({config,save,busy,admin}){
  return <div className="nx-stack">
    <section className="nx-panel nx-pad nx-stack">
      <div><h2>Connected tools</h2><p>Search one service alongside CRM records. Each search uses your own account and the exact search text you enter.</p></div>
      <div className="agent-source"><Database/><div className="nx-grow"><b>NexCRM</b><small>Record search, pipeline, priorities and overview</small></div><span className="agent-ok"><Check size={14}/>Built in</span></div>
      {config.connectors.map(s=>{
        const Icon=({gmail:Mail,calendar:CalendarDays,drive:HardDrive})[s.id]||Network
        return <form key={s.id} className="agent-source" onSubmit={e=>{
          e.preventDefault()
          const form=e.currentTarget
          save(s.connected?'disconnect':'connect',{connector:s.id,...formValues(form)},s.connected?'Disconnected':'Connected',()=>form.reset())
        }}>
          <Icon/><div className="nx-grow"><b>{s.name}</b><small>{s.destination} · {s.tool}</small>
            <small>{s.connected?'Connected to your account':!s.configured?'Google setup required on the host':s.google?'Read-only Google authorization':'Approved by your host'}</small></div>
          {!s.connected&&!s.google&&<label>Bearer token (optional)<input type="password" name="token" autoComplete="new-password" className="nx-field" maxLength={4096}/></label>}
          <button aria-label={(s.connected?'Disconnect ':'Connect ')+s.name} className="nx-btn" disabled={busy||!s.connected&&(!s.configured||!config.external||!config.protected||!config.ai)}>
            {s.connected?'Disconnect':'Connect'}</button>
        </form>
      })}
      <small>Disconnect removes local credentials. To withdraw a Google grant, also remove the app in your Google Account.</small>
    </section>
    {admin&&<details className="nx-panel nx-pad agent-help"><summary>Configure Google and custom MCP servers</summary>
      <p>Enable each Workspace MCP service and create an AI-agent web OAuth client in Google Cloud. Register this exact redirect URI.</p>
      <code>{config.redirect}</code>
      <p>Set NEX_GOOGLE_CLIENT_ID and NEX_GOOGLE_CLIENT_SECRET on the host and restart it. Add approved search servers with NEX_MCP_SERVERS. See the agent guide in the package for an example.</p>
    </details>}
  </div>
}

function Results({m,result,send,busy,clear}){
  const {report,question,id,answer,destination,model}=result
  return <section className="nx-panel nx-pad nx-stack agent-results" aria-label="Analysis" aria-live="polite">
    <div className="nx-between"><h2>{answer?'Model analysis':id?'Review before sending':'CRM findings'}</h2>
      <button className="nx-link" onClick={clear} disabled={busy}>Clear</button></div>
    <div className="agent-question">{question}</div>
    {answer&&<div><div className="agent-answer">{answer}</div><small>{model} · {destination} · Check recommendations against the records below.</small></div>}
    <div><b>{labels[report.tools[0]]}</b><p className="agent-answer">{report.text}</p></div>
    {!!report.records.length&&<div><small>Source records · Showing up to eight</small>
      {report.records.map((r,i)=><Link key={i} className="agent-source" to={m.url(r.page,r.id)}><span className="agent-index">{i+1}</span>
        <span className="nx-grow"><b>{r.title}</b><small>{r.detail}</small></span><ArrowUpRight size={16}/></Link>)}</div>}
    {report.connector&&<div className="agent-note"><b>{report.connector.name} · {report.connector.tool}</b>
      <p className="agent-answer">{report.connector.text}</p></div>}
    {id&&!answer&&<div className="nx-stack agent-note">
      <p>Your question, summary, listed records and any connector results above will go to <b>{model}</b> at <b>{destination}</b>. Provider charges may apply. Review expires in five minutes.</p>
      <div className="nx-actions"><button className="nx-btn primary" disabled={busy} onClick={send}><Sparkles size={16}/>Send for analysis</button>
        <button className="nx-btn" disabled={busy} onClick={clear}>Cancel</button></div></div>}
  </section>
}

export default function Agent({m}){
  const local=m.demo||!['Online','Online only'].includes(m.sync.mode)
  const [tab,setTab]=useState(callback?'sources':'chat'),[config,setConfig]=useState(null)
  const [revision,resetChat]=useState(0)
  const [busy,wait]=useState(''),[error,warn]=useState(''),[notice,tell]=useState('')
  const [question,ask]=useState(''),[scope,focus]=useState('auto'),[query,find]=useState('')
  const [provider,choose]=useState('builtin'),[connector,select]=useState(''),[term,search]=useState('')
  const [result,show]=useState(null)
  const available=!local&&config
  const models=available?config.providers.filter(p=>canUse(config,p)):[base]
  const chosen=models.find(p=>p.id===provider)||base
  const connections=available&&config.ai&&config.external?config.connectors.filter(s=>s.connected):[]
  const source=connections.find(s=>s.id===connector)
  async function run(label,fn){
    wait(label);warn('');tell('')
    try{await fn()}catch(e){warn(e.message)}finally{wait('')}
  }
  const save=(path,body,message,done)=>run('Updating connection…',async()=>{
    const next=await m.api('agent/'+path,body)
    if(next.url){window.location.assign(next.url);return}
    setConfig(next);show(null);tell(message)
    if(path!=='settings')resetChat(v=>v+1)
    if(path==='provider')choose(body.remove?'builtin':body.provider)
    if(path==='disconnect'||path==='policy'){select('');search('')}
    done?.()
  })
  useEffect(()=>{
    if(local){setConfig(null);show(null);return}
    let current=true
    const auth=callback
    callback=undefined
    run('Loading connections…',async()=>{
      const settings=await m.api('agent/settings',{})
      if(!current)return
      setConfig(settings)
      if(auth){
        if(!auth.code)throw Error('Google sign-in was cancelled. You can reconnect at any time.')
        const next=await m.api('agent/authorize',auth)
        if(current){setConfig(next);tell('Google account connected')}
      }
    })
    return ()=>{current=false}
  },[local])
  function prepare(e){
    e.preventDefault()
    show(null)
    run('Reading selected sources…',async()=>{
      const filter=scope==='search'?query.trim():''
      const input={question:question.trim(),scope,query:filter,provider:chosen.id,
        ...(source?{connector:source.id,term,searchApproved:true}:{})}
      const response=local?{report:localReport(m,input.question,scope,filter)}:await m.api('agent/prepare',input)
      show({...response,question:input.question})
    })
  }
  function send(){
    run('Waiting for the model…',async()=>{
      const {answer}=await m.api('agent/answer',{id:result.id,approved:true})
      show({...result,answer})
    })
  }
  return <div className="agent nx-stack">
    <div className="agent-nav" role="group" aria-label="Agent options">{tabs.map(([key,text,Icon])=>
      <button key={key} aria-pressed={tab===key} disabled={!!busy} onClick={()=>{setTab(key);warn('');tell('')}}><Icon size={16}/>{text}</button>)}</div>
    {busy&&<small role="status">{busy}</small>}
    {error&&<div role="alert">{error} {!config&&!local&&<button className="nx-link" onClick={()=>save('settings',{},'Loaded')}>Retry</button>}</div>}
    {notice&&<div role="status" className="agent-ok"><Check size={16}/>{notice}</div>}
    {local&&tab!=='chat'&&<div className="nx-notice">{m.demo?'Try the built-in analysis with fictional records. Connect models and MCP tools in a private installation.':'Using your offline copy. Reconnect and finish syncing to use models or connectors.'}</div>}
    <div hidden={tab!=='chat'}>
      <LeadChat key={m.actor+'-'+local+'-'+revision} active={tab==='chat'} m={m} local={local} config={config} models={models} openSettings={()=>setTab('models')} onAsk={()=>setTab('ask')}/>
    </div>
    {tab!=='chat'&&<div className="agent-layout">
      {tab==='ask'?<div className="nx-stack">
        <form className="nx-panel nx-stack nx-pad agent-ask" onSubmit={prepare} onChange={()=>show(null)}>
          <div className="agent-title"><span><Bot size={23}/></span><div><h2>Ask about your workspace</h2><small>Explore records, review priorities or analyze a forecast.</small></div></div>
          <div className="agent-prompts">{suggestions.map(([key,text,Icon])=><button type="button" key={key} onClick={()=>{ask(text);focus(key);show(null)}}><Icon size={15}/>{text}</button>)}</div>
          <label>Question<textarea className="nx-field" placeholder="Which deals need a follow-up?" required maxLength={1200} value={question} onChange={e=>ask(e.target.value)}/></label>
          <div className="agent-fields">
            <label>CRM focus<select className="nx-field" value={scope} onChange={e=>focus(e.target.value)}>
              {Object.entries(scopes).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
            <label>Analysis provider<select className="nx-field" value={chosen.id} onChange={e=>choose(e.target.value)}>
              {models.map(p=><option key={p.id} value={p.id}>{p.name}{p.model?' · '+p.model:''}</option>)}</select></label>
          </div>
          {scope==='search'&&<label>Record or company name<input className="nx-field" required value={query} maxLength={120} onChange={e=>find(e.target.value)}/></label>}
          {!!connections.length&&<label>Additional source<select className="nx-field" value={source?.id||''} onChange={e=>{select(e.target.value);search('')}}>
            <option value="">CRM only</option>{connections.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
          {source&&<label>{source.name} search<input className="nx-field" required value={term} maxLength={240} placeholder={source.hint} onChange={e=>search(e.target.value)}/>
            <small>Only this search text goes to {source.destination}. Results appear here before model analysis.</small></label>}
          <div className="nx-between"><small>{chosen.id==='builtin'?'Rule-based results · No LLM request':'Review your data before sending it to a model.'}</small>
            <button className="nx-btn primary" disabled={!!busy||!question.trim()||!!source&&!term.trim()||scope==='search'&&!query.trim()}>
              {source?'Search '+source.name:chosen.id==='builtin'?'Analyze CRM':'Review sources'}<ChevronRight size={16}/></button></div>
        </form>
        {result&&<Results m={m} result={result} busy={!!busy} send={send} clear={()=>show(null)}/>}
      </div>:available?tab==='models'?<ModelSettings config={config} busy={!!busy} save={save}
        load={(id,done)=>run('Fetching model IDs…',async()=>done((await m.api('agent/catalog',{provider:id})).ids))}/>:<Connectors config={config} busy={!!busy} admin={m.admin} save={save}/>:
        <section className="nx-panel nx-pad"><h2>{tab==='models'?'Model providers':'MCP connectors'}</h2><p>{local?'Open a connected private workspace to manage your accounts.':'Waiting for your connection settings.'}</p></section>}
      <div className="nx-stack">
        <section className="nx-panel nx-stack nx-pad">
          <h2><ShieldCheck size={18}/>Read-only access</h2>
          <p>{local?'Built-in analysis runs on this device.':'The agent reads records you can access on the company host. It cannot edit records, send mail or create events.'}</p>
          {m.sync.count>0&&<Link className="nx-link" to="/sync">Sync pending edits for current results</Link>}
          {available&&<>
            <button className="nx-link" onClick={()=>setTab('models')}><KeyRound size={15}/>Manage models</button>
            <button className="nx-link" onClick={()=>setTab('sources')}><Plug size={15}/>{config.connectors.filter(s=>s.connected).length} connected tools</button>
            {!config.protected&&<small>Start the protected host to save credentials.</small>}
            {!config.ai&&<small>AI models and connectors are disabled in Automation.</small>}
          </>}
          <Link className="nx-link" to="/assistant">Go to AI insights <ArrowUpRight size={15}/></Link>
        </section>
        {available&&tab!=='ask'&&<section className="nx-panel nx-stack nx-pad">
          <h2>External access</h2>
          <p>{config.external?'Enabled':'Disabled'} for this company. {m.admin?'Allow staff to connect their own model and search accounts. Each person approves what leaves the host.':'Only an administrator can change this setting.'}</p>
          {m.admin&&<button className="nx-btn" disabled={!!busy} onClick={()=>save('policy',{enabled:!config.external},'Company policy updated')}>{config.external?'Disable external access':'Enable external access'}</button>}
        </section>}
      </div>
    </div>}
  </div>
}
