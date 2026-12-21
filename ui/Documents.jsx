import {useState} from 'react'
import {Link} from 'react-router-dom'
import {Download,FileText,Upload} from 'lucide-react'
import {matches} from '../lib/workspace'
import {download} from './Sync'

const kinds={contacts:'Contact',organizations:'Company',leads:'Lead',deals:'Deal',crm_cases:'Service case',products:'Product',campaigns:'Campaign',quotes:'Quote',orders:'Sales order',invoices:'Invoice'}
const page=k=>({organizations:'accounts',contacts:'accounts',crm_cases:'cases',deals:'forecast'})[k]||k
function content(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.onerror=()=>reject(Error('Cannot read this file.'))
    reader.readAsDataURL(file)
  })
}
export default function Documents({m}){
  const [query,setQuery]=useState(''),[kind,choose]=useState('contacts')
  const [error,warn]=useState(''),[busy,wait]=useState(false)
  const [all,setAll]=useState(false)
  const title=r=>r?.title||r?.name
  const seen=new Set()
  const docs=(m.docs||[]).filter(d=>{
    const key=JSON.stringify([d.kind,d.parent,d.name])
    if(!all&&!m.id&&seen.has(key))return false
    seen.add(key)
    return (!m.id||m.id===d.id)&&matches(query,d.name,kinds[d.kind],title(m[d.kind].find(r=>r.id===d.parent)))
  })
  const run=async fn=>{
    wait(true);warn('')
    try{await fn()}catch(e){warn(e.message)}finally{wait(false)}
  }
  async function upload(e){
    e.preventDefault()
    const form=e.currentTarget,fields=new FormData(form),file=fields.get('file')
    await run(async()=>{
      if(!file.size||file.size>5242880)throw Error('Choose a non-empty file up to 5 MB.')
      await m.api('upload',{name:file.name,kind,parent:fields.get('parent'),body:await content(file)})
      form.reset();choose('contacts');setQuery('');m.go('documents')
      await m.refresh();m.notify('Document uploaded')
    })
  }
  const save=d=>run(async()=>{
    const {body,name}=await m.api('download',{id:d.id})
    download(name,Uint8Array.from(atob(body),x=>x.charCodeAt(0)))
  })
  return <div className="nx-stack">
    <section className="nx-panel nx-pad nx-stack">
      <h2><Upload size={17}/>Attach a document</h2>
      <p>Anyone who can see the linked record can download its files. Upload the same file name to the same record to create a new version.</p>
      {m.demo?<small>File transfers are available on the company server.</small>:<form className="nx-stack" onSubmit={upload}>
        <div className="form-grid"><label>Module<select value={kind} className="nx-field" onChange={e=>choose(e.target.value)}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <label>Record<select required key={kind} name="parent" className="nx-field"><option value="">Choose a record</option>{m[kind].map(r=><option value={r.id} key={r.id}>{title(r)} · {r.id.slice(0,6)}</option>)}</select></label></div>
        <div className="nx-actions"><input name="file" aria-label="Upload file" type="file" accept=".txt,.pdf,.png,.jpg,.jpeg" required/>
          <button className="nx-btn primary" disabled={busy||m.sync.mode!=='Online'}>Upload</button></div>
        <small>PDF, PNG, JPG or plain text · 5 MB per version · Online only</small>
      </form>}
      {error&&<p role="alert">{error}</p>}
    </section>
    <div className="nx-actions">{m.id&&<Link to="/documents">All files</Link>}<input className="nx-field nx-grow" type="search" placeholder="Find a file or linked record" value={query} onChange={e=>setQuery(e.target.value)}/>
      <label className="rule"><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/>Show past versions</label></div>
    <section className="nx-panel">{docs.map(d=><div key={d.id} className="nx-line">
      <FileText size={18}/><div className="nx-grow"><b>{d.name} · v{d.revision}</b><small>{Math.ceil(d.size/1024)} KB · {new Date(d.created).toLocaleDateString()}</small></div>
      <Link className="nx-link" to={m.url(page(d.kind),d.parent)}>{title(m[d.kind].find(r=>r.id===d.parent))}</Link>
      <button className="nx-btn" disabled={busy||m.sync.mode!=='Online'} onClick={()=>save(d)}><Download size={15}/>Save</button>
    </div>)}
    {!docs.length&&<p className="nx-empty">No matching documents.</p>}</section>
  </div>
}
