import {useState} from 'react'
import {Link} from 'react-router-dom'
import {Download,ChartColumn,SlidersHorizontal,ChevronRight} from 'lucide-react'
import {fields,measures,monetary,report,templates} from '../lib/reports'
import {csv,matches,nextDay} from '../lib/workspace'

const custom='custom'
function Select({title,values,value,change}){
  return <label>{title}<select className="nx-field" value={value} onChange={e=>change(e.target.value)}>
    {values.map(k=><option key={k}>{k}</option>)}</select></label>
}
function Viewer({m,template,sources}){
  const [def,set]=useState(template||{title:'Custom report',source:'Leads',format:'Summary',group:'Status',measure:'Count',across:'Owner'})
  const [filters,filter]=useState({search:'',from:'',to:''})
  const {format,source,group,across,measure}=def
  const {headings,rows,size,error}=report(m,def,filters)
  const columns=['Date',...fields[source]]
  const update=patch=>set({...def,...patch})
  const isMoney=(k,i)=>format==='Table'?monetary.includes(k):i>0&&monetary.includes(measure)
  const fmt=new Intl.NumberFormat('en-IN',{style:'currency',currency:m.company.currency})
  const show=(v,i)=>v==null||v===''?'—':isMoney(headings[i],i)?fmt.format(v):v
  const values=rows?.map(r=>r[1]).filter(v=>typeof v==='number'&&v>=0)||[]
  const max=values.reduce((a,b)=>Math.max(a,b),0)
  async function download(){
    if(!(await m.exportLog('csv',template?.title||'Custom '+source+' '+format)))return
    const header=headings.map((k,i)=>isMoney(k,i)?k+' ('+m.company.currency+')':k)
    const url=URL.createObjectURL(new Blob(['\ufeff'+csv([header,...rows])],{type:'text/csv;charset=utf-8;'}))
    const a=document.createElement('a')
    a.href=url;a.download='nex-'+source.toLowerCase()+'-'+nextDay(0)+'.csv'
    a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  return <div className="nx-stack">
    <div className="nx-between"><Link to="/reports" className="nx-link">← Report library</Link>
      {m.admin&&<button className="nx-btn" disabled={!rows?.length} onClick={download}><Download size={15}/>Export CSV</button>}</div>
    <section className="nx-panel nx-pad nx-stack">
      <div className="nx-between"><h2>{def.title}</h2><span className="nx-pill blue">{format} · {source}</span></div>
      {!template&&<div className="form-grid">
        <Select title="Module" values={sources} value={source} change={v=>update({source:v,group:fields[v][0],across:fields[v][1],measure:'Count'})}/>
        <Select title="Layout" values={['Table','Summary','Matrix']} value={format} change={v=>update({format:v})}/>
        {format!=='Table'&&<><Select title="Group rows by" values={columns} value={group} change={v=>update({group:v,across:v===across?group:across})}/>
          {format==='Matrix'&&<Select title="Columns" values={columns.filter(k=>k!==group)} value={across} change={v=>update({across:v})}/>}
          <Select title="Measure" values={measures(source)} value={measure} change={v=>update({measure:v})}/></>}
      </div>}
      <div className="nx-actions"><label className="nx-grow">Filter records<input type="search" value={filters.search} onChange={e=>filter({...filters,search:e.target.value})} className="nx-field" placeholder="Search source fields"/></label>
        {['from','to'].map(k=><label key={k}>{k==='from'?'From':'Through'}<input type="date" className="nx-field" value={filters[k]} onChange={e=>filter({...filters,[k]:e.target.value})}/></label>)}</div>
      <small>{source==='Meetings'?'Dates follow scheduled starts.':'Dates follow record creation.'} {format==='Matrix'&&('Rows by '+group+', columns by '+across+' · '+measure+'. ')}
        {source==='Email'&&'Manual email outcomes only. Opens include clicks and replies. Rates use delivered mail as the denominator.'}
        {source==='Activities'&&'Includes logged interactions.'}
        {def.title==='Amount by vendors'&&'Includes ordered and received purchases only.'}
        {source==='Campaigns'&&'ROI uses won revenue less cost, divided by cost. Zero cost has no ROI.'}
        {source==='Deals'&&'Overall days start at lead capture when linked. Deal days start when the opportunity opens.'}
        {['Purchases','Quotes','Orders','Invoices'].includes(source)&&'Amounts include tax after discounts.'}</small>
    </section>
    {filters.from&&filters.to&&filters.from>filters.to?<div role="alert">The end date must follow the start date.</div>:error?<div role="alert">{error}</div>:
      <section className="nx-panel">
        <div className="nx-bar"><h2>Results <small>{size} source records</small></h2><small>{m.admin?'Company view':'Your accessible records'} · {m.company.currency}</small></div>
        <div className="nx-scroll"><table><thead><tr>{headings.map((h,i)=><th key={i}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{show(v,j)}
            {j===1&&format==='Summary'&&max>0&&v>=0&&v!=null&&<div className="nx-track"><div style={{width:(v*100/max)+'%'}}/></div>}</td>)}</tr>)}</tbody></table></div>
        {!rows.length&&<p className="nx-empty">No records match this report and date range.</p>}</section>}
  </div>
}
export default function Reports({m}){
  const [query,filter]=useState(''),[folder,choose]=useState('')
  const sources=Object.keys(fields).filter(k=>m.admin||k!=='Purchases')
  const library=templates.filter(t=>sources.includes(t.source))
  const template=library.find(t=>t.title===m.id)
  if(template||m.id===custom)return <Viewer {...{m,template,sources}}/>
  const folders=[...new Set(library.map(t=>t.folder))]
  const entries=library.filter(t=>(!folder||t.folder===folder)&&matches(query,t.title,t.folder))
  return <div className="nx-stack">
    <div className="nx-actions"><input type="search" aria-label="Search reports" className="nx-field nx-grow" placeholder="Search reports" value={query} onChange={e=>filter(e.target.value)}/>
      <select aria-label="Report folder" className="nx-field" value={folder} onChange={e=>choose(e.target.value)}><option value="">All {folders.length} folders</option>
        {folders.map(k=><option key={k}>{k}</option>)}</select>
      <Link className="nx-btn primary" to={m.url('reports',custom)}><SlidersHorizontal size={16}/>Build report</Link></div>
    <small>{entries.length} of {library.length} reports · Calculated from your current workspace</small>
    <div className="report-grid">
      {folders.map(k=>{const items=entries.filter(t=>t.folder===k)
        return items.length?<section className="nx-panel" key={k}>
          <div className="nx-bar"><h2><ChartColumn size={17}/>{k}</h2><span className="nx-pill blue">{items.length}</span></div>
          {items.map(t=><Link className="nx-line" key={t.title} to={m.url('reports',t.title)}><span className="nx-grow">{t.title}</span><ChevronRight size={15}/></Link>)}
        </section>:null})}
    </div>{!entries.length&&<p className="nx-empty">No matching reports.</p>}
  </div>
}
