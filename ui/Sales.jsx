import {CompanyPicker} from './Organization'
import {useEffect,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {Columns3,List,Plus,X,Pencil,ArrowRight,CalendarDays} from 'lucide-react'
import {convertible,money,dayLabel,label,matches,nextDay,priorities} from '../lib/workspace'
import {phase,phases,stages} from '../lib/business'
import {leadScore} from '../lib/intelligence'
const singular={leads:'lead',contacts:'contact',deals:'deal',tasks:'activity'}
const options=values=>values.map(v=><option key={v} value={v}>{label(v)}</option>)

export function Edit({m,dialog,close}){
  const ref=useRef(null)
  const {type,row:r={}}=dialog
  const lead=type==='leads',deal=type==='deals',contact=type==='contacts',task=type==='tasks'
  const [step,choose]=useState(deal&&r.id?phase(r):dialog.phase||'discovery')
  useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
  const submit=async e=>{
    e.preventDefault()
    const b=Object.fromEntries(new FormData(e.currentTarget))
    if(task)b.reminder_at=b.reminder_at?new Date(b.reminder_at).toISOString():null
    if(deal||lead)b.value=Number(b.value)
    if(lead)b.confirm_repeat=b.confirm_repeat==='yes'
    if(deal){
      b.probability=Number(b.probability)
      b.phase=step
      b.status=['won','lost'].includes(step)?step:'open'
    }
    const id=await m.save(type,b,r.id)
    if(id&&!r.id&&type!==m.section&&!dialog.stay)m.go(type)
  }
  const closed=['won','lost'].includes(step)
  return <dialog className="nx-dialog" ref={ref} onCancel={e=>{e.preventDefault();close()}} aria-labelledby="edit-title">
    <div className="nx-bar"><h2 id="edit-title">{r.id?'Edit':'New'} {singular[type]}</h2><button aria-label="Dismiss" onClick={close}><X size={18}/></button></div>
    <form className="nx-stack nx-pad" onSubmit={submit}>
      <label>{contact?'Full name':'Title'}<input required className="nx-field" maxLength={180} name={contact?'name':'title'} defaultValue={r.name||r.title}/></label>
      {contact?<><CompanyPicker m={m} row={r} preset={dialog.company}/>
        <label>Work email<input className="nx-field" name="email" type="email" defaultValue={r.email}/></label>
        <label>Job title<input className="nx-field" name="job_title" defaultValue={r.job_title} maxLength={100}/></label>
        <label>Social profile<input className="nx-field" name="social" defaultValue={r.social} maxLength={200}/></label>
        <label>Phone<input className="nx-field" name="phone" type="tel" defaultValue={r.phone}/></label>
        <label>Status<select className="nx-field" name="status" defaultValue={r.status}>{options(['prospect','active','inactive'])}</select></label>
      </>:<label>Contact<select className="nx-field" name={task?'linked_contact_id':'contact_id'} defaultValue={r.contact_id||r.linked_contact_id||dialog.contact||''}>
        <option value="">No linked contact</option>{m.contacts.map(c=><option key={c.id} value={c.id}>{c.name} · {c.company||'Individual'}</option>)}</select></label>}
      {task&&<label>In-app reminder<input className="nx-field" type="datetime-local" name="reminder_at" defaultValue={r.reminder_at?new Date(Date.parse(r.reminder_at)-new Date(r.reminder_at).getTimezoneOffset()*60000).toISOString().slice(0,16):''}/></label>}
      {task&&<label>Repeat<select className="nx-field" name="repeat" defaultValue={r.repeat||'none'}>{options(['none','daily','weekly','monthly'])}</select></label>}
      {task&&<label>Status<select className="nx-field" name="status" defaultValue={r.status}>{options(['todo','in_progress','done'])}</select></label>}
      {lead&&<>
        <label>Industry<input className="nx-field" name="industry" maxLength={80} defaultValue={r.industry}/></label>
        {m.error?.startsWith('Possible duplicate')&&<label className="rule"><input type="checkbox" name="confirm_repeat" value="yes"/>This is a separate enquiry</label>}
        <label>Campaign<select disabled={!!r.converted_at} className="nx-field" name="campaign_id" defaultValue={r.campaign_id||''}><option value="">None</option>
          {m.campaigns.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label>Source<input className="nx-field" name="source" defaultValue={r.source} placeholder="Referral, website, event…"/></label>
        <label>Stage<select className="nx-field" name="stage" defaultValue={r.stage||dialog.phase}>{options(stages)}</select></label></>}
      {deal&&<label>Deal type<select name="deal_type" className="nx-field" defaultValue={r.deal_type||'new_business'}>{options(['new_business','existing_business'])}</select></label>}
      {deal&&<label>Stage<select className="nx-field" value={step} onChange={e=>choose(e.target.value)}>{options(phases)}</select></label>}
      {(deal||lead)&&<label>Amount ({m.company.currency})<input required type="number" min="0" step="0.01" className="nx-field" name="value" defaultValue={r.value??0}/></label>}
      {deal&&!closed&&<label>Win probability (%)<input required type="number" min="0" max="100" className="nx-field" name="probability" defaultValue={r.probability??50}/></label>}
      {(lead||task)&&<label>Priority<select className="nx-field" name="priority" defaultValue={r.priority||'medium'}>{options(priorities)}</select></label>}
      {!contact&&<label>{task?'Due date':closed?'Actual close date':'Expected close date'}
        <input type="date" key={String(closed)} required={task||closed||step==='negotiation'} max={closed?nextDay(0):undefined} className="nx-field" name={lead?'expected_close_date':deal?'close_date':'due_date'}
          defaultValue={closed?(['won','lost'].includes(r.status)?r.close_date:nextDay(0)):r.expected_close_date||r.close_date||r.due_date?.slice(0,10)||(task?nextDay(1):'')}/></label>}
      {(deal||lead)&&<label>Notes<textarea name="notes" className="nx-field" maxLength={4000} defaultValue={r.notes}/></label>}
      {m.admin&&<label>Owner<select name="assigned_to" className="nx-field" defaultValue={r.assigned_to||m.actor}>
        {m.profiles.filter(p=>p.active&&!p.pending||p.id===r.assigned_to).map(p=><option key={p.id} value={p.id}>{p.full_name}{!p.active?' (inactive)':''}</option>)}</select></label>}
      {m.error&&<div role="alert">{m.error}</div>}
      <div className="nx-actions"><button className="nx-btn" type="button" onClick={close}>Cancel</button><button className="nx-btn primary" disabled={m.saving}>Save {singular[type]}</button></div>
    </form></dialog>
}
function toolbar(m,type,q,setQ,extra){
  return <div className="nx-actions"><input type="search" className="nx-field nx-grow" aria-label="Filter records" placeholder="Filter by name, company or owner" value={q} onChange={e=>setQ(e.target.value)}/>
    {type==='leads'&&<Link className="nx-btn" to="/agent">Find web leads<ArrowRight size={15}/></Link>}
    {extra}<button className="nx-btn primary" onClick={()=>m.open({type:type==='tasks'?'task':type})}><Plus size={16}/>New {singular[type]}</button></div>
}
export function Board({m}){
  const lead=m.section==='leads',type=m.section
  const [q,setQ]=useState(''),[list,setList]=useState(!!m.id),[view,setView]=useState(m.id?'selected':'open')
  const linked=new Map(m.deals.filter(d=>d.lead_id).map(d=>[d.lead_id,d.id]))
  const step=r=>lead?r.stage:phase(r)
  const finished=r=>['closed_won','closed_lost','won','lost'].includes(step(r))||lead&&(linked.has(r.id)||r.converted_at)
  const rows=m[type].filter(r=>(view==='all'||view==='selected'&&r.id===m.id||view==='mine'&&r.assigned_to===m.actor||view==='open'&&!finished(r)||view==='closed'&&finished(r))&&
    matches(q,r.title,m.contact(r.contact_id),m.owner(r.assigned_to),r.source,r.industry))
  const lanes=(lead?stages:phases).filter(k=>view!=='open'||!['closed_won','closed_lost','won','lost'].includes(k))
  const canEdit=r=>m.admin||r.assigned_to===m.actor
  async function move(r,k){
    if(!r||!canEdit(r)||step(r)===k)return
    if(!lead&&['won','lost'].includes(k))return m.open({type:'close',deal:r,status:k})
    if(!lead&&['won','lost'].includes(r.status))return m.open({type,row:r})
    await m.save(type,lead?{stage:k}:{phase:k,probability:({discovery:20,proposal:55,negotiation:80})[k]},r.id)
  }
  function controls(r){
    if(!canEdit(r))return lead?<small>View only</small>:<Link className="nx-link" to={m.url('forecast',r.id)}>Open deal</Link>
    return <div className="nx-actions">
      <button className="mini" aria-label={'Edit '+r.title} onClick={()=>m.open({type,row:r})}><Pencil size={14}/></button>
      {lead&&linked.has(r.id)?<Link className="nx-link" to={m.url('forecast',linked.get(r.id))}>View deal →</Link>:
        lead&&convertible(r)?<button className="nx-link" onClick={()=>m.open({type:'convert',lead:r})}>Convert</button>:
        !lead?<Link className="nx-link" to={m.url('forecast',r.id)}>Open deal <ArrowRight size={14}/></Link>:
        r.stage==='prospect'&&<button className="nx-link" onClick={()=>move(r,'qualified')}>Qualify</button>}</div>
  }
  return <div className="nx-stack">{toolbar(m,type,q,setQ,<>
    <select className="nx-field" value={view} onChange={e=>setView(e.target.value)} aria-label="View">
      {m.id&&<option value="selected">Selected record</option>}
      <option value="open">Open {type}</option><option value="mine">My {type}</option><option value="all">All {type}</option><option value="closed">Completed</option></select>
    <button className="nx-btn" onClick={()=>setList(!list)}>{list?<Columns3 size={15}/>:<List size={15}/>}{list?'Board':'List'}</button></>)}
    <div className="nx-between"><b>{rows.length} records · {money(rows.reduce((a,r)=>a+Number(r.value),0))}</b>
      {lead&&<small title="Stage 40, priority 20, buying signals 20, contact 10 and close date 10">Lead score ranks follow-up priority out of 100.</small>}
      <small>{list?'Use the pencil to update a record.':'Drag a card between stages or edit it to change the stage.'}</small></div>
    {list?<section className="nx-panel nx-scroll"><table><thead><tr>{['Name','Owner','Stage','Amount','Close date','Actions'].map(x=><th key={x}>{x}</th>)}</tr></thead>
      <tbody>{rows.map(r=><tr key={r.id}><td><b>{r.title}</b><small>{m.contact(r.contact_id)}</small>{lead&&!finished(r)&&<small>Score · {leadScore(r)}/100</small>}</td><td>{m.owner(r.assigned_to)}</td><td>{label(step(r))}</td><td>{money(r.value)}</td><td>{dayLabel(r.expected_close_date||r.close_date)}</td><td>{controls(r)}</td></tr>)}</tbody></table>
      {!rows.length&&<p className="nx-empty">No matching records.</p>}</section>:
    <div className="board">{lanes.map((k,i)=>{
      const group=rows.filter(r=>step(r)===k)
      return <section key={k} style={{'--stage':['#517dee','#9a66de','#db8727','#149588','#158667','#c95657'][i]}}
        onDragOver={e=>{e.preventDefault();e.currentTarget.classList.add("drop-ready")}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.classList.remove("drop-ready")}} onDrop={e=>{e.preventDefault();e.currentTarget.classList.remove("drop-ready");move(rows.find(r=>r.id===e.dataTransfer.getData('text/plain')),k)}}>
        <div className="nx-between"><h2>{label(k)} <small>{group.length}</small></h2><button aria-label={'Add to '+k} onClick={()=>m.open({type,phase:k})}><Plus size={16}/></button></div>
        <p>{money(group.reduce((sum,r)=>sum+Number(r.value),0))}</p>
        {group.map(r=><article className="nx-panel" key={r.id} draggable={canEdit(r)} onDragStart={e=>e.dataTransfer.setData('text/plain',r.id)}>
          <button className="card-title" disabled={!canEdit(r)&&lead} onClick={()=>canEdit(r)?m.open({type,row:r}):m.go('forecast',r.id)}>{r.title}</button>
          <small>{m.contact(r.contact_id)}</small>
          <div className="nx-between"><strong>{money(r.value)}</strong><span className="nx-pill blue">{lead?label(r.priority)+(finished(r)?'':' · '+leadScore(r)+'/100'):r.probability+'%'}</span></div>
          <small><CalendarDays size={13}/> {dayLabel(r.expected_close_date||r.close_date)}</small>
          <small>{m.owner(r.assigned_to)}</small>{controls(r)}</article>)}
        {!group.length&&<div className="empty-lane">No records</div>}</section>
    })}</div>}</div>
}
export function Directory({m}){
  const [q,setQ]=useState('')
  const rows=m.contacts.filter(c=>matches(q,c.name,c.email,c.phone,c.company,m.owner(c.assigned_to)))
  return <div className="nx-stack">{toolbar(m,'contacts',q,setQ)}
    <section className="nx-panel nx-scroll"><table><thead><tr>{['Contact','Company','Phone','Owner','Status','Actions'].map(x=><th key={x}>{x}</th>)}</tr></thead>
    <tbody>{rows.map(c=><tr key={c.id}><td><Link to={m.url('accounts',c.id)} className="nx-link">{c.name}</Link><small>{c.email}</small><small>{[c.job_title,c.social].filter(Boolean).join(' · ')}</small></td><td>{c.company||'—'}</td>
      <td>{c.phone?<a className="nx-link" href={'tel:'+c.phone.replace(/[^+0-9]/g,'')}>{c.phone}</a>:'—'}</td><td>{m.owner(c.assigned_to)}</td><td><span className="nx-pill blue">{label(c.status)}</span></td>
      <td><div className="nx-actions"><button className="nx-link" onClick={()=>m.open({type:'activity',contact:c.id})}>Log activity</button>
        {(m.admin||m.actor===c.assigned_to)&&<button className="nx-link" onClick={()=>m.open({type:'contacts',row:c})}>Edit</button>}</div></td></tr>)}</tbody></table>
      {!rows.length&&<p className="nx-empty">No contacts in this view.</p>}</section></div>
}
export function Tasks({m}){
  const [q,setQ]=useState(''),[filter,choose]=useState(m.id?'selected':'open')
  const rows=m.tasks.filter(t=>matches(q,t.title,m.contact(t.linked_contact_id),m.owner(t.assigned_to))&&
    (filter==='selected'?m.id===t.id:filter==='open'?t.status!=='done':filter==='today'?t.due_date?.slice(0,10)===nextDay(0):filter==='mine'?t.assigned_to===m.actor:filter==='done'?t.status==='done':true))
    .sort((a,b)=>(a.due_date||'z').localeCompare(b.due_date||'z'))
  return <div className="nx-stack">{toolbar(m,'tasks',q,setQ,<select className="nx-field" value={filter} onChange={e=>choose(e.target.value)} aria-label="Activity filter">
    {m.id&&<option value="selected">Selected activity</option>}{options(['open','today','mine','done','all'])}</select>)}
    <section className="nx-panel">{rows.map(r=><div key={r.id} className="nx-line">
      <div className="nx-grow"><b>{r.title}</b><small>{m.owner(r.assigned_to)} · {m.contact(r.linked_contact_id)} · {label(r.status)}{r.origin?' · Automation':''}{r.repeat&&r.repeat!=='none'?' · '+label(r.repeat):''}</small></div>
      <span className={'nx-pill '+(r.status!=='done'&&r.due_date?.slice(0,10)<nextDay(0)?'red':'blue')}>{dayLabel(r.due_date)}</span>
      <button className="nx-link" onClick={()=>m.open({type:'tasks',row:r})}>Edit</button>
      {r.reminder_at?<small>Reminder {new Date(r.reminder_at).toLocaleString()}</small>:r.acknowledged_at?<small>Dismissed {new Date(r.acknowledged_at).toLocaleString()}</small>:null}
      {r.status!=='done'&&<button className="nx-btn" onClick={()=>m.save('tasks',{status:'done'},r.id)}>Complete</button>}</div>)}
      {!rows.length&&<div className="nx-empty">No activities in this view.</div>}</section></div>
}
