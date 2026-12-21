import {bookStatus} from './commerce.js'
import {phase} from './business.js'
import {label,nextDay} from './workspace.js'
import {localDay} from './records.js'

const templates=[]
function folder(folder,definitions){
  for(const [title,source,group,measure='Count',across,options={}] of definitions){
    templates.push({folder,title,source,group,measure,across,format:across?'Matrix':group?'Summary':'Table',...options})
  }
}
folder('Email',[
  ['Top 10 templates by click rate','Email','Template','Click rate',null,{top:10}],
  ['Top 10 templates by open rate','Email','Template','Open rate',null,{top:10}],
  ['Email & activities analytics','Activities','Owner','Count','Kind'],
  ['Email & call analytics','Activities','Date','Count','Kind',{where:r=>['Email','Call'].includes(r.Kind)}],
  ['Top 10 users','Email','Owner','Count',null,{top:10}],
  ['Email analytics','Email','Module','Engagement'],
  ['Bounce report','Email',null,null,null,{where:r=>r.Result==='Bounced'}]
])
folder('Meetings',[
  ['Planned vs. realized meetings this month','Meetings','Owner','Meetings',null,{where:(r,t)=>r.Date.slice(0,7)===t.slice(0,7)}],
  ['Check-ins by salesperson','Meetings','Owner','Check-ins'],
  ['Check-ins by locality','Meetings','Locality','Check-ins'],
  ['Check-ins by locality, leads and accounts','Meetings',null,null,null,{where:r=>r['Check-ins']}]
])
folder('Sales metrics',[
  ['Overall sales duration across deal type & lead sources','Deals','Type','Average days','Source',{where:r=>r.Status==='Won'}],
  ['Sales cycle duration across deal type, lead sources & owners','Deals','Owner','Avg. deal days','Type / source',{where:r=>r.Status!=='Open'}],
  ['Lead conversion across sources, industries & owners','Leads','Owner','Conversion','Source / industry'],
  ['Lead conversion count','Leads','Owner','Converted']
])
folder('Leads',[
  ['Leads by industry','Leads','Industry'],['Converted leads','Leads',null,null,null,{where:r=>r.Converted}],
  ['Leads by ownership','Leads','Owner'],["Today's leads",'Leads',null,null,null,{where:(r,t)=>r.Date===t}],
  ['Leads by status','Leads','Status'],['Leads by source','Leads','Source']
])
folder('Deals',[['Stage vs. deal type','Deals','Stage','Count','Type']])
folder('Quotes, orders & invoices',[
  ['Quotes by stage & accounts','Quotes','Account','Amount','Status'],
  ['Sales orders by owner, status & accounts','Orders','Owner / account','Amount','Status'],
  ['Invoices by status & accounts','Invoices','Account','Amount','Status']
])
folder('Purchases',[
  ['Purchase orders by status','Purchases','Status','Amount'],['Contacts vs. purchases','Purchases','Contact','Amount']
])
folder('Vendors',[
  ['Vendors vs. purchases','Purchases','Vendor','Count','Status'],['Amount by vendors','Purchases','Vendor','Amount',null,{where:r=>['Ordered','Received'].includes(r.Status)}]
])
folder('Products',[
  ['Products by cases','Cases','Product'],['Products by support termination date','Products','Support ends'],
  ['Products by category','Products','Category']
])
folder('Cases & solutions',[
  ['Cases by comments, priority, status & origin','Cases'],['Popular solutions','Solutions','Article','Uses']
])
folder('Campaigns',[
  ['Campaign leads','Leads','Campaign','Count',null,{where:r=>!!r.Campaign}],['Campaigns revenue report','Campaigns']
])
export {templates}
export const fields={
  Leads:['Lead','Account','Owner','Status','Industry','Source','Campaign','Converted','Days to convert','Amount','Source / industry'],
  Deals:['Deal','Account','Owner','Status','Stage','Type','Amount','Source','Days','Deal days','Stage days','Type / source'],
  Activities:['Kind','Account','Owner','Direction','Outcome','Minutes'],
  Email:['Template','Owner','Account','Module','Result','Delivered','Opened','Clicked','Replied','Bounced'],
  Meetings:['Meeting','Owner','Status','Locality','Territory','Lead','Account','Check-ins'],
  Quotes:['Document','Account','Owner','Status','Amount'],Orders:['Document','Account','Owner','Status','Amount','Owner / account'],
  Invoices:['Document','Account','Owner','Status','Due','Amount'],
  Purchases:['Document','Vendor','Contact','Status','Amount'],
  Cases:['Case','Comments','Priority','Status','Origin','Product','Account','Owner'],
  Products:['Product','SKU','Category','Support ends','Status','Amount'],
  Solutions:['Article','Uses','Comments','Owner'],
  Campaigns:['Campaign','Channel','Leads','Cost','Pipeline','Revenue','ROI %']
}
export const monetary=['Amount','Cost','Pipeline','Revenue']
const numeric=[...monetary,'Converted','Check-ins','Comments','Uses','Leads','Minutes','Opened','Clicked','Delivered','Replied','Bounced']
export const measures=source=>['Count',...fields[source].filter(k=>numeric.includes(k)),...({
  Leads:['Conversion','Avg. days to convert'],Deals:['Average days','Avg. deal days'],Email:['Open rate','Click rate']
}[source]||[])]
const percent=(n,base)=>base?Math.round(n*10000/base)/100:null
const elapsed=(a,b)=>a&&b?Math.max(0,Math.round((Date.parse(b)-Date.parse(a))/86400000)):null
const index=rows=>new Map(rows.map(r=>[r.id,r]))
const count=(rows,key)=>{const result=new Map();for(const row of rows)result.set(row[key],1+(result.get(row[key])||0));return result}

