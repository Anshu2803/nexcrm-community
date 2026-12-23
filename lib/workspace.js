// Task dates refer to a whole local calendar day, even when stored as UTC midnight.
export function localDay(date=new Date()){
  return [date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
}

let currency='USD'
export const configureCurrency=code=>{currency=code}
export const money = amount => new Intl.NumberFormat('en-US', {
  style:'currency', currency, maximumFractionDigits:0,
}).format(Number(amount || 0))
export const dayLabel = value => value ? new Date(value.slice(0,10)+'T12:00:00')
  .toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}) : 'No date'
export const label = value => value.replaceAll('_',' ').replace(/^./,s=>s.toUpperCase())
export const priorities = ['low','medium','high','critical']
export const caseHours = { low:48, medium:24, high:12, critical:4 }
export const caseStates = ['open','in_progress','waiting','resolved','closed']
export const caseActive = item => !['resolved','closed'].includes(item.status)
export const convertible = lead => !lead.is_sample && !lead.converted_at && ['qualified','proposal','negotiation'].includes(lead.stage)
export const matches = (q,...values) => values.join(' ').toLowerCase().includes(q.trim().toLowerCase())
export const weighted = d => Number(d.value || 0)*Math.min(100,Math.max(0,Number(d.probability ?? 50)))/100
const total = (rows,fn = d => Number(d.value || 0)) => rows.reduce((sum,item)=>sum+fn(item),0)
export const nextDay = (days, start=new Date()) => {
  const date=new Date(start)
  date.setDate(date.getDate()+days)
  return localDay(date)
}

function inPeriod(date,period,today){
  if(period==='all') return true
  if(!date) return false
  const [year,month]=today.split('-').map(Number)
  const end=period==='month'?month:Math.ceil(month/3)*3
  const start=end-(period==='month'?0:2)
  const calendarMonth=Number(date.slice(5,7))
  return Number(date.slice(0,4))===year && calendarMonth>=start && calendarMonth<=end
}

export function forecast(deals,period='all',today=localDay()){
  const rows=deals.filter(d=>!d.is_sample && inPeriod(d.close_date || (d.status==='open'?null:d.created_at),period,today))
  const open=rows.filter(d=>d.status==='open')
  const won=rows.filter(d=>d.status==='won')
  const closed=rows.filter(d=>['won','lost'].includes(d.status))
  return {rows,open,won,booked:total(won),pipeline:total(open),weighted:total(open,weighted),
    winRate:closed.length? Math.round(won.length*100/closed.length):null}
}

export function dealRisk(deal,tasks,today=localDay()){
  if(deal.status!=='open')return null
  if(deal.close_date && deal.close_date<today)return 'Past close date'
  if(!deal.close_date)return 'Set close date'
  const followups=tasks.filter(t=>t.linked_deal_id===deal.id && t.status!=='done')
  if(followups.some(t=>t.due_date&&t.due_date.slice(0,10)<today))return 'Overdue follow-up'
  return followups.some(t=>t.due_date)?null:'Plan follow-up'
}

export function caseClock(item,now=Date.now()){
  if(!caseActive(item))return {text:label(item.status),tone:'green'}
  const remaining=Date.parse(item.due_at)-now
  if(remaining===0)return {text:'Due now',tone:'red'}
  if(remaining<0 && remaining>-60000)return {text:'Just overdue',tone:'red'}
  const amount=Math.abs(Math.ceil(remaining/60000))
  const duration=amount<60?amount+'m':Math.floor(amount/60)+'h'+(amount%60?' '+amount%60+'m':'')
  if(remaining<0)return {text:duration+' late',tone:'red'}
  return {text:'Due in '+duration,tone:amount<=120?'amber':'blue'}
}

export function customerAccounts(contacts,leads,deals,tasks,cases,organizations=[]){
  const groups=new Map()
  for(const org of organizations)groups.set(org.id,{...org,contacts:[]})
  for(const contact of contacts){
    if(contact.is_sample)continue
    const company=contact.company?.trim()
    const id=contact.organization_id|| (company?'company:'+company.toLowerCase():'person:'+contact.id)
    if(!groups.has(id))groups.set(id,{id,name:company||contact.name,contacts:[]})
    groups.get(id).contacts.push(contact)
  }
  return [...groups.values()].map(group=>{
    const ids=new Set(group.contacts.map(c=>c.id))
    const sales=deals.filter(d=>!d.is_sample && ids.has(d.contact_id))
    const dealIds=new Set(sales.map(d=>d.id))
    return {...group,deals:sales,leads:leads.filter(l=>!l.is_sample&&ids.has(l.contact_id)),
      cases:cases.filter(c=>ids.has(c.contact_id)),
      tasks:tasks.filter(t=>ids.has(t.linked_contact_id)||dealIds.has(t.linked_deal_id))}
  }).sort((a,b)=>a.name.localeCompare(b.name))
}

export function csv(rows){
  return rows.map(row=>row.map(cell=>{
    let text=String(cell??'')
    if(typeof cell==='string' && /^[\s]*[=+@-]/.test(text)) text="'"+text
    return '"'+text.replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')
}
