import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Download } from 'lucide-react'
import { convertible, csv, dayLabel, dealRisk, forecast, label, matches, money, nextDay, weighted } from '../lib/workspace.js'

async function exportDeals(rows,m){
  if(!await m.exportLog('csv','Sales forecast'))return
  const lines=[['Deal','Company','Owner','Status','Value ('+m.company.currency+')','Probability (%)','Close date','Next action'],
    ...rows.map(d=>[d.title,m.contact(d.contact_id),m.owner(d.assigned_to),d.status,d.value,d.probability,d.close_date,dealRisk(d,m.tasks)])]
  const url=URL.createObjectURL(new Blob([csv(lines)],{type:'text/csv;charset=utf-8;'}))
  const a=document.createElement('a')
  a.href=url
  a.download='nex-pipeline-'+nextDay(0)+'.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export default function Pipeline({m}){
  const [period,setPeriod]=useState('all')
  const [mine,setMine]=useState(false)
  const [view,setView]=useState('All deals')
  const [q,setQ]=useState('')
  const [sort,setSort]=useState('value')
  const f=forecast(m.deals.filter(d=>(!mine||d.assigned_to===m.actor)&&matches(q,d.title,m.contact(d.contact_id),m.owner(d.assigned_to))),period)
  const linked=new Set(m.deals.map(d=>d.lead_id))
  const ready=m.leads.filter(l=>convertible(l)&&!linked.has(l.id)&&(!mine||l.assigned_to===m.actor)&&matches(q,l.title,m.contact(l.contact_id)))
  const rows=f.rows.filter(d=>view==='All deals'||(view==='Open'&&d.status==='open')||(view==='At risk'&&dealRisk(d,m.tasks)))
    .sort((a,b)=>sort==='value'?b.value-a.value:(a.close_date||'z').localeCompare(b.close_date||'z'))
  const active=m.deals.find(d=>d.id===m.id)
  const progress=active && m.tasks.filter(t=>t.linked_deal_id===active.id)
  if(active)return <div className="nx-stack">
    <Link className="nx-link" to={m.url('forecast')}>← Sales forecast</Link>
    <section className="nx-panel nx-pad nx-stack">
      <div className="nx-between"><div><h2>{active.title}</h2><small>{m.owner(active.assigned_to)} · {m.contact(active.contact_id)}</small></div>
        <div className="nx-actions"><span className={'nx-pill '+({open:'blue',won:'green',lost:'red'})[active.status]}>{label(active.status)}</span>
          <button className="nx-btn" onClick={()=>m.open({type:'deals',row:active})}>Edit deal</button></div>
      </div>
      <div className="nx-metrics">{[['Value',money(active.value)],['Probability',(active.probability??50)+'%'],[active.status==='open'?'Expected close':'Close date',dayLabel(active.close_date)],['Weighted value',money(active.status==='won'?active.value:active.status==='lost'?0:weighted(active))]].map(([name,val])=>
        <div key={name}><small>{name}</small><b>{val}</b></div>)}</div>
      <div className="nx-actions">
        {active.status==='open'&&<>
          <button className="nx-btn primary" onClick={()=>m.open({type:'close',deal:active,status:'won'})}>Mark won</button>
          <button className="nx-btn" onClick={()=>m.open({type:'close',deal:active,status:'lost'})}>Mark lost</button></>}
        {m.customers.has(active.contact_id)&&<button className="nx-btn" onClick={()=>m.open({type:'quotes',deal:active})}>New quote</button>}
        {m.customers.has(active.contact_id)&&<Link className="nx-link" to={m.url('accounts',active.contact_id)}>Open account →</Link>}
      </div>
    </section>
    {active.stage_history?.length>0&&<section className="nx-panel nx-pad nx-stack">
      <h2>Stage history</h2><div className="nx-actions">{active.stage_history.map((item,i)=>{
        const end=active.stage_history[i+1]?.at
        const days=Math.max(0,Math.floor(((end?Date.parse(end):m.now)-Date.parse(item.at))/86400000))
        return <div key={i} className="nx-metric"><small>{dayLabel(item.at)}</small><b>{label(item.stage)}</b>
          {(end||active.status==='open')&&<small>{days} days</small>}</div>
      })}</div>
    </section>}
    {m.quotes.some(r=>r.deal_id===active.id)&&<section className="nx-panel"><div className="nx-bar"><h2>Commercial documents</h2></div>
      {['quotes','orders','invoices'].flatMap(k=>m[k].filter(r=>r.deal_id===active.id).map(r=><Link key={r.id} to={m.url(k,r.id)} className="nx-line">{r.title} · {label(r.status)} →</Link>))}</section>}
    <section className="nx-panel"><div className="nx-bar"><h2>Next steps</h2><button className="nx-btn" onClick={()=>m.open({type:'task',contact:active.contact_id,deal:active})}>+ Follow-up</button></div>
      {progress.map(t=><div className="nx-line" key={t.id}><div className="nx-grow"><b>{t.title}</b><small>{dayLabel(t.due_date)} · {m.owner(t.assigned_to)}</small></div>
        {t.status==='done'?<span className="nx-pill green">Done</span>:<button disabled={m.saving} className="nx-btn" onClick={()=>m.save('tasks',{status:'done'},t.id)}>Complete</button>}</div>)}
      {!progress.length&&<p className="nx-empty">No follow-ups scheduled for this deal.</p>}</section>
  </div>
  return <div className="nx-stack">
    <div className="nx-actions">
      <input className="nx-field nx-grow" type="search" aria-label="Find sales" placeholder="Search sales, accounts or owners" value={q} onChange={e=>setQ(e.target.value)}/>
      <button className={'nx-btn '+(mine?'selected':'')} aria-pressed={mine} onClick={()=>setMine(!mine)}>My sales</button>
      {<Link className="nx-btn primary" to="/deals">Manage deals</Link>}
    </div>
    <section className="nx-panel">
      <div className="nx-bar"><h2>Forecast by close date</h2>
        <select className="nx-field" aria-label="Forecast period" value={period} onChange={e=>setPeriod(e.target.value)}>
          <option value="all">All dates</option><option value="month">This month</option><option value="quarter">This quarter</option>
        </select></div>
      <div className="nx-metrics">{[['Open pipeline',money(f.pipeline)],['Weighted forecast',money(f.weighted)],['Closed won',money(f.booked)],['Win rate',f.winRate===null?'—':f.winRate+'%']].map(([title,value])=>
        <div key={title} className="nx-metric"><span>{title}</span><strong>{value}</strong></div>)}</div>
      <div className="nx-pad nx-dim">Weighted forecast uses each open deal’s value × probability. {period!=='all'&&'Open deals without a close date are excluded.'}</div>
    </section>
    <section className="nx-panel">
      <div className="nx-bar"><div className="nx-tabs">{['All deals','Open','At risk'].map(t=><button key={t} aria-pressed={t===view} onClick={()=>setView(t)}>{t}</button>)}</div>
        <div className="nx-actions"><select aria-label="Sort deals" className="nx-field" value={sort} onChange={e=>setSort(e.target.value)}>
          <option value="value">Highest value</option><option value="date">Earliest close</option></select>
          {m.admin&&<button className="nx-btn" disabled={!rows.length} onClick={()=>exportDeals(rows,m)}><Download size={15}/>CSV</button>}</div>
      </div>
      <div className="nx-scroll"><table><thead><tr>{['Opportunity','Owner','Value','Probability','Close date','Status / next action'].map(t=><th key={t}>{t}</th>)}</tr></thead>
        <tbody>{rows.map(d=><tr key={d.id}>
          <td><Link className="nx-link" to={m.url('forecast',d.id)}>{d.title}</Link><small>{m.contact(d.contact_id)}</small></td>
          <td>{m.owner(d.assigned_to)}</td><td>{money(d.value)}</td><td>{d.probability??50}%<div className="nx-track"><div style={{width:(d.probability??50)+'%'}}/></div></td>
          <td>{dayLabel(d.close_date)}</td><td><Link to={m.url('forecast',d.id)} className={'nx-pill '+(dealRisk(d,m.tasks)?'amber':d.status==='lost'?'red':'green')}>{dealRisk(d,m.tasks)||label(d.status)}</Link></td></tr>)}</tbody>
      </table></div>
      {!rows.length&&<p className="nx-empty">No deals match this view.</p>}
    </section>
    <section className="nx-panel"><div className="nx-bar"><h2>Ready to convert <small>{ready.length} · all dates</small></h2>
      {<Link to="/leads" className="nx-link">Lead board →</Link>}</div>
      {ready.map(l=><div key={l.id} className="nx-line"><div className="nx-grow"><b>{l.title}</b><small>{m.contact(l.contact_id)} · {label(l.stage)}</small></div>
        <span>{money(l.value)}</span><button className="nx-btn" onClick={()=>m.open({type:'convert',lead:l})}>Convert to deal</button></div>)}
      {!ready.length&&<p className="nx-empty">Qualified leads without a linked deal will appear here.</p>}
    </section>
  </div>
}