export function dataset(m,source,today=nextDay(0)){
  const contacts=index(m.contacts),people=index(m.profiles),products=index(m.products)
  const leads=index(m.leads),campaigns=index(m.campaigns),vendors=index(m.vendors)
  const conversions=new Map(m.deals.filter(d=>d.lead_id).map(d=>[d.lead_id,d]))
  const person=id=>people.get(id)?.full_name||'Unassigned'
  const account=id=>contacts.get(id)?.company||contacts.get(id)?.name
  const info=r=>({Date:localDay(new Date(r.created_at)),Owner:person(r.assigned_to||r.created_by),Account:account(r.contact_id)})
  if(source==='Leads')return m.leads.map(r=>{
    const converted=r.converted_at||conversions.get(r.id)?.created_at
    return {...info(r),Lead:r.title,Industry:r.industry,Source:r.source,Status:converted?'Converted':label(r.stage),
      Campaign:campaigns.get(r.campaign_id)?.name,Converted:Number(!!converted),'Days to convert':elapsed(r.created_at,converted),
      Amount:r.value,'Source / industry':(r.source||'—')+' / '+(r.industry||'—')}
  })
  if(source==='Deals')return m.deals.map(r=>{
    const lead=leads.get(r.lead_id),Type=label(r.deal_type||'new_business'),Source=lead?.source||'Direct'
    return {...info(r),Deal:r.title,Status:label(r.status),Stage:label(phase(r)),Type,Source,Amount:r.value,
      'Deal days':elapsed(r.created_at,r.status==='open'?today:r.close_date),Days:elapsed(lead?.created_at||r.created_at,r.status==='open'?today:r.close_date),'Stage days':r.status==='open'?elapsed(r.stage_since||r.created_at,today):null,
      'Type / source':Type+' / '+Source}
  })
  if(source==='Activities')return m.crm_touchpoints.map(r=>({...info(r),Kind:label(r.kind),Direction:label(r.direction||''),Outcome:r.outcome,Minutes:r.minutes}))
  if(source==='Email')return m.crm_touchpoints.filter(r=>r.kind==='email'&&r.result).map(r=>({
    ...info(r),Template:r.template||'No template',Module:label(r.module),Result:label(r.result),Delivered:Number(!['bounced','sent'].includes(r.result)),
    Opened:Number(['opened','clicked','replied'].includes(r.result)),Clicked:Number(r.result==='clicked'),Replied:Number(r.result==='replied'),Bounced:Number(r.result==='bounced')
  }))
  if(source==='Meetings')return m.meetings.map(r=>({...info(r),Date:localDay(new Date(r.start)),Meeting:r.title,Locality:r.locality,
    Territory:r.territory,Lead:leads.get(r.lead_id)?.title,Status:label(r.status),'Check-ins':Number(!!r.checked_at)}))
  if(source==='Cases'){
    const counts=count(m.crm_case_messages,'case_id')
    return m.crm_cases.map(r=>({...info(r),Case:r.title,Product:products.get(r.product_id)?.name,Origin:label(r.origin||'other'),
      Priority:label(r.priority),Status:label(r.status),Comments:counts.get(r.id)||0}))
  }
  if(source==='Solutions'){
    const comments=count(m.solution_comments,'solution_id'),uses=count(m.crm_cases,'solution_id')
    return m.solutions.map(r=>({...info(r),Article:r.title,Comments:comments.get(r.id)||0,Uses:uses.get(r.id)||0}))
  }
  if(source==='Products')return m.products.map(r=>({...info(r),Product:r.name,SKU:r.sku,Amount:r.price,Category:r.category,
    'Support ends':r.support_end,Status:r.active?'Active':'Inactive'}))
  if(source==='Campaigns'){
    const counts=count(m.leads,'campaign_id'),totals=new Map()
    for(const d of m.deals){
      const id=Object.hasOwn(d,'campaign_id')?d.campaign_id:leads.get(d.lead_id)?.campaign_id
      if(!id)continue
      const sum=totals.get(id)||{open:0,won:0,lost:0}
      sum[d.status]+=d.value
      totals.set(id,sum)
    }
    return m.campaigns.map(r=>{
      const Revenue=totals.get(r.id)?.won||0
      return {...info(r),Campaign:r.name,Channel:label(r.channel),Cost:r.cost,Leads:counts.get(r.id)||0,
        Pipeline:totals.get(r.id)?.open||0,Revenue,'ROI %':percent(Revenue-r.cost,r.cost)}
    })
  }
  return m[source.toLowerCase()].map(r=>{
    const base=info(r)
    if(source!=='Purchases'&&r.bill_to)base.Account=r.bill_to
    return {...base,Document:r.title,Vendor:vendors.get(r.vendor_id)?.name,Contact:contacts.get(r.contact_id)?.name,Status:label(bookStatus(r,today)),
      'Owner / account':base.Owner+' / '+base.Account,Amount:r.total/100,Due:r.due_date}
  })
}

