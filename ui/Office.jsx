import {Outlook,Agenda} from './Outlook'
import {createElement,useState} from 'react'
import {Link} from 'react-router-dom'
import {ArrowUpRight,BriefcaseBusiness,CheckCircle2,ChevronRight,CircleDollarSign,ClipboardList,Copy,Headset,Plus,Sparkles} from 'lucide-react'
import {dayLabel,forecast,label,money,nextDay} from '../lib/workspace'
import {phase} from '../lib/business'
import {classify} from '../lib/intelligence'

function Brief({m}){
  const {counts:c,summary}=m.insights
  return <section className="brief nx-panel"><div className="nx-between">
    <h2><Sparkles size={18}/> AI briefing</h2><div className="nx-actions"><Link className="nx-link" to="/agent">Ask CRM agent</Link>
      {m.section!=='assistant'&&<Link className="nx-link" to="/assistant">See insights <ChevronRight size={15}/></Link>}</div></div>
    <h3>{m.brief?.text||summary}</h3>
    <div className="signals">{[[c.atRisk,'deals at risk','forecast'],[c.overdueTasks,'overdue activities','tasks'],[c.lateCases,'late cases','cases'],[c.likelyPurchase,'buying signals','assistant']].map(([v,n,page])=>
      <Link key={n} to={m.url(page)}><b>{v}</b> {n}</Link>)}</div>
    <small>{m.brief?.text?'Qwen2.5 · Local summary, verify before acting':m.company.ai&&!m.demo&&!m.brief?'Checking local Qwen availability…':'On-device text classification and deadline checks'}</small>
  </section>
}
export function Home({m}){
  const sales=forecast(m.deals),quarter=forecast(m.deals,'quarter')
  const tasks=m.tasks.filter(t=>t.status!=='done'&&t.assigned_to===m.actor).sort((a,b)=>(a.due_date||'z').localeCompare(b.due_date||'z'))
  const count=m.insights.counts
  const upcoming=m.meetings.filter(r=>r.assigned_to===m.actor&&r.status==='planned'&&Date.parse(r.start)>=m.now).sort((a,b)=>a.start.localeCompare(b.start))
  const target=m.company.target
  const ratio=target?Math.round(100*quarter.booked/target):0
  const bars=['discovery','proposal','negotiation'].map(k=>({k,v:sales.open.filter(d=>phase(d)===k).reduce((s,d)=>s+d.value,0)}))
  return <div className="nx-stack">
    <div className="nx-metrics">{[
      ['Open pipeline',money(sales.pipeline),sales.open.length+' open deals',BriefcaseBusiness,'deals','blue'],
      ['Weighted revenue',money(sales.weighted),'By win probability',CircleDollarSign,'forecast','violet'],
      ['My activities',tasks.length,'Open follow-ups',ClipboardList,'tasks','green'],
      ['Active cases',count.activeCases,count.lateCases+' overdue',Headset,'cases','amber']
    ].map(([n,v,detail,Icon,page,tone])=><Link className="nx-metric nx-panel" key={n} to={m.url(page)}>
      <div><span>{n}</span><i className={'nx-icon '+tone}>{createElement(Icon,{size:18})}</i></div><strong>{v}</strong><small>{detail}</small></Link>)}</div>
    <div className="daily-grid"><Outlook m={m}/><Agenda m={m}/></div>
    <div className="overview">
      <section className="nx-panel"><div className="nx-bar"><h2>Pipeline by stage</h2><Link to="/deals" className="nx-link">View deals <ArrowUpRight size={15}/></Link></div>
        <div className="graph"><div className="segments">{bars.map(({k,v},i)=><div className={'bar'+i} key={k} style={{width:(sales.pipeline?100*v/sales.pipeline:0)+'%'}}/>)}</div>
          {bars.map(({k,v},i)=><Link to="/deals" key={k} className="barrow"><i className={'bar'+i}/><span>{label(k)}</span><b>{money(v)}</b><small>{sales.pipeline?Math.round(100*v/sales.pipeline):0}%</small></Link>)}</div>
      </section>
      <section className="nx-panel"><div className="nx-bar"><h2>{m.admin?'Quarterly target':'Quarterly sales'}</h2><Link className="nx-link" to="/forecast">Forecast <ArrowUpRight size={15}/></Link></div>
        <div className="target"><div className="ring" style={{'--ratio':Math.min(100,ratio)+'%'}}><strong>{target?ratio+'%':'—'}</strong></div>
          <div><small>{m.admin?'Closed won':'Your wins towards company goal'}</small><h3>{money(quarter.booked)}</h3><small>Company goal · {money(target)}</small><small>Open · {money(quarter.pipeline)}</small></div></div>
      </section>
    </div>
    <div className="nx-panel"><div className="nx-bar"><h2>Upcoming meetings <small>{upcoming.length}</small></h2>
      <div className="nx-actions"><button className="nx-link" onClick={()=>m.open({type:'meetings'})}>+ Schedule</button>
      <Link className="nx-btn" to="/queue">Open workqueue →</Link></div></div>
      {upcoming.slice(0,3).map(r=><Link key={r.id} className="nx-line" to={m.url('meetings',r.id)}><b className="nx-grow">{r.title}</b><span>{new Date(r.start).toLocaleString()}</span><small>{r.locality}</small></Link>)}
      {!upcoming.length&&<p className="nx-pad nx-dim">No meetings scheduled.</p>}</div>
    <Brief m={m}/>
    <div className="overview">
      <section className="nx-panel"><div className="nx-bar"><h2>My next activities</h2><Link to="/tasks" className="nx-link">View all</Link></div>
        {tasks.slice(0,5).map(t=><div className="nx-line" key={t.id}>
          <button className="nx-done" aria-label={'Complete '+t.title} onClick={()=>m.save('tasks',{status:'done'},t.id)}><CheckCircle2 size={18}/></button>
          <Link className="nx-grow" to={m.url('tasks',t.id)}><b>{t.title}</b><small>{m.contact(t.linked_contact_id)}</small></Link>
          <span className={'nx-pill '+(t.due_date?.slice(0,10)<nextDay(0)?'red':'blue')}>{t.due_date?.slice(0,10)===nextDay(0)?'Today':dayLabel(t.due_date)}</span></div>)}
        {!tasks.length&&<p className="nx-empty">Your activity list is clear.</p>}</section>
      <section className="nx-panel"><div className="nx-bar"><h2>Needs attention</h2><Link to="/assistant" className="nx-link">Review</Link></div>
        {m.insights.actions.slice(0,5).map(a=><Link key={a.page+a.id+a.detail} className="nx-line" to={m.url(a.page,a.id)}>
          <div className="nx-grow"><b>{a.title}</b><small>{a.kind}</small></div><ChevronRight size={15}/></Link>)}
        {!m.insights.actions.length&&<p className="nx-empty">No priority items to review.</p>}</section>
    </div>
  </div>
}
export function Assistant({m}){
  const [filter,setFilter]=useState('all'),[sample,setSample]=useState('')
  const actions=m.insights.actions.filter(a=>filter==='all'||a.page===filter)
  const state=m.demo?'Demo · local classifier':!m.company.ai?'Qwen disabled':({offline:'Qwen unavailable',ready:'Qwen connected',empty:'No records to summarize'})[m.brief?.state]||'Preparing summary…'
  return <div className="nx-stack"><Brief m={m}/>
    <div className="overview">
      <section className="nx-panel"><div className="nx-bar"><h2>Suggested actions</h2>
        <select className="nx-field" aria-label="Insight category" value={filter} onChange={e=>setFilter(e.target.value)}>{['all','accounts','leads','forecast','cases','tasks','invoices'].map(t=><option key={t} value={t}>{label(t)}</option>)}</select></div>
        {actions.map((a,i)=><div className="nx-line" key={i}><div className="nx-grow"><span className={'nx-pill '+(a.rank>90?'red':'violet')}>{a.kind}</span>
          <h3>{a.title}</h3><small>{a.detail}</small></div>
          <div className="nx-stack"><Link className="nx-link" to={m.url(a.page,a.id)}>Review →</Link>
          {['accounts','leads','forecast'].includes(a.page)&&<button className="nx-btn" onClick={()=>m.open({type:'task',title:('Follow up · '+a.title).slice(0,180),
            contact:a.page==='accounts'?a.id:a.page==='leads'?m.leads.find(l=>l.id===a.id)?.contact_id:m.deals.find(d=>d.id===a.id)?.contact_id,
            deal:a.page==='forecast'?m.deals.find(d=>d.id===a.id):null})}>Plan task</button>}</div></div>)}
        {!actions.length&&<p className="nx-empty">No matching signals.</p>}</section>
      <div className="nx-stack">
        <section className="nx-panel nx-pad nx-stack"><h2>How insights work</h2>
          <span className="nx-pill green">Offline classifier active</span>
          <p>A small Naive Bayes model checks English lead notes, recent account activity and open cases. Labels are suggestions. Deadlines and pipeline risks use dates and task status.</p>
          <small>Lead scores rank follow-up priority. Stage adds up to 40 points, priority 20, purchase interest 20, a linked contact 10 and a close date 10.</small><h2>{state}</h2><small>When enabled, the company server automatically sends summary counts to local Qwen2.5. No names or message text are in the prompt. AI has no permission to change records.</small>
          {m.brief?.state==='offline'&&<button className="nx-btn" onClick={m.retry}>Reconnect to Ollama</button>}</section>
        <section className="nx-panel nx-pad nx-stack"><h2>Try the classifier</h2>
          <label>Sample text<textarea className="nx-field" value={sample} maxLength={2000} onChange={e=>setSample(e.target.value)} placeholder="Please send the quote for our purchase order."/></label>
          <b>{classify(sample)||'No clear signal'}</b><small>This text stays in your browser.</small></section>
      </div>
    </div></div>
}
export function Team({m}){
  const [link,setLink]=useState(''),[error,warn]=useState(''),[busy,setBusy]=useState(false)
  async function call(path,fields,form){
    if(busy)return
    warn('');setLink('');setBusy(true)
    try{
      const result=await m.api(path,fields)
      if(result.link)setLink(result.link)
      form?.reset()
      await m.refresh()
    }catch(e){warn(e.message)}finally{setBusy(false)}
  }
  return <div className="nx-stack">
    {m.admin&&!m.demo&&<form className="nx-panel nx-pad nx-stack" onSubmit={e=>{e.preventDefault();call('invite',Object.fromEntries(new FormData(e.currentTarget)),e.currentTarget)}}>
      <h2>Invite an employee</h2><div className="nx-actions">
      <label className="nx-grow">Employee name<input required name="name" className="nx-field" maxLength={80}/></label>
      <label className="nx-grow">Work email<input type="email" required name="email" className="nx-field"/></label>
      <label className="nx-grow">Department<input name="department" className="nx-field" placeholder="Sales"/></label>
      <button className="nx-btn primary align-end" disabled={busy}><Plus size={16}/>Create link</button></div>
      <small>Share each link privately with the intended employee. It works once for 24 hours. A replacement link allows a password reset. No email is sent.</small>
      {['127.0.0.1','localhost'].includes(location.hostname)&&<p className="nx-notice">Local mode. Set the HTTPS company address before inviting people on other devices.</p>}</form>}
    {m.demo&&<div className="nx-notice">In a company installation the administrator can create invite links, reset access and deactivate employees here.</div>}
    {link&&<div className="nx-panel nx-pad nx-stack"><b>Private employee link</b><input className="nx-field" readOnly onFocus={e=>e.target.select()} value={link}/>
      <div className="nx-actions"><button className="nx-btn" onClick={async()=>{try{await navigator.clipboard.writeText(link);m.notify('Copied')}catch{warn('Select the link to copy it manually.')}}}><Copy size={16}/> Copy</button>
      <button className="nx-btn" onClick={()=>setLink('')}>Hide link</button></div></div>}
    {error&&<p role="alert">{error}</p>}
    <section className="nx-panel"><div className="nx-bar"><h2>Team directory</h2><small>{m.profiles.length} members</small></div>
      {m.profiles.map(p=><div key={p.id} className="nx-line"><div className="nx-grow"><b>{p.full_name}</b><small>{p.email} {p.department} · {label(p.role==='admin'?p.role:p.profile||'rep')}</small></div>
      <span className={'nx-pill '+(!p.active?'red':p.pending?'amber':'green')}>{!p.active?'Inactive':p.pending?'Pending':'Active'}</span>
      {m.admin&&!m.demo&&p.id!==m.actor&&<>
        <form key={(p.profile||'rep')+p.manager} className="nx-actions" onSubmit={e=>{
          e.preventDefault()
          const fields=Object.fromEntries(new FormData(e.currentTarget))
          if(confirm('This change revokes offline copies for this employee and their previous manager. Confirm their pending edits have synced before continuing.'))call('profile',{id:p.id,...fields})
        }}>
          <select aria-label={'Access for '+p.full_name} className="nx-field" name="profile" defaultValue={p.profile||'rep'}>
            <option value="rep">Sales rep</option><option value="manager">Manager</option><option value="support">Support</option>
          </select>
          <select aria-label={'Manager of '+p.full_name} className="nx-field" name="manager" defaultValue={p.manager||''}>
            <option value="">No manager</option>{m.profiles.filter(q=>q.id!==p.id&&q.active&&q.profile==='manager').map(q=><option key={q.id} value={q.id}>{q.full_name}</option>)}
          </select>
          <button className="nx-btn" disabled={busy}>Save access</button>
        </form>
        {p.active&&<button className="nx-btn" disabled={busy} onClick={()=>{if(p.pending||confirm('Using the reset link will revoke this employee’s offline copies. Check pending changes first.'))call('invite',{id:p.id})}}>New link</button>}
        <button className="nx-btn" disabled={busy} onClick={()=>{if(!p.active||confirm('Deactivate this employee and revoke their offline copies? Pending edits will be lost.'))call('member',{id:p.id,active:!p.active})}}>{p.active?'Deactivate':'Reactivate'}</button>
      </>}</div>)}</section>
    {m.admin&&<section className="nx-panel nx-pad nx-stack"><h2>Access policy</h2><p>Sales and support staff see assigned work. Managers can also view work assigned to their direct reports. Contact names and email are shared. Phone numbers are limited to owners, their managers and administrators. Products, campaigns and solutions are shared. Vendors, purchasing and CSV exports are restricted to administrators.</p></section>}
  </div>
}
export function Preferences({m}){
  const [error,warn]=useState('')
  const rules=[['autoLead','When a lead becomes qualified','Create a call reminder for tomorrow.'],['autoDeal','When a deal opens','Schedule the first follow-up for tomorrow.'],['autoCase','When a case reaches high or critical priority','Create a review task for today. Unassigned work goes to the person who triggered it.'],['ai','Enable AI models and connectors','Allow local briefings and agent models. External access also needs approval in CRM agent. Built-in analysis stays available.']]
  async function submit(e){
    e.preventDefault();warn('')
    const data=new FormData(e.currentTarget)
    const input={name:data.get('name'),currency:data.get('currency'),target:Number(data.get('target'))}
    for(const [k] of rules)input[k]=data.has(k)
    try{await m.configure(input)}catch(e){warn(e.message)}
  }
  return <div className="overview"><form className="nx-panel nx-stack nx-pad" onSubmit={submit}>
    <h2>Company settings</h2><label>Company name<input required className="nx-field" name="name" defaultValue={m.company.name} maxLength={80}/></label>
    <div className="nx-actions"><label>Currency<select className="nx-field" name="currency" defaultValue={m.company.currency}>{['INR','USD','EUR','GBP','AED','CAD','AUD','SGD'].map(k=><option key={k}>{k}</option>)}</select></label>
      <label className="nx-grow">Quarterly target<input type="number" min="0" name="target" required className="nx-field" defaultValue={m.company.target}/></label></div>
    <small>Currency is fixed once you create a lead, deal, product or campaign.</small>
    <h2>Workflow rules</h2>
    {rules.map(([k,name,note])=><label key={k} className="rule"><input type="checkbox" name={k} defaultChecked={m.company[k]}/><span>{name}<small>{note}</small></span></label>)}
    <small>Rules apply to future changes and create at most one task per trigger and record.</small>
    {error&&<p role="alert">{error}</p>}
    <button className="nx-btn primary">Save settings</button>
  </form><section className="nx-panel"><div className="nx-bar"><h2>Recent changes</h2></div>
    {m.auditLog.slice(0,15).map(r=><div key={r.id} className="nx-line"><div><b>{r.action}</b><small>{m.owner(r.actor)} · {new Date(r.at).toLocaleString()}</small></div></div>)}
    {!m.auditLog.length&&<p className="nx-empty">Recorded changes appear here in a local installation.</p>}</section></div>
}
