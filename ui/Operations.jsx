import {useEffect,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {X} from 'lucide-react'
import {dayLabel,matches,label,nextDay,convertible} from '../lib/workspace'
import {localDay} from '../lib/records'
import {books,names as modules,formatPrice,bookStatus} from '../lib/commerce'
import {leadScore} from '../lib/intelligence'
import {dataset} from '../lib/reports'
import {BookForm} from './Commerce'


const names={...modules,organizations:'Account'}
const forms={
  organizations:[['name','Company name','required'],['parent_id','Parent company','organizations'],['industry','Industry'],['annual_revenue','Annual revenue','amount'],['billing','Billing address','textarea'],['shipping','Shipping address','textarea']],
  products:[['name','Product name','required'],['sku','SKU','required'],['category','Category'],['price','Unit price','number'],['tax','Tax %','number'],['support_end','Support ends','date'],['active','Status',['active','inactive']]],
  vendors:[['name','Supplier name','required'],['email','Work email','email'],['phone','Phone','tel'],['address','Address','textarea']],
  campaigns:[['name','Campaign name','required'],['channel','Channel',['email','event','ads','social','other']],['start','Start','date'],['end','End','date'],['cost','Campaign cost','number']],
  solutions:[['title','Article title','required'],['product_id','Product','products'],['body','Solution','textarea']],
  meetings:[['title','Subject','required'],['start','Starts in your local time','datetime-local'],['contact_id','Contact','contacts'],['lead_id','Lead','leads'],['locality','Locality'],['territory','Territory'],['assigned_to','Owner','profiles'],['notes','Agenda / notes','textarea']]
}
const time=value=>{const d=new Date(value);return localDay(d)+'T'+d.toTimeString().slice(0,5)}
export function OperationsDialog({m,dialog,close}){
  const ref=useRef(null)
  const {type,row:r={}}=dialog
  useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
  const submit=async e=>{
    e.preventDefault()
    if(type==='transition')return m.save(dialog.table,{status:dialog.status},r.id)
    const b=Object.fromEntries(new FormData(e.currentTarget))
    for(const k of ['price','tax','cost'])if(k in b)b[k]=Number(b[k])
    if(type==='products')b.active=b.active==='active'
    if(type==='meetings')b.start=new Date(b.start).toISOString()
    const id=await m.save(type,b,r.id)
    if(id)m.go(type==='organizations'?'accounts':type,id)
  }
  return <dialog ref={ref} className={'nx-dialog '+(books[type]?'wide-dialog':'')} onCancel={e=>{e.preventDefault();close()}} aria-labelledby="op-title">
    <div className="nx-bar"><h2 id="op-title">{dialog.title||(r.id?'Edit ':'New ')+names[type].toLowerCase()}</h2><button onClick={close} aria-label="Close"><X size={18}/></button></div>
    {books[type]?<BookForm m={m} dialog={dialog} close={close}/>:<form className="nx-stack nx-pad" onSubmit={submit}>
      {type==='transition'?<p>{dialog.title} for <b>{r.title} · {formatPrice(r.currency,r.total)}</b>? This updates the record and cannot be undone. Nothing will be sent externally.</p>:
        forms[type].map(([key,name,kind])=>{
          if(key==='assigned_to'&&!m.admin)return null
          const value=key==='active'?(r.active===false?'inactive':'active'):kind==='datetime-local'?time(r.start||m.now+3600000):
            r[key]??(key==='assigned_to'?m.actor:key==='contact_id'?dialog.contact:kind==='number'?0:undefined)
          const props={name:key,defaultValue:value,className:'nx-field'}
          return <label key={key}>{name}
            {kind==='textarea'?<textarea {...props} required={key==='body'} maxLength={key==='body'?8000:key==='address'?500:4000}/>:
              Array.isArray(kind)?<select {...props}>{kind.map(v=><option key={v} value={v}>{label(v)}</option>)}</select>:
              ['organizations','products','contacts','leads','profiles'].includes(kind)?<select {...props}>
                {kind!=='profiles'&&<option value="">None</option>}{m[kind].filter(x=>kind==='organizations'?x.id!==r.id:kind!=='profiles'||x.active&&!x.pending).map(x=><option key={x.id} value={x.id}>{x.title||x.full_name||x.name}{x.company&&' · '+x.company}</option>)}</select>:
              <input {...props} type={kind==='amount'?'number':!kind||kind==='required'?'text':kind} required={['number','required','datetime-local'].includes(kind)} maxLength={180}
                min={['number','amount'].includes(kind)?0:undefined} max={key==='tax'?100:undefined} step={['amount','number'].includes(kind)?'.01':undefined}/>}
          </label>
        })}
      {type==='solutions'&&<small>All employees can read articles and comments. Keep private case details out of the knowledge base.</small>}
      {m.error&&<div role="alert">{m.error}</div>}
      <div className="nx-actions"><button type="button" className="nx-btn" onClick={close}>Cancel</button>
        <button disabled={m.saving} className="nx-btn primary">{type==='transition'?'Confirm':'Save '+names[type].toLowerCase()}</button></div>
    </form>}
  </dialog>
}
const stamp=d=>new Date(d).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
function Article({m,r}){
  const comments=m.solution_comments.filter(c=>c.solution_id===r.id)
  const cases=m.crm_cases.filter(c=>c.solution_id===r.id)
  const [note,change]=useState('')
  return <div className="nx-stack"><Link className="nx-link" to="/solutions">← All solutions</Link>
    <article className="nx-panel nx-stack nx-pad"><div className="nx-between"><h2>{r.title}</h2>
      {(m.admin||m.actor===r.created_by)&&<button className="nx-btn" onClick={()=>m.open({type:'solutions',row:r})}>Edit</button>}</div>
      <small>{m.owner(r.created_by)} · {m.products.find(x=>x.id===r.product_id)?.name||'General'} · {cases.length} linked cases</small>
      <p className="nx-pre">{r.body}</p>
      {cases.map(c=><Link className="nx-link" to={m.url('cases',c.id)} key={c.id}>#{c.case_no} · {c.title}</Link>)}</article>
    <section className="nx-stack nx-panel nx-pad"><h2>Comments · {comments.length}</h2>
      {comments.map(c=><div key={c.id} className="nx-message"><small>{m.owner(c.created_by)} · {stamp(c.created_at)}</small><p className="nx-pre">{c.body}</p></div>)}
      <form className="nx-stack" onSubmit={async e=>{e.preventDefault();if(await m.save('solution_comments',{solution_id:r.id,body:note}))change('')}}>
        <label>Comment visible to all staff<textarea className="nx-field" required maxLength={2000} value={note} onChange={e=>change(e.target.value)}/></label>
        <div><button className="nx-btn primary" disabled={m.saving||!note.trim()}>Post comment</button></div></form>
    </section></div>
}
export function Operations({m}){
  const type=m.section
  const [q,search]=useState(''),[status,choose]=useState('')
  const active=m[type].find(r=>r.id===m.id)
  if(type==='solutions'&&active)return <Article m={m} r={active}/>
  const meeting=type==='meetings',solution=type==='solutions'
  const metrics=type==='campaigns'?dataset(m,'Campaigns'):null
  const product=id=>m.products.find(p=>p.id===id)?.name
  const price=v=>formatPrice(m.company.currency,Math.round(v*100))
  const rows=m[type].filter(r=>(!active||active.id===r.id)&&(!status||status===r.status)&&matches(q,r.name,r.title,r.sku,r.category,r.email,r.locality,r.territory,r.channel,r.body,product(r.product_id),m.contact(r.contact_id)))
  if(meeting)rows.sort((a,b)=>a.start.localeCompare(b.start))
  const received=id=>m.purchases.filter(r=>r.status==='received').flatMap(r=>r.lines).reduce((n,l)=>n+(l.product_id===id?l.quantity:0),0)
  const canCreate=m.admin||meeting||solution
  return <div className="nx-stack"><div className="nx-actions">
    {active?<Link className="nx-link nx-grow" to={m.url(type)}>← All {type}</Link>:<>
      <input type="search" className="nx-field nx-grow" placeholder={'Search '+type} aria-label={'Search '+type} value={q} onChange={e=>search(e.target.value)}/>
      {meeting&&<select className="nx-field" aria-label="Meeting status" value={status} onChange={e=>choose(e.target.value)}><option value="">All meetings</option>
        {['planned','completed','cancelled'].map(v=><option value={v} key={v}>{label(v)}</option>)}</select>}</>}
    {canCreate&&<button className="nx-btn primary" onClick={()=>m.open({type})}>+ New {names[type].toLowerCase()}</button>}</div>
    {metrics&&<small>Link a campaign when creating or editing a lead. Revenue counts won deals from converted leads visible to you.</small>}
    {meeting&&<small>Check in to complete an on-site visit using the stated locality. Complete a remote meeting without a check-in.</small>}
    <section className="nx-panel">{rows.map(r=>{
      const stats=metrics?.[m.campaigns.indexOf(r)]
      return <div key={r.id} className="nx-line op-line">
        <div className="nx-grow">{solution?<Link className="nx-link" to={m.url(type,r.id)}>{r.title}</Link>:<b>{r.name||r.title}</b>}
          {type==='products'&&<small>{r.sku} · {r.category||'Uncategorized'} · Support ends {dayLabel(r.support_end)}{m.admin&&' · '+received(r.id)+' units received'}</small>}
          {type==='vendors'&&<small>{[r.email,r.phone,r.address].filter(Boolean).join(' · ')}</small>}
          {stats&&<small>{label(r.channel)} · {dayLabel(r.start)} – {dayLabel(r.end)} · {stats.Leads} leads · Cost {price(r.cost)}</small>}
          {solution&&<small>{product(r.product_id)||'General'} · {m.crm_cases.filter(c=>c.solution_id===r.id).length} linked cases · {m.solution_comments.filter(c=>c.solution_id===r.id).length} comments</small>}
          {meeting&&<><small>{stamp(r.start)} · {m.owner(r.assigned_to)} · {m.contact(r.contact_id)} · {[r.locality,r.territory].filter(Boolean).join(' · ')}</small>
            <small>{m.leads.find(l=>l.id===r.lead_id)?.title} {r.notes}</small>{r.checked_at&&<small>Checked in {stamp(r.checked_at)}</small>}</>}
        </div>
        {type==='products'&&<><span>{price(r.price)} · {r.tax}% tax</span><span className={'nx-pill '+(r.active?'green':'amber')}>{r.active?'Active':'Inactive'}</span></>}
        {stats&&<div><b>Won {price(stats.Revenue)} · ROI {stats['ROI %']==null?'—':stats['ROI %']+'%'}</b><small>Pipeline {price(stats.Pipeline)}</small></div>}
        {meeting&&<span className="nx-pill blue">{label(r.status)}</span>}
        {meeting&&r.status==='planned'&&<div className="nx-actions">
          {r.locality&&<button className="nx-btn" disabled={m.saving} onClick={()=>m.save(type,{status:'completed',check_in:true},r.id)}>Check in</button>}
          <button className="nx-link" disabled={m.saving} onClick={()=>m.save(type,{status:'completed'},r.id)}>Complete</button>
          <button className="nx-link" disabled={m.saving} onClick={()=>m.save(type,{status:'cancelled'},r.id)}>Cancel</button></div>}
        {canCreate&&!solution&&(!meeting||r.status==='planned')&&<button className="nx-btn" onClick={()=>m.open({type,row:r})}>Edit</button>}
      </div>
    })}
    {!rows.length&&<p className="nx-empty">No matching {type}. {canCreate?'Use the New button to add one.':'Ask your administrator to add one.'}</p>}</section>
  </div>
}
export function Workqueue({m}){
  const today=nextDay(0),items=[]
  const [view,setView]=useState('mine')
  const add=(r,path,reason,date,rank)=>{if(view==='all'||r.assigned_to===m.actor)items.push({r,path,reason,date,rank})}
  for(const r of m.tasks)if(r.status!=='done'){
    const day=r.due_date?.slice(0,10)
    add(r,'tasks',day<today?'Overdue task':day===today?'Due today':'Follow-up',day,day<today?0:day===today?2:6)
  }
  for(const r of m.meetings)if(r.status==='planned')add(r,'meetings','Meeting · '+stamp(r.start),time(r.start),localDay(new Date(r.start))<=today?1:5)
  for(const r of m.leads)if((convertible(r)||r.stage==='prospect'&&(['high','critical'].includes(r.priority)||leadScore(r)>=45))&&!r.converted_at&&!m.deals.some(d=>d.lead_id===r.id))add(r,'leads','Lead · '+leadScore(r)+'/100',r.expected_close_date,3-leadScore(r)/200)
  for(const r of m.crm_cases)if(!['resolved','closed'].includes(r.status))add(r,'cases','Service · '+label(r.priority),time(r.due_at),Date.parse(r.due_at)<m.now||r.priority==='critical'?0:3)
  for(const r of m.invoices)if(r.status==='sent')add(r,'invoices',bookStatus(r)==='overdue'?'Overdue invoice':'Payment due',r.due_date,bookStatus(r)==='overdue'?0:4)
  for(const r of m.quotes)if(r.status==='sent')add(r,'quotes','Awaiting acceptance',r.created_at,4)
  items.sort((a,b)=>a.rank-b.rank||(a.date||'z').localeCompare(b.date||'z'))
  return <div className="nx-panel"><div className="nx-bar"><h2>{items.length} actions</h2>
    {m.admin&&<select value={view} className="nx-field" onChange={e=>setView(e.target.value)} aria-label="Queue owner"><option value="mine">My queue</option><option value="all">All staff</option></select>}</div>
    {items.map(({r,path,reason,date,rank})=><Link key={r.id} className="nx-line" to={m.url(path,r.id)}><div className="nx-grow"><b>{r.title}</b>
      <small>{r.party||m.contact(r.contact_id||r.linked_contact_id)} · {m.owner(r.assigned_to)}</small></div><span className={'nx-pill '+(rank===0?'red':rank<=2?'amber':'blue')}>{reason}</span>
      <small>{dayLabel(date)}</small> →</Link>)}
    {!items.length&&<p className="nx-empty">You’re caught up.</p>}</div>
}
