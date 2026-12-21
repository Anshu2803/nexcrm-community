import {CompanyPicker} from './Organization'
import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { caseHours, dayLabel, label, money, nextDay, priorities } from '../lib/workspace.js'

const titles={case:'Open a service case',task:'Schedule a follow-up',activity:'Log an activity',convert:'Convert lead to deal',close:'Close opportunity',closeCase:'Close service case'}

export default function RecordDialog({m,dialog,close}){
  const ref=useRef(null)
  const {type,contact,deal,lead,status}=dialog
  const [kind,selectKind]=useState('call')
  const [priority,setPriority]=useState('medium')
  useEffect(()=>{
    const modal=ref.current
    modal.showModal()
    return ()=>modal.close()
  },[])
  const submit=async e=>{
    e.preventDefault()
    if(m.saving)return
    const form=new FormData(e.currentTarget)
    const get=k=>form.get(k)?.trim()||null
    const contact_id=get('contact')
    const assigned_to=m.client?null:m.admin?get('owner'):m.actor
    if(type==='closeCase'){
      await m.save('crm_cases',{status:'closed'},dialog.record.id)
    }else if(type==='convert'){
      const id=await m.save('convert',{lead_key:lead.id,name:get('name'),company:get('company'),organization_id:get('organization_id'),email:get('email'),win_probability:Number(get('probability'))})
      if(id)m.go('forecast',id)
    }else if(type==='case'){
      const id=await m.save('crm_cases',{contact_id,assigned_to,origin:get('origin'),product_id:get('product'),title:get('title'),description:get('body'),priority})
      if(id)m.go('cases',id)
    }else if(type==='task'){
      await m.save('tasks',{title:get('title'),linked_contact_id:contact_id,linked_deal_id:deal?.id||null,
        priority,assigned_to,reminder_at:get('reminder')?new Date(get('reminder')).toISOString():null,repeat:get('repeat'),status:'todo',due_date:get('date')+'T00:00:00Z'})
    }else if(type==='activity'){
      await m.save('crm_touchpoints',{contact_id,kind,body:get('body'),direction:get('direction'),minutes:Number(get('minutes')),outcome:get('outcome'),module:get('module'),result:get('result'),template:get('template')})
    }else if(type==='close'){
      await m.save('deals',{status,close_date:get('date'),probability:status==='won'?100:0},deal.id)
    }
  }
  return <dialog ref={ref} className="nx-dialog" aria-labelledby="nx-title" onCancel={e=>{e.preventDefault();if(!m.saving)close()}}>
    <div className="nx-bar"><h2 id="nx-title">{titles[type]}</h2><button aria-label="Dismiss" disabled={m.saving} onClick={close}><X size={18}/></button></div>
    <form onSubmit={submit} className="nx-stack nx-pad">
      {type==='convert'&&<>
        <div><h2>{lead.title}</h2><p>{m.contact(lead.contact_id)} · {money(lead.value)} · {dayLabel(lead.expected_close_date)}</p></div>
        {!lead.contact_id&&<><small>Add a new contact and account, or edit the lead to link an existing contact.</small>
          <label>Contact name<input name="name" className="nx-field" required/></label>
          <label>Work email<input name="email" type="email" className="nx-field" required/></label>
          <CompanyPicker m={m} required/></>}
        <label>Win probability (%)<input className="nx-field" name="probability" type="number" min="0" max="100" required defaultValue={50}/></label>
        <small>The open deal will keep the lead’s contact, value and expected close date. Converted leads appear in Completed.</small>
      </>}
      {type==='closeCase'&&<p>Close <b>#{dialog.record.case_no} · {dialog.record.title}</b>? This permanently locks the case and its replies.</p>}
      {type==='close'&&<><p>Mark <b>{deal.title}</b> as {status} for {money(deal.value)}.</p>
        <label>Close date<input type="date" required className="nx-field" name="date" defaultValue={nextDay(0)} max={nextDay(0)}/></label></>}
      {['case','task'].includes(type)&&<label>{type==='case'?'Subject':'Task'}
        <input className="nx-field" name="title" maxLength={180} required pattern=".*\S.*" defaultValue={dialog.title||''} placeholder={type==='case'?'What needs attention?':'What should happen next?'}/></label>}
      {['activity','case','task'].includes(type)&&<label>Contact
        <select name="contact" className="nx-field" required={m.client||type==='activity'} defaultValue={contact||(m.client?m.contacts[0]?.id:'')}>
          {!m.client&&type!=='activity'&&<option value="">No linked contact</option>}
          {m.contacts.map(c=><option key={c.id} value={c.id}>{c.name} {c.company?'· '+c.company:''}</option>)}
        </select></label>}
      {type==='case'&&<><label>Origin<select name="origin" className="nx-field">{['other','email','phone','web','chat'].map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>
        <label>Product<select name="product" className="nx-field"><option value="">None</option>{m.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></>}
      {type==='activity'&&<label>Activity type<select name="kind" className="nx-field" value={kind} onChange={e=>selectKind(e.target.value)}>{['call','meeting','email','note'].map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>}
      {type==='activity'&&kind==='call'&&<>
        <label>Direction<select name="direction" className="nx-field">{['dialed','received','missed'].map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>
        <label>Minutes<input type="number" name="minutes" min={0} max={1440} step=".1" className="nx-field"/></label>
        <label>Outcome<input name="outcome" maxLength={120} className="nx-field"/></label></>}
      {type==='activity'&&kind==='email'&&<>
        <small>Log one outgoing email with its latest known outcome. No message will be sent.</small>
        <label>Template<input name="template" className="nx-field" maxLength={100}/></label>
        <label>Module<select name="module" className="nx-field">{['contacts','leads','deals','cases'].map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>
        <label>Outcome<select name="result" className="nx-field">{['sent','delivered','opened','clicked','replied','bounced'].map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label></>}
      {type==='task'&&<label>Remind me in the app (optional)<input type="datetime-local" className="nx-field" name="reminder"/></label>}
      {type==='task'&&<label>Repeat after completion<select className="nx-field" name="repeat">{['none','daily','weekly','monthly'].map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>}
      {['activity','case'].includes(type)&&<label>{type==='activity'?'Summary · staff only':'Description · internal case team'}
        <textarea className="nx-field" required maxLength={4000} name="body" onInput={e=>e.target.setCustomValidity(e.target.value.trim()?'':'Enter some details.')}/></label>}
      {type==='task'&&<label>Due date<input className="nx-field" required type="date" name="date" defaultValue={dialog.date||nextDay(1)}/></label>}
      {['task','case'].includes(type)&&<>
        <label>Priority<select className="nx-field" value={priority} onChange={e=>setPriority(e.target.value)}>
          {priorities.map(p=><option value={p} key={p}>{label(p)}</option>)}</select></label>
        {type==='case'&&<small>Target resolution within {caseHours[priority]} hours of opening.</small>}
        {m.admin&&<label>Assigned to<select name="owner" className="nx-field" defaultValue={m.actor}>
          {type==='case'&&<option value="">Unassigned</option>}
          {m.profiles.filter(p=>p.active&&!p.pending).map(p=><option key={p.id} value={p.id}>{m.owner(p.id)}</option>)}
        </select></label>}
      </>}
      {m.error&&<div role="alert">{m.error}</div>}
      <div className="nx-actions"><button type="button" className="nx-btn" disabled={m.saving} onClick={close}>Cancel</button>
        <button type="submit" disabled={m.saving} className="nx-btn primary">{m.saving?'Saving…':({task:'Schedule',activity:'Log activity',case:'Create case',convert:'Convert to deal',close:'Mark '+status,closeCase:'Close case'})[type]}</button></div>
    </form>
  </dialog>
}
