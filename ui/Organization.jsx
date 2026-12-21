import {useState} from 'react'
import {Link} from 'react-router-dom'
import {money} from '../lib/workspace'

export function CompanyPicker({m,row={},preset,required=false}){
  const [key,set]=useState(row.organization_id||preset||'')
  return <>
    <label>Company account<select className="nx-field" name="organization_id" value={key} onChange={e=>set(e.target.value)}>
      <option value="">Match by name</option>
      {m.organizations.map(o=><option key={o.id} value={o.id}>{o.name} · {o.id.slice(0,6)}</option>)}
      <option value="new">Create a separate account</option>
    </select></label>
    {(!key||key==='new')&&<label>Company name<input className="nx-field" name="company" required={required||key==='new'} defaultValue={row.company} maxLength={180}/></label>}
  </>
}
export function Organization({m,account:a}){
  if(!m.organizations.some(o=>o.id===a.id))return null
  const parent=m.organizations.find(o=>o.id===a.parent_id)
  return <section className="nx-panel nx-pad nx-stack">
    <div className="nx-between">
      <div><small>Company · {a.id.slice(0,6)}</small><h2>{a.name}</h2></div>
      <div className="nx-actions">
        {(m.admin||m.actor===a.created_by)&&<button className="nx-btn" onClick={()=>m.open({type:'organizations',row:a})}>Edit account</button>}
        <button className="nx-btn primary" onClick={()=>m.open({type:'contacts',company:a.id})}>Add contact</button>
      </div>
    </div>
    {a.review&&<p className="nx-notice">Imported by company name. Review the contacts and save the account to confirm this group.</p>}
    <div className="nx-actions">{parent&&<Link className="nx-link" to={m.url('accounts',parent.id)}>Parent · {parent.name}</Link>}
      {a.industry&&<span>{a.industry}</span>}{a.annual_revenue!=null&&<span>Annual revenue · {money(a.annual_revenue)}</span>}
    </div>
    {(a.billing||a.shipping)&&<div className="form-grid"><div><small>Billing</small>{a.billing||'—'}</div><div><small>Shipping</small>{a.shipping||'—'}</div></div>}
  </section>
}