function aggregate(rows,key){
  const sum=k=>rows.reduce((s,r)=>s+(r[k]||0),0)
  if(key==='Count')return rows.length
  if(!rows.length)return null
  if(key==='Conversion')return percent(sum('Converted'),rows.length)
  if(key==='Click rate'||key==='Open rate')return percent(sum(key==='Click rate'?'Clicked':'Opened'),sum('Delivered'))
  if(key==='Average days'||key==='Avg. deal days'||key==='Avg. days to convert'){
    const field=key==='Avg. deal days'?'Deal days':key==='Average days'?'Days':'Days to convert'
    const n=rows.filter(r=>r[field]!=null).length
    return n?Math.round(sum(field)*10/n)/10:null
  }
  if(key==='Realized')return rows.filter(r=>r.Status==='Completed').length
  if(key==='Planned')return rows.filter(r=>r.Status!=='Cancelled').length
  return Math.round(sum(key)*100)/100
}
const name=v=>v==null||v===''?'Unspecified':String(v)
const columnName=k=>['Conversion','Open rate','Click rate'].includes(k)?k+' %':k
export function report(m,def,{from,to,search='',today=nextDay(0)}={}){
  const {source,group,measure,format,across,where,top}=def
  const headings=['Date',...fields[source]]
  const sourceRows=dataset(m,source,today).filter(r=>(!where||where(r,today))&&(!from||r.Date>=from)&&(!to||r.Date<=to)&&
    (!search||headings.some(k=>String(r[k]??'').toLowerCase().includes(search.toLowerCase()))))
  const size=sourceRows.length
  if(format==='Table')return {headings,rows:sourceRows.map(r=>headings.map(k=>r[k])),size}
  const matrix=format==='Matrix'
  const groups=Map.groupBy(sourceRows,r=>name(r[group]))
  const keys=matrix?[...new Set(sourceRows.map(r=>name(r[across])))].sort():
    measure==='Engagement'?['Count','Delivered','Opened','Clicked','Replied','Bounced','Open rate','Click rate']:
    measure==='Meetings'?['Planned','Realized']:[measure]
  if(matrix&&keys.length>100)return {error:'More than 100 columns. Narrow your filters or choose a different column.'}
  const rows=[...groups].map(([title,items])=>{
    const columns=matrix?Map.groupBy(items,r=>name(r[across])):null
    return [title,...keys.map(k=>matrix?aggregate(columns.get(k)||[],measure):aggregate(items,k))]
  }).sort((a,b)=>(b[1]??-1)-(a[1]??-1)||a[0].localeCompare(b[0]))
  return {headings:[group,...(matrix?keys:keys.map(columnName))],rows:top?rows.filter(r=>r[1]!=null).slice(0,top):rows,size}
}
