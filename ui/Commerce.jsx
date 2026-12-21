import {useState} from 'react'
import {Link} from 'react-router-dom'
import {Plus,Printer,Trash2} from 'lucide-react'
import {books,formatPrice,bookStatus,priceLine,totals} from '../lib/commerce'
import {dayLabel,label,matches,nextDay} from '../lib/workspace'


function Totals({value,currency}){
  return <div className="doc-totals">
    {Object.entries({subtotal:'Subtotal',saving:'Discount',vat:'Tax',total:'Total'}).map(([k,title])=>
      <div key={k}><span>{title}</span><b>{formatPrice(currency,value[k]*(k==='saving'?-1:1))}</b></div>)}
  </div>
}
function Lines({lines,currency}){
  return <><div className="nx-scroll"><table><thead><tr>{['Product','Qty','Unit price','Discount','Tax','Total'].map(k=><th key={k}>{k}</th>)}</tr></thead>
    <tbody>{lines.map((p,i)=><tr key={i}><td><b>{p.name}</b><small>{p.sku}</small></td><td>{p.quantity}</td>
      <td>{formatPrice(currency,Math.round(p.price*100))}</td><td>{p.discount}%</td><td>{p.tax}%</td><td>{formatPrice(currency,p.total)}</td></tr>)}</tbody></table></div>
    <Totals currency={currency} value={totals(lines)}/></>
}
const blank=()=>({key:crypto.randomUUID(),product_id:'',quantity:1,discount:0,price:0})
export function BookForm({m,dialog,close}){
  const {type,row,source}=dialog,book=books[type]
  const purchase=type==='purchases',base=source||row
  const [contact,choose]=useState(base?.contact_id||dialog.contact||dialog.deal?.contact_id||'')
  const [lines,edit]=useState(()=>base?.lines.map(l=>({...l,key:crypto.randomUUID()}))||[blank()])
  const products=m.products.filter(p=>p.active)
  const product=id=>products.find(r=>r.id===id)
  const update=(line,patch)=>edit(lines.map(r=>r===line?{...line,...patch}:r))
  const items=lines.map(r=>({product_id:r.product_id,product_version:product(r.product_id)?.version,quantity:Number(r.quantity),
    price:purchase?Number(r.price):product(r.product_id)?.price||0,discount:Number(r.discount)}))
  const preview=items.map(i=>priceLine(i.price,i.quantity,i.discount,product(i.product_id)?.tax||0))
  const submit=async e=>{
    e.preventDefault()
    const body=Object.fromEntries(new FormData(e.currentTarget))
    if(book.source)body.source_id=row?.source_id||source.id
    else body.lines=items
    const id=await m.save(type,body,row?.id)
    if(id)m.go(type,id)
  }
  return <form onSubmit={submit} className="nx-stack nx-pad">
    {book.source?<><b>{base.party} · {base.title}</b><Lines lines={base.lines} currency={base.currency}/></>:<>
      {purchase&&<label>Vendor<select name="vendor_id" required className="nx-field" defaultValue={row?.vendor_id||''}><option value="">Choose supplier</option>
        {m.vendors.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
      <div className="form-grid">
        <label>{purchase?'Related contact (optional)':'Bill to'}<select name="contact_id" required={!purchase} className="nx-field" value={contact} onChange={e=>choose(e.target.value)}>
          <option value="">Select contact</option>{m.contacts.map(c=><option key={c.id} value={c.id}>{c.name} · {c.company}</option>)}</select></label>
        {!purchase&&<label>Deal<select key={contact} className="nx-field" name="deal_id" defaultValue={row?.deal_id||dialog.deal?.id||''}><option value="">No deal</option>
          {m.deals.filter(r=>r.contact_id===contact).map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label>}
      </div>
      <div className="nx-between"><b>Line items · {m.company.currency}</b><button type="button" className="nx-link" disabled={lines.length>=50} onClick={()=>edit([...lines,blank()])}><Plus size={15}/>Add line</button></div>
      {!products.length&&<p className="nx-notice">Add an active product to the catalog before creating a document.</p>}
      {lines.map((r,i)=>{
        const p=product(r.product_id)
        return <div className="line-edit" key={r.key}>
          <label>Product<select className="nx-field" value={p?.id||''} required onChange={e=>update(r,{product_id:e.target.value,price:product(e.target.value)?.price||0})}>
            <option value="">Select SKU</option>{products.map(s=><option key={s.id} value={s.id}>{s.sku} · {s.name}</option>)}</select></label>
          <label>Qty<input className="nx-field" required type="number" min="1" max="10000" value={r.quantity} onChange={e=>update(r,{quantity:e.target.value})}/></label>
          <label>Unit price<input className="nx-field" type="number" min="0" step=".01" required readOnly={!purchase} value={purchase?r.price:p?.price??0} onChange={e=>update(r,{price:e.target.value})}/></label>
          <label>Off %<input className="nx-field" type="number" min="0" max="100" step=".01" required value={r.discount} onChange={e=>update(r,{discount:e.target.value})}/></label>
          <button type="button" disabled={lines.length===1} aria-label={'Remove line '+(i+1)} onClick={()=>edit(lines.filter(l=>l!==r))}><Trash2 size={17}/></button>
          <small>Tax {p?.tax||0}% · {formatPrice(m.company.currency,preview[i].total)}</small>
        </div>
      })}
      <small>Saving a draft recalculates prices and tax from the current catalog. Sending locks the document.</small>
      <Totals currency={m.company.currency} value={totals(preview)}/>
    </>}
    {type==='invoices'&&<label>Due date<input type="date" name="due_date" required className="nx-field" defaultValue={row?.due_date||nextDay(30)}/></label>}
    <label>Notes and terms<textarea name="notes" className="nx-field" maxLength={2000} defaultValue={row?.notes}/></label>
    {m.error&&<div role="alert">{m.error}</div>}
    <div className="nx-actions"><button type="button" className="nx-btn" onClick={close}>Cancel</button><button disabled={m.saving} className="nx-btn primary">Save draft</button></div>
  </form>
}
const action={sent:'Mark sent',accepted:'Accept quote',rejected:'Reject quote',confirmed:'Confirm order',cancelled:'Cancel order',ordered:'Place on order',received:'Mark received',paid:'Mark paid'}
function Document({m,row:r,type}){
  const book=books[type],next=Object.keys(books).find(k=>books[k].source===type)
  const parent=book.source&&m[book.source].find(x=>x.id===r.source_id)
  const child=next&&m[next].find(x=>x.source_id===r.id&&x.status!=='cancelled')
  async function print(){
    if(await m.exportLog('print',r.id))window.print()
  }
  return <div className="nx-stack document">
    <div className="nx-between"><Link className="nx-link" to={m.url(type)}>← Back to list</Link>
      <div className="nx-actions">{parent&&<Link className="nx-link" to={m.url(book.source,parent.id)}>From {parent.title}</Link>}
        {m.deals.some(d=>d.id===r.deal_id)&&<Link className="nx-link" to={m.url('forecast',r.deal_id)}>View deal</Link>}
        <button className="nx-btn" onClick={print}><Printer size={16}/>Print / Save PDF</button></div></div>
    <section className="nx-panel doc-paper">
      <div className="nx-between"><div><p className="nx-eyebrow">{r.issuer}</p><h2>{book.title} · {r.title}</h2></div>
        <span className={'nx-pill '+tone(bookStatus(r))}>{label(bookStatus(r))}</span></div>
      <div className="nx-between"><div><small>{type==='purchases'?'Supplier':'Customer'}</small><b>{r.party}</b></div><div><small>Issued {dayLabel(r.created_at)}</small>{r.due_date&&<b>Due {dayLabel(r.due_date)}</b>}</div></div>
      <Lines lines={r.lines} currency={r.currency}/>
      {r.notes&&<p className="nx-pre">{r.notes}</p>}
      <small className="watermark">Prepared by {m.self.email} · {new Date(m.now).toLocaleString()}</small>
    </section>
    <div className="nx-actions">
      {r.status==='draft'&&<button className="nx-btn" onClick={()=>m.open({type,row:r})}>Edit draft</button>}
      {(book.steps[r.status]||[]).map((s,i)=><button key={s} className={'nx-btn '+(i?'':'primary')} disabled={m.saving} onClick={()=>m.open({type:'transition',table:type,row:r,status:s,title:action[s]})}>{action[s]}</button>)}
      {child?<Link className="nx-btn" to={m.url(next,child.id)}>Open {child.title} →</Link>:next&&r.status===books[next].required&&<button className="nx-btn primary" onClick={()=>m.open({type:next,source:r})}>Create {books[next].title.toLowerCase()}</button>}
      <small>Status changes are recorded here. No email, order or payment is sent.</small>
    </div>
  </div>
}
const tone=s=>['rejected','cancelled','overdue'].includes(s)?'red':['paid','received','confirmed','accepted'].includes(s)?'green':s==='draft'?'amber':'blue'
export default function Commerce({m}){
  const [q,search]=useState(''),[filter,choose]=useState('')
  const type=m.section,book=books[type],active=m[type].find(r=>r.id===m.id)
  if(active)return <Document m={m} row={active} type={type}/>
  const sources=book.source?m[book.source].filter(r=>r.status===book.required&&!m[type].some(x=>x.source_id===r.id&&x.status!=='cancelled')):[]
  const rows=m[type].filter(r=>(!filter||bookStatus(r)===filter)&&matches(q,r.title,r.party,m.owner(r.assigned_to),...r.lines.map(l=>l.sku)))
  return <div className="nx-stack">
    <div className="nx-actions">
      <input className="nx-field nx-grow" type="search" aria-label="Search documents" placeholder="Number, account, owner or SKU" value={q} onChange={e=>search(e.target.value)}/>
      <select className="nx-field" value={filter} onChange={e=>choose(e.target.value)} aria-label="Document status"><option value="">All statuses</option>
        {[...new Set(m[type].map(r=>bookStatus(r)))].map(k=><option value={k} key={k}>{label(k)}</option>)}</select>
      {!book.source&&<button className="nx-btn primary" onClick={()=>m.open({type})}>+ New {book.title.toLowerCase()}</button>}
    </div>
    {book.source&&<div className="nx-panel"><div className="nx-bar"><h2>Ready for {book.title.toLowerCase()} · {sources.length}</h2><Link to={m.url(book.source)} className="nx-link">View {book.source} →</Link></div>
      {sources.map(r=><div className="nx-line" key={r.id}><b className="nx-grow">{r.title} · {r.party}</b><span>{formatPrice(r.currency,r.total)}</span>
        <button className="nx-btn primary" onClick={()=>m.open({type,source:r})}>Create {book.title.toLowerCase()}</button></div>)}
      {!sources.length&&<p className="nx-empty">Start from {book.required} {book.source}.</p>}</div>}
    <section className="nx-panel nx-scroll"><table><thead><tr>{['Document','Status','Total','Owner','Created',type==='invoices'?'Due date':'Items'].map(k=><th key={k}>{k}</th>)}</tr></thead>
      <tbody>{rows.map(r=><tr key={r.id}><td><Link to={m.url(type,r.id)} className="nx-link">{r.title}</Link><small>{r.party}</small></td>
        <td><span className={'nx-pill '+tone(bookStatus(r))}>{label(bookStatus(r))}</span></td><td>{formatPrice(r.currency,r.total)}</td><td>{m.owner(r.assigned_to)}</td>
        <td>{dayLabel(r.created_at)}</td><td>{type==='invoices'?dayLabel(r.due_date):r.lines.length}</td></tr>)}</tbody></table>
      {!rows.length&&<p className="nx-empty">No matching documents.</p>}</section>
  </div>
}
