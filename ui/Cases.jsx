import { useState } from 'react'
import { Link } from 'react-router-dom'
import { caseActive, caseClock, caseStates, label, matches, priorities } from '../lib/workspace.js'

const stamp=date=>new Date(date).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
export default function Cases({m}){
  const [query,setQuery]=useState('')
  const [filter,setFilter]=useState('Active')
  const [priority,setPriority]=useState('')
  const [reply,setReply]=useState('')
  const active=m.crm_cases.find(c=>c.id===m.id)
  const rows=m.crm_cases.filter(c=>{
    if(!matches(query,c.case_no,c.title,m.contact(c.contact_id),m.owner(c.assigned_to)))return false
    if(priority && priority!==c.priority)return false
    if(filter==='Mine')return c.assigned_to===m.actor
    if(filter==='Overdue')return caseActive(c) && Date.parse(c.due_at)<=m.now
    if(filter==='Active')return caseActive(c)
    if(filter==='Finished')return !caseActive(c)
    return true
  }).sort((a,b)=>a.due_at.localeCompare(b.due_at))
  if(!active)return <div className="nx-stack">
    <div className="nx-actions"><input type="search" className="nx-field nx-grow" placeholder="Search case number, subject or customer" aria-label="Search cases"
      value={query} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Filter priority" className="nx-field" value={priority} onChange={e=>setPriority(e.target.value)}>
        <option value="">Any priority</option>{priorities.map(p=><option key={p} value={p}>{label(p)}</option>)}</select>
      {(!m.client||m.contacts.length>0)&&<button className="nx-btn primary" onClick={()=>m.open({type:'case'})}>+ New case</button>}
    </div>
    {m.client&&!m.contacts.length&&<p className="nx-notice">Ask your administrator to link your contact before opening a case.</p>}
    <section className="nx-panel">
      <div className="nx-tabs">{['Active',...m.client?[]:['Mine'],'Overdue','Finished','All'].map(t=>
        <button key={t} aria-pressed={filter===t} onClick={()=>setFilter(t)}>{t}</button>)}</div>
      <div className="nx-scroll"><table><thead><tr><th>Case</th><th>Account</th><th>Priority</th><th>Status</th>{!m.client&&<th>Owner</th>}<th>Resolution target</th></tr></thead>
        <tbody>{rows.map(c=>{
          const clock=caseClock(c,m.now)
          return <tr key={c.id}>
            <td><Link to={m.url('cases',c.id)} className="nx-link">{c.title}</Link><small>#{c.case_no} · {stamp(c.created_at)}</small></td>
            <td>{m.contact(c.contact_id)}</td><td><span className={'nx-pill '+({critical:'red',high:'amber',medium:'blue',low:'green'})[c.priority]}>{label(c.priority)}</span></td>
            <td>{label(c.status)}</td>{!m.client&&<td>{m.owner(c.assigned_to)}</td>}<td><span className={'nx-pill '+clock.tone}>{clock.text}</span><small>{stamp(c.due_at)}</small></td></tr>
        })}</tbody></table></div>
      {!rows.length&&<p className="nx-empty">No cases match this view.</p>}
    </section>
  </div>
  const allowed=!m.client && active.status!=='closed' && (m.admin||active.assigned_to===m.actor)
  const thread=m.crm_case_messages.filter(r=>r.case_id===active.id).sort((a,b)=>a.created_at.localeCompare(b.created_at))
  const send=async e=>{
    e.preventDefault()
    if(!reply.trim()||m.saving)return
    if(await m.save('crm_case_messages',{body:reply.trim(),case_id:active.id}))setReply('')
  }
  const assignees=m.profiles.filter(p=>p.active&&!p.pending)
  const edit=(field,value)=>{
    if(value==='closed')return m.open({type:'closeCase',record:active})
    m.save('crm_cases',{[field]:value||null},active.id)
  }
  return <div className="nx-stack">
    <Link className="nx-link" to={m.url('cases')}>← Case queue</Link>
    <div className="nx-columns case-detail">
      <section className="nx-panel nx-pad nx-stack">
        <small>Case #{active.case_no} · {stamp(active.created_at)}</small>
        <h2>{active.title}</h2><p className="nx-pre">{active.description}</p>
        <hr/><h2>Conversation</h2>
        {thread.map(r=><article key={r.id} className="nx-message">
          <small>{r.created_by===m.actor?'You':m.client?'Support team':m.people.has(r.created_by)?m.owner(r.created_by):'Participant'} · {stamp(r.created_at)}</small>
          <p className="nx-pre">{r.body}</p></article>)}
        {active.status==='closed'?<p>This case is closed.</p>:<form className="nx-stack" onSubmit={send}>
          <label>Reply · internal case team
            <textarea required maxLength={4000} className="nx-field" value={reply} onChange={e=>setReply(e.target.value)} placeholder="Write a reply…"/></label>
          <div><button className="nx-btn primary" disabled={m.saving||!reply.trim()}>Post reply</button></div>
        </form>}
      </section>
      <aside className="nx-panel nx-pad nx-stack">
        <h2>Case details</h2>
        {!m.client&&m.customers.has(active.contact_id)?<Link className="nx-link" to={m.url('accounts',active.contact_id)}>{m.contact(active.contact_id)} →</Link>:<b>{m.contact(active.contact_id)}</b>}
        <label>Origin<select className="nx-field" value={active.origin||'other'} disabled={!allowed||m.saving} onChange={e=>edit('origin',e.target.value)}>
          {['other','email','phone','web','chat'].map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>
        <label>Product<select className="nx-field" value={active.product_id||''} disabled={!allowed||m.saving} onChange={e=>edit('product_id',e.target.value)}>
          <option value="">None</option>{m.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Resolution article<select className="nx-field" value={active.solution_id||''} disabled={!allowed||m.saving} onChange={e=>edit('solution_id',e.target.value)}>
          <option value="">None</option>{m.solutions.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
        <Link className="nx-link" to={m.url('solutions',active.solution_id)}>{active.solution_id?'Read solution':'Browse knowledge base'} →</Link>
        <label>Status<select className="nx-field" value={active.status} disabled={!allowed||m.saving} onChange={e=>edit('status',e.target.value)}>
          {caseStates.filter(s=>s!=='closed'||['resolved','closed'].includes(active.status)).map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
        <label>Priority<select className="nx-field" value={active.priority} disabled={!allowed||m.saving} onChange={e=>edit('priority',e.target.value)}>
          {priorities.map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
        {m.admin&&<label>Assigned to<select className="nx-field" disabled={!allowed||m.saving} value={active.assigned_to||''} onChange={e=>edit('assigned_to',e.target.value)}>
          <option value="">Unassigned</option>
          {active.assigned_to&&!assignees.some(p=>p.id===active.assigned_to)&&<option value={active.assigned_to}>Inactive staff member</option>}
          {assignees.map(p=><option key={p.id} value={p.id}>{m.owner(p.id)}</option>)}</select></label>}
        <div><small>Resolution target</small><b>{stamp(active.due_at)} · {caseClock(active,m.now).text}</b></div>
        {active.status==='resolved'&&allowed&&<small>Closing the case will lock it and its replies.</small>}
      </aside>
    </div>
  </div>
}
