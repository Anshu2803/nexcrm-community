// Small MIT-licensed multinomial Naive Bayes model. Training text is synthetic.
// Inference uses the employee's current view and never persists message text.
import { caseActive, dealRisk, forecast, nextDay } from './workspace.js'

const examples = {
  'Purchase interest':[
    'ready to buy sign contract purchase order approved budget ready to proceed',
    'please send a quote price proposal pricing plans request product demo',
    'agreed order confirmed subscription upgrade ready to purchase renewal',
    'schedule a demo send proposal wants to buy pricing quote contract'
  ],
  'Retention risk':[
    'unhappy cancel contract leaving disappointed switched competitor refund request',
    'frustrated no response terrible service very disappointed cancellation delayed again',
    'cancel subscription terminate agreement switching vendor stop renewal complaint',
    'unhappy refund frustrated unresolved delays still waiting no response'
  ],
  'Technical support':[
    'app error crash broken cannot login password access denied issue',
    'export failed missing column report data integration sync not working',
    'server down outage urgent bug issue cannot access system fails to load',
    'error login crashes missing file upload failed dashboard inaccessible'
  ],
  'Billing question':[
    'invoice billing contact update payment overdue receipt tax company',
    'charged twice duplicate charge billing invoice payment bank details',
    'send tax invoice receipt billing address invoice incorrect amount',
    'update billing details payment method outstanding balance refund receipt'
  ],
  'Delivery request':[
    'delivery address shipping address dispatch tracking shipment parcel',
    'order delayed shipping tracking number delivery late change address',
    'correct delivery address before dispatch shipping warehouse package',
    'please update shipping information delivery schedule tracking courier'
  ]
}
const tokenize=text=>String(text).toLowerCase().match(/[a-z]{3,}/g)||[]
function train(){
  const vocabulary=new Set()
  const classes=Object.entries(examples).map(([name,docs])=>{
    const counts=new Map(),words=tokenize(docs.join(' '))
    for(const word of words){vocabulary.add(word);counts.set(word,(counts.get(word)||0)+1)}
    return {name,counts,total:words.length}
  })
  return text=>{
    const words=tokenize(text).filter(word=>vocabulary.has(word)).slice(0,160)
    if(new Set(words).size<2)return null
    const scores=classes.map(c=>({name:c.name,score:words.reduce((s,w)=>s+Math.log(((c.counts.get(w)||0)+1)/(c.total+vocabulary.size)),0)}))
      .sort((a,b)=>b.score-a.score)
    return scores[0].score-scores[1].score>=1?scores[0].name:null
  }
}
export const classify=train()
export function leadScore(lead){
  if(lead.converted_at||lead.stage.startsWith('closed'))return 0
  const stage={prospect:5,qualified:20,proposal:30,negotiation:40}[lead.stage]||0
  const priority={low:0,medium:5,high:15,critical:20}[lead.priority]||0
  const interest=classify([lead.title,lead.notes].join(' '))==='Purchase interest'?20:0
  return stage+priority+interest+(lead.contact_id?10:0)+(lead.expected_close_date?10:0)
}
export function analyse(data,now=Date.now()){
  const today=nextDay(0,new Date(now))
  const sales=forecast(data.deals)
  const active=data.crm_cases.filter(caseActive)
  const past=active.filter(c=>Date.parse(c.due_at)<=now)
  const overdue=data.tasks.filter(t=>t.status!=='done'&&t.due_date&&t.due_date.slice(0,10)<today)
  const risks=sales.open.map(d=>({d,issue:dealRisk(d,data.tasks,today)})).filter(r=>r.issue)
  const actions=[]
  const add=(rank,kind,title,page,id,detail)=>actions.push({rank,kind,title,page,id,detail})
  for(const c of active){
    const latest=data.crm_case_messages.filter(r=>r.case_id===c.id).sort((a,b)=>b.created_at.localeCompare(a.created_at))[0]
    const topic=classify([c.title,c.description,latest?.body].join(' '))
    const late=past.includes(c)
    add(late?100:topic==='Retention risk'?95:c.priority==='critical'?90:50,topic||'Service case',c.title,'cases',c.id,
      late?'Past its resolution target. Check the last reply and respond.':topic==='Billing question'?'Confirm the billing details with the account owner.':'Review the conversation and confirm next steps.')
  }
  for(const {d,issue} of risks)add(75,issue,d.title,'forecast',d.id,
    issue.includes('close date')?'Confirm a realistic close date.':'Review the next step with the account owner.')
  for(const t of overdue)add(80,'Overdue task',t.title,'tasks',t.id,'Complete or reschedule this activity.')
  for(const t of data.crm_touchpoints){
    if(now-Date.parse(t.created_at)>14*86400000)continue
    const topic=classify(t.body)
    if(topic)add(topic==='Retention risk'?97:70,topic,data.contacts.find(c=>c.id===t.contact_id)?.name||'Contact','accounts',t.contact_id,t.body.slice(0,150))
  }
  for(const l of data.leads){
    if(l.converted_at||l.stage.startsWith('closed')||data.deals.some(d=>d.lead_id===l.id))continue
    const topic=classify(l.title+' '+(l.notes||''))
    if(topic)add(topic==='Purchase interest'?88:60,topic,l.title,'leads',l.id,'Check the lead notes before contacting the buyer.')
  }
  const lateBills=(data.invoices||[]).filter(r=>r.status==='sent'&&r.due_date<today)
  for(const invoice of lateBills)add(89,'Overdue invoice',invoice.title,'invoices',invoice.id,'Check the payment record before contacting the customer.')
  const counts={overdueInvoices:lateBills.length,openDeals:sales.open.length,atRisk:risks.length,overdueTasks:overdue.length,
    activeCases:active.length,lateCases:past.length,likelyPurchase:actions.filter(a=>a.kind==='Purchase interest').length,
    possibleChurn:actions.filter(a=>a.kind==='Retention risk').length}
  return {actions:actions.sort((a,b)=>b.rank-a.rank),counts,
    summary:counts.lateCases?'Start with overdue service cases.':counts.possibleChurn?'Review recent complaints.':counts.overdueInvoices?'Check overdue invoice payments.':counts.overdueTasks?'Clear overdue follow-ups first.':counts.atRisk?'Review deals without a clear next step.':counts.likelyPurchase?'Follow up on recent buying interest.':'Your work queue is up to date.'}
}
