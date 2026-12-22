import {analyse} from './intelligence.js'
import {forecast,dealRisk,label,nextDay} from './workspace.js'

// These projections are shared with the offline demo. Never pass a workspace to a model.
const sections={
  leads:['leads','Lead'],deals:['forecast','Deal'],organizations:['accounts','Account'],
  contacts:['accounts','Contact'],tasks:['tasks','Activity'],meetings:['meetings','Meeting'],
  crm_cases:['cases','Case'],invoices:['invoices','Invoice'],quotes:['quotes','Quote'],
  orders:['orders','Order'],products:['products','Product'],campaigns:['campaigns','Campaign'],
  solutions:['solutions','Solution'],docs:['documents','Document']
}
const cash=(d,value)=>new Intl.NumberFormat('en',{style:'currency',currency:d.company.currency}).format(value)
const source=(page,id,title,detail)=>({page,id,title:String(title).slice(0,180),detail})
const join=values=>values.filter(Boolean).join(' · ')
const title=r=>r.title||r.name||r.case_no
export function overview(d){
  const {counts:c,summary}=analyse(d)
  const open=d.leads.filter(l=>!l.converted_at&&!l.stage.startsWith('closed')).length
  return {text:summary+' '+open+' open leads, '+c.openDeals+' open deals and '+c.activeCases+' active cases.\n'+
    c.atRisk+' deals need attention. '+c.overdueTasks+' overdue activities, '+c.overdueInvoices+' overdue invoices and '+c.lateCases+' late cases.',
    records:[]}
}
export function pipeline(d){
  const f=forecast(d.deals),today=nextDay(0)
  const open=f.open.map(row=>({row,risk:dealRisk(row,d.tasks,today)})).sort((a,b)=>Number(!!b.risk)-Number(!!a.risk)||b.row.value-a.row.value)
  const count=open.filter(x=>x.risk).length
  return {text:f.open.length+' open deals worth '+cash(d,f.pipeline)+'. Weighted forecast '+cash(d,f.weighted)+
    '. '+count+' need attention. '+cash(d,f.booked)+' won across all dates.',
    records:open.slice(0,8).map(({row:r,risk})=>source('forecast',r.id,r.title,join([cash(d,r.value),r.probability+'% probability',r.close_date,risk])))}
}
export function priorities(d,area='all'){
  const items=analyse(d).actions.filter(a=>area==='all'||area===a.page)
  return {text:items.length?'Review '+items.length+' flagged items, starting with '+items[0].title+'.':'No matching items were flagged.',
    records:items.slice(0,8).map(a=>source(a.page,a.id,a.title,join([a.kind,a.page==='accounts'?'Review recent contact history.':a.detail])))}
}
export function searchRecords(d,query){
  const hits=[],needle=query.trim().toLowerCase()
  const people=new Map(d.contacts.map(c=>[c.id,c]))
  for(const [table,[page,kind]] of Object.entries(sections)){
    for(const r of d[table]||[]){
      const contact=people.get(r.contact_id||r.linked_contact_id)
      const name=title(r)
      if(!name)continue
      const detail=join([kind,r.company||contact?.company,contact?.name,r.stage||r.phase||r.status?label(r.stage||r.phase||r.status):'',
        r.due_date?.slice(0,10)||r.close_date||r.start?.slice(0,10),r.value!=null?cash(d,r.value):r.total!=null?cash(d,r.total/100):''])
      if(!join([name,detail]).toLowerCase().includes(needle))continue
      hits.push(source(page,r.id,name,detail))
    }
  }
  return {text:hits.length?hits.length+' matching records for “'+query+'”.':'No accessible records match “'+query+'”.',records:hits.slice(0,8)}
}
export function plan(question,scope,query){
  const q=question.toLowerCase()
  if(scope==='auto'){
    const name=question.match(/["“]([^"”]{1,120})["”]/)?.[1]||
      question.match(/^(?:find|look up|search(?: for)?|tell me about)\s+(.{1,120}?)\??$/i)?.[1]
    if(!query&&name?.trim())query=name.trim()
    if(query)scope='search'
    else if(/pipeline|forecast|revenue|deals?/.test(q))scope='pipeline'
    else if(/priorit|follow.?up|overdue|urgent|attention|next|today|risk|late/.test(q))scope='priorities'
    else scope='overview'
  }
  if(scope==='search')return {name:'crm_search',args:{query:query||question.slice(0,120)}}
  if(scope==='pipeline')return {name:'crm_pipeline',args:{}}
  if(scope==='priorities'){
    const area=/invoice/.test(q)?'invoices':/case|support/.test(q)?'cases':/task|activit/.test(q)?'tasks':/lead/.test(q)?'leads':'all'
    return {name:'crm_priorities',args:{area}}
  }
  return {name:'crm_overview',args:{}}
}
export function localReport(data,question,scope,query){
  const {name,args}=plan(question,scope,query)
  const report=({crm_overview:overview,crm_pipeline:pipeline,crm_search:searchRecords,crm_priorities:priorities})[name]
  return {...report(data,args.query||args.area),tools:[name]}
}
