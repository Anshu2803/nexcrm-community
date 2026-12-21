import {Organization} from './Organization'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, ChevronRight, Mail, Phone } from 'lucide-react'
import { caseActive, dayLabel, forecast, label, matches, money } from '../lib/workspace.js'

import {formatPrice,bookStatus} from '../lib/commerce'
export default function Accounts({m}){
  const [search,setSearch]=useState('')
  const [tab,setTab]=useState('Timeline')
  const accounts=m.accounts.filter(a=>matches(search,a.name,...a.contacts.flatMap(c=>[c.name,c.phone,c.email])))
  const selected=m.accounts.find(a=>a.id===m.id||a.contacts.some(c=>c.id===m.id))
  const current=selected?.contacts.find(c=>c.id===m.id)||selected?.contacts[0]
  if(!selected)return <div className="nx-stack">
    <div className="nx-actions"><input className="nx-field nx-grow" type="search" aria-label="Search accounts" value={search}
      onChange={e=>setSearch(e.target.value)} placeholder="Find a company, contact, phone or email"/>
      <button className="nx-btn primary" onClick={()=>m.open({type:"organizations"})}>New account</button><Link className="nx-btn" to="/contacts">Manage contacts</Link></div>
    <section className="nx-panel"><div className="nx-bar"><h2>Customer directory <small>{accounts.length}</small></h2><small>{accounts.length} accounts</small></div>
      <div className="nx-scroll"><table><thead><tr>{['Account','People','Open deals','Pipeline','Revenue','Active cases',''].map(t=><th key={t}>{t}</th>)}</tr></thead>
        <tbody>{accounts.map(a=>{
          const f=forecast(a.deals)
          return <tr key={a.id}><td><Link className="nx-link" to={m.url('accounts',a.id)}><Building2 size={16}/>{a.name}</Link>
            <small>{a.review?'Review group':a.contacts[0]?.name||'No contacts'}</small></td><td>{a.contacts.length}</td><td>{f.open.length}</td><td>{money(f.pipeline)}</td><td>{money(f.booked)}</td>
            <td>{a.cases.filter(caseActive).length}</td><td><Link aria-label={'View '+a.name} to={m.url('accounts',a.id)}><ChevronRight size={18}/></Link></td></tr>
        })}</tbody></table></div>
      {!accounts.length&&<p className="nx-empty">No matching business accounts. Add a contact with a company to start.</p>}
    </section></div>

  if(!current)return <div className="nx-stack"><Link className="nx-link" to="/accounts">All accounts</Link><Organization m={m} account={selected}/></div>
  const ids=new Set(selected.contacts.map(c=>c.id))
  const docs=['quotes','orders','invoices'].flatMap(k=>m[k].filter(r=>r.organization_id?r.organization_id===selected.id:ids.has(r.contact_id)).map(r=>({...r,page:k})))
  const history=[
    ...docs.map(r=>({...r,title:r.title+' · '+label(bookStatus(r)),body:formatPrice(r.currency,r.total)})),
    ...m.meetings.filter(r=>ids.has(r.contact_id)).map(r=>({...r,title:'Meeting · '+r.title,body:new Date(r.start).toLocaleString()+' · '+label(r.status)})),
    ...m.crm_touchpoints.filter(t=>ids.has(t.contact_id)).map(t=>({...t,title:label(t.kind)+' · '+m.customers.get(t.contact_id)?.name,
      body:[t.direction&&label(t.direction),t.minutes!=null?t.minutes+' min':'',t.outcome,t.template,t.result&&label(t.result),t.body].filter(Boolean).join(' · ')})),
    ...selected.contacts.map(c=>({...c,title:'Contact added · '+c.name})),
    ...selected.leads.map(l=>({...l,title:'Lead created · '+l.title})),
    ...selected.deals.map(d=>({...d,title:'Deal created · '+d.title,body:money(d.value) + ' · '+label(d.deal_type||'new_business')})),
    ...selected.cases.map(c=>({...c,title:'Case #'+c.case_no+' opened · '+c.title})),
    ...selected.tasks.map(t=>({...t,title:'Follow-up added · '+t.title})),
  ].sort((a,b)=>b.created_at.localeCompare(a.created_at))
  const sales=forecast(selected.deals)
  const launch=type=>m.open({type,contact:current.id})
  return <div className="nx-stack">
    <Link className="nx-link" to={m.url('accounts')}>← All accounts</Link>
    <Organization m={m} account={selected}/>
    <section className="nx-panel nx-pad nx-stack"><div className="nx-between">
      <div><h2>{selected.name}</h2><small>{money(sales.pipeline)} in pipeline · {money(sales.booked)} won</small></div>
      <div className="nx-actions"><button className="nx-btn" onClick={()=>launch('case')}>Open case</button><button className="nx-btn" onClick={()=>launch('task')}>Plan follow-up</button>
        <button className="nx-btn" onClick={()=>launch('meetings')}>Schedule meeting</button><button className="nx-btn primary" onClick={()=>launch('activity')}>Log activity</button></div></div>
      <div className="nx-actions">{selected.contacts.map(c=><Link key={c.id} className={'nx-btn '+(current.id===c.id?'selected':'')} to={m.url('accounts',c.id)}>{c.name}</Link>)}</div>
      <div className="nx-actions">{current.email&&<a className="nx-link" href={'mailto:'+current.email}><Mail size={15}/>{current.email}</a>}
        {current.phone&&<a className="nx-link" href={'tel:'+current.phone}><Phone size={15}/>{current.phone}</a>}
        <small>Owner · {m.owner(current.assigned_to)}</small>
        {(m.admin||current.assigned_to===m.actor)&&<button className="nx-link" onClick={()=>m.open({type:'contacts',row:current})}>Edit contact</button>}</div>
    </section>
    <section className="nx-panel"><div className="nx-tabs">{['Timeline','Sales','Documents','Follow-ups','Cases'].map(t=>
      <button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div>
      {tab==='Timeline'&&history.map(e=><div className="nx-line" key={e.id}><i className="nx-dot"/><div className="nx-grow"><b>{e.title}</b>{e.body&&<p className="nx-pre">{e.body}</p>}</div><small>{dayLabel(e.created_at)}</small></div>)}
      {tab==='Documents'&&<>
        {docs.map(r=><Link key={r.id} className="nx-line" to={m.url(r.page,r.id)}><b className="nx-grow">{r.title} · {r.party}</b><span>{label(bookStatus(r))}</span><span>{formatPrice(r.currency,r.total)}</span><ChevronRight size={16}/></Link>)}
        {!docs.length&&<p className="nx-empty">No quotes, orders or invoices for this account.</p>}
        <div className="nx-pad"><button className="nx-btn" onClick={()=>launch('quotes')}>+ New quote</button></div></>}
      {tab==='Sales'&&<>
        {selected.leads.map(l=><div className="nx-line" key={l.id}><b className="nx-grow">{l.title}</b><span>Lead · {label(l.stage)}</span><span>{money(l.value)}</span></div>)}
        {selected.deals.map(d=><Link className="nx-line" key={d.id} to={m.url('forecast',d.id)}><b className="nx-grow">{d.title}</b><span>Deal · {label(d.status)}</span><span>{money(d.value)}</span><ChevronRight size={16}/></Link>)}
        {!selected.deals.length&&!selected.leads.length&&<p className="nx-empty">No linked sales.</p>}</>}
      {tab==='Follow-ups'&&<>
        {selected.tasks.map(t=><div key={t.id} className="nx-line"><b className="nx-grow">{t.title}</b><small>{dayLabel(t.due_date)} · {label(t.status)}</small>
          {t.status!=='done'&&<button disabled={m.saving} className="nx-btn" onClick={()=>m.save('tasks',{status:'done'},t.id)}>Complete</button>}</div>)}
        {!selected.tasks.length&&<p className="nx-empty">No linked follow-ups.</p>}</>}
      {tab==='Cases'&&<>
        {selected.cases.map(c=><Link key={c.id} className="nx-line" to={m.url('cases',c.id)}><b className="nx-grow">#{c.case_no} · {c.title}</b><span>{label(c.status)}</span><ChevronRight size={16}/></Link>)}
        {!selected.cases.length&&<p className="nx-empty">No service cases for this account.</p>}</>}
    </section>
  </div>
}
