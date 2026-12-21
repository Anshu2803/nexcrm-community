import {useEffect,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {Bell,MessageCircle,Send,X,CheckCheck,ClipboardCheck} from 'lucide-react'

const colleagues=m=>m.profiles.filter(p=>p.id!==m.actor&&p.active&&!p.pending)
export function TeamMessages({m}){
  const dialog=useRef(null),end=useRef(null)
  const people=colleagues(m),messages=m.messages||[]
  const [peer,select]=useState(''),[open,toggle]=useState(false)
  const [text,change]=useState({})
  const id=people.find(p=>p.id===peer)?.id||people[0]?.id
  const thread=messages.filter(r=>r.created_by===id||r.recipient===id).reverse()
  const [seen,read]=useState({})
  const unread=p=>messages.find(r=>r.created_by===p.id&&r.recipient===m.actor)?.id!==seen[p.id]
  useEffect(()=>{
    if(!open)return
    end.current?.scrollIntoView({block:'nearest'})
    const latest=messages.find(r=>r.created_by===id&&r.recipient===m.actor)
    if(latest)read(s=>({...s,[id]:latest.id}))
  },[open,id,messages.length])
  const send=async e=>{
    e.preventDefault()
    if(m.saving||!text[id]?.trim())return
    const body=text[id]
    const result=await m.save('messages',{body,recipient:id})
    if(result)change(s=>s[id]===body?{...s,[id]:''}:s)
  }
  return <>
    <button type="button" className="team-chat" title="Team messages" aria-label="Team messages" onClick={()=>{toggle(true);dialog.current.showModal()}}>
      <MessageCircle size={19}/>{people.some(unread)&&<i/>}
    </button>
    <dialog className="nx team-panel" aria-label="Team messages" ref={dialog} onClose={()=>toggle(false)}>
      <div className="nx-bar"><h2>Team messages</h2><button aria-label="Close team messages" onClick={()=>dialog.current.close()}><X size={18}/></button></div>
      {id?<div className="conversation">
        <select className="nx-field" value={id} aria-label="Choose colleague" onChange={e=>select(e.target.value)}>
          {people.map(p=><option key={p.id} value={p.id}>{p.full_name}{unread(p)?' • New':''}</option>)}
        </select>
        <small>Direct messages are kept in company backups. Open the app to sync.</small>
        <div className="chat-log" role="log" aria-label="Conversation">
          {!thread.length&&<p className="nx-empty">Start a conversation with {m.owner(id)}.</p>}
          {thread.map(r=><div key={r.id} className={'bubble '+(r.created_by===m.actor?'mine':'')}>
            <div>{r.body}</div><small>{new Date(r.created_at).toLocaleString()}</small>
          </div>)}<div ref={end}/>
        </div>
        {m.error&&<span role="alert">{m.error}</span>}
        <form className="nx-actions" onSubmit={send}><input className="nx-field nx-grow" aria-label="Message" maxLength={2000} placeholder="Write a message" value={text[id]||''} onChange={e=>change({...text,[id]:e.target.value})}/>
          <button className="nx-btn primary" disabled={m.saving||!text[id]?.trim()}><Send size={15}/>Send</button>
        </form>
      </div>:<p className="nx-pad">A colleague will appear here after accepting an invitation.</p>}
    </dialog>
  </>
}
export function Reminders({m}){
  const due=m.tasks.filter(t=>t.assigned_to===m.actor&&t.status!=='done'&&t.reminder_at&&Date.parse(t.reminder_at)<=m.now)
    .sort((a,b)=>a.reminder_at.localeCompare(b.reminder_at))
  const task=due[0]
  if(!task)return null
  return <section className="nx-panel nx-line reminder" role="status">
    <Bell size={18}/><div className="nx-grow"><small>{due.length} due • {new Date(task.reminder_at).toLocaleString()}</small>
      <Link to={m.url('tasks',task.id)}><b>{task.title}</b></Link></div>
    <button className="nx-btn" disabled={m.saving} onClick={()=>m.save('tasks',{reminder_at:new Date(Date.now()+600000).toISOString()},task.id)}>Snooze 10 min</button>
    <button className="nx-btn" disabled={m.saving} onClick={()=>m.save('tasks',{dismiss:true},task.id)}>Dismiss</button>
  </section>
}
export function Approvals({m}){
  const [form,show]=useState(false),[past,toggle]=useState(false)
  const people=colleagues(m)
  const submit=async e=>{
    e.preventDefault()
    const ok=await m.save('approvals',Object.fromEntries(new FormData(e.currentTarget)))
    if(ok){show(false);toggle(false)}
  }
  const requests=(m.approvals||[]).filter(r=>past?r.status!=='pending':r.status==='pending')
  return <section className="nx-panel">
    <div className="nx-bar"><h2><ClipboardCheck size={17}/>Approvals</h2><div className="nx-actions">
      <button className="nx-link" onClick={()=>toggle(!past)}>{past?'Pending':'Decisions'}</button>
      <button className="nx-btn" onClick={()=>show(!form)}>{form?'Cancel':'Request approval'}</button></div>
    </div>
    {form&&(!people.length?<p className="nx-pad">Invite a colleague first.</p>:<form onSubmit={submit} className="nx-stack nx-pad">
      <div className="form-grid">
        <label>Request<input required className="nx-field" name="title" maxLength={180} placeholder="Approve a proposal"/></label>
        <label>Reviewer<select className="nx-field" name="reviewer" required><option value="">Choose a colleague</option>
          {people.map(p=><option key={p.id} value={p.id}>{p.full_name}</option>)}
        </select></label>
      </div>
      <label>Details<textarea className="nx-field" name="details" maxLength={2000}/></label>
      <small>Visible to the requester, reviewer and administrator. Decisions are recorded here and do not change quotes or orders.</small>
      <button className="nx-btn primary" disabled={m.saving}>Submit request</button>
    </form>)}
    {requests.map(r=><div className="nx-line" key={r.id}>
      <div className="nx-grow"><b>{r.title}</b><div>{r.details}</div><small>{m.owner(r.created_by)} → {m.owner(r.reviewer)} • {new Date(r.decided_at||r.created_at).toLocaleString()}</small></div>
      {!past&&r.reviewer===m.actor?<div className="nx-actions">{['approved','rejected'].map(status=><button className="nx-btn" key={status} disabled={m.saving} onClick={()=>m.save('approvals',{status},r.id)}>
        {status==='approved'?<><CheckCheck size={14}/>Approve</>:'Reject'}</button>)}</div>:<span className={'nx-pill '+(r.status==='approved'?'green':past?'red':'amber')}>{r.status}</span>}
    </div>)}
    {!requests.length&&!form&&<small className="nx-pad">No {past?'decisions':'pending requests'}.</small>}
  </section>
}
