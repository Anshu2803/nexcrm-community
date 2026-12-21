import { nextDay, caseHours, caseStates, priorities, convertible } from './workspace.js'

import {normalized,organizationSummary,sameEnquiry} from './accounts.js'
import {books,decimal,saveBook} from './commerce.js'

export const collections=['approvals','messages','organizations','products','vendors','campaigns','meetings','solutions','solution_comments',...Object.keys(books),'contacts','leads','deals','tasks','crm_touchpoints','crm_cases','crm_case_messages']
export const stages=['prospect','qualified','proposal','negotiation','closed_won','closed_lost']
export const phases=['discovery','proposal','negotiation','won','lost']
export const defaults={currency:'USD',target:100000,autoDeal:true,autoCase:true,autoLead:false,ai:true}
export const empty=()=>Object.fromEntries(collections.map(k=>[k,[]]))
export function ensure(ok,message='Invalid record',status=400){
  if(!ok)throw Object.assign(new Error(message),{status})
}
export function string(s,max=180,required=true){
  ensure(typeof s==='string'&&s.trim().length<=max&&(!required||s.trim()),'Check the length of your input.')
  return s.trim()
}
const one=(v,list)=>{ensure(list.includes(v),'Choose a valid option.');return v}
const amount=(v,max=1e12)=>{ensure(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max,'Check the amount.');return v}
const day=d=>{
  if(!d)return null
  ensure(typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d,'Choose a valid date.')
  return d
}
export function settings(input){
  const result={name:string(input.name,80),currency:one(input.currency,['INR','USD','EUR','GBP','AED','CAD','AUD','SGD']),target:amount(input.target)}
  for(const k of ['autoLead','autoDeal','autoCase','ai'])result[k]=one(input[k],[true,false])
  return result
}

// A database holds exactly one company. The directory is shared across staff.
// Apply visibility here before composing responses, prompts or linked mutations.
export function visible(data,user){
  const out={...data,messages:(data.messages||[]).filter(r=>[r.created_by,r.recipient].includes(user.id))}
  if(user.role==='admin')return out
  out.approvals=(data.approvals||[]).filter(r=>[r.created_by,r.reviewer].includes(user.id))
  const scope=new Set([user.id])
  if(user.profile==='manager')for(const p of data.profiles||[])if(p.manager===user.id)scope.add(p.id)
  out.contacts=data.contacts.map(c=>scope.has(c.assigned_to)?c:{...c,phone:''})
  out.vendors=[]
  out.purchases=[]
  for(const key of ['quotes','orders','invoices','meetings','deals','leads','tasks','crm_cases'])out[key]=data[key].filter(row=>scope.has(row.assigned_to))
  const cases=new Set(out.crm_cases.map(c=>c.id))
  out.crm_case_messages=data.crm_case_messages.filter(r=>cases.has(r.case_id))
  const contacts=new Set(data.contacts.filter(c=>scope.has(c.assigned_to)).map(c=>c.id))
  out.crm_touchpoints=data.crm_touchpoints.filter(r=>scope.has(r.created_by)||contacts.has(r.contact_id))
  return out
}
export const phase=d=>d.status!=='open'?d.status:d.phase||(d.probability>=70?'negotiation':d.probability>=40?'proposal':'discovery')
export function mutate(data,actor,org,people,change,now=new Date()){
  const {table,id,body:b,version}=change
  ensure(b&&typeof b==='object'&&!Array.isArray(b),'Missing fields.')
  const view=visible(data,actor),stamp=now.toISOString()
  const find=(name,key)=>{const row=view[name].find(r=>r.id===key);ensure(row,'Record unavailable.',404);return row}
  const link=(name,key)=>key?find(name,key).id:null
  const assignment=(key,old)=>{
    const owner=key===undefined?(old?old.assigned_to:actor.id):key
    if(old&&owner===old.assigned_to)return owner
    ensure(actor.role==='admin'||owner===actor.id,'Only admins can reassign work.',403)
    ensure(people.some(p=>p.id===owner&&p.active),'Choose an active employee.')
    return owner
  }
  const changes=[]
  const write=(name,fields,prev)=>{
    const key=prev?.id||change.keys?.[name]||crypto.randomUUID()
    if(!prev){
      ensure(typeof key==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(key),'Invalid new record ID.')
      ensure(!collections.some(k=>data[k].some(r=>r.id===key))&&!changes.some(c=>c.row.id===key),'Record already exists.',409)
    }
    const row={...(prev||{id:key,created_at:stamp,created_by:actor.id}),...fields,updated_at:stamp,version:(prev?.version||0)+1}
    changes.push({name,row})
    return row
  }
  function autoTask(item,trigger,title,days){
    const original=trigger+':'+item.id
    if(data.tasks.some(t=>t.origin===original))return
    write('tasks',{title:(title+item.title).slice(0,180),priority:item.priority||'medium',status:'todo',
      assigned_to:item.assigned_to||actor.id,linked_contact_id:item.contact_id,linked_deal_id:trigger==='deal'?item.id:null,
      origin:original,due_date:nextDay(days,now)+'T00:00:00Z'})
  }
  const text=(v,n=4000)=>string(v??'',n,false)
  const chance=v=>{ensure(Number.isInteger(v),'Use a whole percentage.');return amount(v,100)}
  const organization=(v,old)=>{
    const name=text(v.company,180)
    if(v.organization_id&&v.organization_id!=='new'){
      const org=find('organizations',v.organization_id)
      return {organization_id:org.id,company:org.name}
    }
    if(!name)return {organization_id:null,company:''}
    const matches=data.organizations.filter(o=>normalized(o.name)===normalized(name))
    ensure(matches.length<=1||v.organization_id==='new','Several organizations match. Select an account.',409)
    const org=matches.length&&v.organization_id!=='new'?matches[0]:write('organizations',{name,review:false})
    return {organization_id:org.id,company:org.name}
  }
  let saved
  if(table==='convert'){
    const lead=find('leads',b.lead_key)
    ensure(actor.role==='admin'||lead.assigned_to===actor.id,'Only the lead owner or an administrator can convert.',403)
    const hit=data.deals.find(d=>d.lead_id===lead.id)
    if(hit){find('deals',hit.id);return {data,id:hit.id,changes}}
    if(version!=null)ensure(version===lead.version,'This lead changed. Refresh before converting.',409)
    ensure(convertible(lead),'Qualify the lead before converting it.')
    let contact_id=lead.contact_id
    if(!contact_id){
      const email=string(b.email,254).toLowerCase()
      ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Enter a valid work email.')
      ensure(!data.contacts.some(c=>c.email?.toLowerCase()===email),'Email already in Contacts. Link the existing contact first.',409)
      const person=write('contacts',{name:string(b.name),...organization({...b,company:b.organization_id&&b.organization_id!=='new'?'':string(b.company)}),email,phone:'',assigned_to:lead.assigned_to,status:'active'})
      contact_id=person.id
    }
    write('leads',{contact_id,converted_at:stamp},lead)
    saved=write('deals',{title:lead.title,contact_id,deal_type:'new_business',stage_since:stamp,assigned_to:lead.assigned_to,lead_id:lead.id,campaign_id:lead.campaign_id||null,stage_history:[{stage:'discovery',at:stamp}],
      value:lead.value,close_date:lead.expected_close_date,probability:chance(b.win_probability),phase:'discovery',status:'open',notes:''})
    if(org.autoDeal)autoTask(saved,'deal','Plan next step · ',1)
  }else{
    one(table,collections)
    const old=id?find(table,id):null
    if(old){
      if(actor.role!=='admin'&&old.assigned_to)ensure(old.assigned_to===actor.id,'Only the owner or an administrator can edit this record.',403)
      ensure(!['crm_case_messages','crm_touchpoints','solution_comments'].includes(table),'History is read-only.',403)
      ensure(table!=='contacts'||actor.role==='admin'||old.assigned_to===actor.id,'Only the contact owner can edit.',403)
      ensure(version===(old.version||0),'This record changed. Refresh before editing.',409)
    }
    const v={...old,...b}
    const owner=()=>assignment(v.assigned_to,old)
    if(Object.hasOwn(books,table)){
      saved=saveBook({table,old,b,org,data,actor,write,find,ensure,string,day,amount,stamp})
    }else if(table==='messages'){
      ensure(!old,'Sent messages are read-only.',403)
      const recipient=string(b.recipient,64)
      ensure(recipient!==actor.id&&people.some(p=>p.id===recipient&&p.active&&!p.pending),'Choose an active colleague.')
      saved=write(table,{recipient,body:string(b.body,2000)})
    }else if(table==='approvals'){
      if(!old){
        const reviewer=string(b.reviewer,64)
        ensure(reviewer!==actor.id&&people.some(p=>p.id===reviewer&&p.active&&!p.pending),'Choose a different active reviewer.')
        saved=write(table,{title:string(b.title),details:text(b.details,2000),reviewer,status:'pending'})
      }else{
        ensure(old.status==='pending','This request has already been decided.',409)
        ensure(old.reviewer===actor.id,'Only the named reviewer can decide.',403)
        saved=write(table,{status:one(b.status,['approved','rejected']),decided_at:stamp,decision_by:actor.id},old)
      }
    }else if(table==='organizations'){
      ensure(!old||actor.role==='admin'||old.created_by===actor.id,'Ask the account creator or an administrator to edit this company.',403)
      const parent_id=link('organizations',v.parent_id)
      let parent=parent_id
      const seen=new Set([id])
      while(parent){
        ensure(!seen.has(parent),'An account cannot be its own ancestor.')
        seen.add(parent)
        parent=find('organizations',parent).parent_id
      }
      saved=write(table,{name:string(v.name),industry:text(v.industry,100),billing:text(v.billing,500),shipping:text(v.shipping,500),
        annual_revenue:v.annual_revenue==null||v.annual_revenue===''?null:amount(Number(v.annual_revenue)),parent_id,review:false},old)
    }else if(table==='products'){
      ensure(actor.role==='admin','Only administrators can edit products.',403)
      const sku=string(v.sku,64).toUpperCase()
      ensure(!data.products.some(p=>p.id!==id&&p.sku===sku),'SKU already exists.',409)
      ensure(decimal(v.price)&&decimal(v.tax),'Use at most two decimal places.')
      saved=write(table,{name:string(v.name),sku,category:text(v.category,80),price:amount(v.price,1e8),tax:amount(v.tax,100),
        active:one(v.active,[true,false]),support_end:day(v.support_end)},old)
    }else if(table==='vendors'){
      ensure(actor.role==='admin','Only administrators can manage vendors.',403)
      saved=write(table,{name:string(v.name),email:text(v.email,254),phone:text(v.phone,48),address:text(v.address,500)},old)
    }else if(table==='campaigns'){
      ensure(actor.role==='admin','Only administrators can manage campaigns.',403)
      const start=day(v.start),end=day(v.end)
      ensure(!start||!end||end>=start,'Check campaign dates.')
      saved=write(table,{name:string(v.name),channel:one(v.channel,['email','event','ads','social','other']),start,end,cost:amount(v.cost)},old)
    }else if(table==='meetings'){
      ensure(!old||old.status==='planned','Completed and cancelled meetings are read-only.',409)
      const start=string(v.start,32)
      ensure(Number.isFinite(Date.parse(start))&&new Date(start).toISOString()===start,'Set a meeting date and time.')
      const status=old?one(v.status,['planned','completed','cancelled']):'planned'
      const checked=status==='completed'&&b.check_in===true
      const locality=text(v.locality,100)
      ensure(!checked||locality,'Add a locality to check in.')
      const lead_id=link('leads',v.lead_id),assigned_to=owner()
      if(lead_id)ensure(find('leads',lead_id).assigned_to===assigned_to,'Use a lead assigned to this salesperson.')
      saved=write(table,{title:string(v.title),start,status,locality,territory:text(v.territory,100),assigned_to,lead_id,
        contact_id:link('contacts',v.contact_id),checked_at:checked?stamp:null,notes:text(v.notes)},old)
    }else if(table==='solutions'){
      ensure(!old||old.created_by===actor.id||actor.role==='admin','Only the author or an administrator can edit.',403)
      saved=write(table,{title:string(v.title),body:string(v.body,8000),product_id:link('products',v.product_id)},old)
    }else if(table==='solution_comments'){
      saved=write(table,{solution_id:find('solutions',v.solution_id).id,body:string(v.body,2000)})
    }else if(table==='contacts'){
      const email=text(v.email,254).toLowerCase()
      ensure(!email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Enter a valid email.')
      ensure(!email||!data.contacts.some(c=>c.id!==id&&c.email?.toLowerCase()===email),'This email is already in Contacts.',409)
      saved=write(table,{name:string(v.name),...organization(v,old),phone:text(v.phone,48),email,job_title:text(v.job_title,100),social:text(v.social,200),
        status:one(v.status||'prospect',['prospect','active','inactive']),assigned_to:owner()},old)
    }else if(table==='leads'||table==='deals'){
      const base={title:string(v.title),value:amount(v.value),contact_id:link('contacts',v.contact_id),assigned_to:owner(),notes:text(v.notes)}
      if(table==='leads'){
        if(old?.converted_at){
          ensure(old.contact_id===base.contact_id,'A converted lead must keep its contact.')
          ensure((v.campaign_id||null)===(old.campaign_id||null),'Campaign attribution is fixed after conversion.',409)
        }
        if(!old||old.contact_id!==base.contact_id||normalized(old.title)!==normalized(base.title)){
          ensure(!sameEnquiry(data.leads,base,id)||b.confirm_repeat===true,
            'Possible duplicate. Review the existing lead or confirm this is a separate enquiry.',409)
        }
        saved=write(table,{...base,industry:text(v.industry,80),campaign_id:link('campaigns',v.campaign_id),source:text(v.source,80),stage:one(v.stage,stages),
          priority:one(v.priority,priorities),expected_close_date:day(v.expected_close_date)},old)
        if(org.autoLead&&saved.stage==='qualified'&&old?.stage!=='qualified')autoTask(saved,'lead','Contact qualified lead · ',1)
      }else{
        const status=one(v.status||'open',['open','won','lost'])
        const step=status==='open'?one(v.phase||'discovery',phases.slice(0,3)):status
        const close=day(v.close_date)
        if(status!=='open')ensure(close&&close<=nextDay(0,now),'Enter a valid actual close date.')
        if(step==='negotiation')ensure(close&&base.contact_id,'Negotiation requires a contact and target close date.')
        const history=old?.stage_history|| (old?[{stage:phase(old),at:old.stage_since||old.created_at}]:[])
        const stage_history=old&&phase(old)===step?history:[...history,{stage:step,at:stamp}]
        saved=write(table,{...base,status,phase:step,stage_history,stage_since:old&&phase(old)===step?(old.stage_since||old.created_at):stamp,deal_type:one(v.deal_type||'new_business',['new_business','existing_business']),close_date:close,probability:status==='won'?100:status==='lost'?0:chance(v.probability)},old)
        if(org.autoDeal&&!old&&status==='open')autoTask(saved,'deal','Plan next step · ',1)
      }
    }else if(table==='tasks'){
      const due=day(v.due_date?.slice(0,10))
      const dealKey=old&&old.linked_deal_id===v.linked_deal_id?old.linked_deal_id:link('deals',v.linked_deal_id)
      const repeat=one(v.repeat||'none',['none','daily','weekly','monthly'])
      ensure(repeat==='none'||due,'Recurring tasks need a due date.')
      const reminder=v.reminder_at||null
      ensure(!reminder||typeof reminder==='string'&&Number.isFinite(Date.parse(reminder))&&new Date(reminder).toISOString()===reminder,'Choose a valid reminder time.')
      const dismissed=!!b.dismiss&&old?.reminder_at&&old.assigned_to===actor.id
      saved=write(table,{title:string(v.title),assigned_to:owner(),priority:one(v.priority,priorities),repeat,
        reminder_at:v.status==='done'||dismissed?null:reminder,
        acknowledged_at:dismissed?stamp:reminder!==old?.reminder_at?null:old?.acknowledged_at||null,
        due_date:due?due+'T00:00:00Z':null,status:one(v.status,['todo','in_progress','done']),
        linked_deal_id:dealKey,linked_contact_id:link('contacts',v.linked_contact_id)},old)
      if(saved.status==='done'&&old?.status!=='done'&&repeat!=='none'&&!data.tasks.some(t=>t.previous_id===saved.id)){
        const date=new Date(due),n=date.getUTCDate()
        if(repeat==='monthly'){
          date.setUTCMonth(date.getUTCMonth()+2,0)
          date.setUTCDate(Math.min(n,date.getUTCDate()))
        }else date.setUTCDate(n+(repeat==='daily'?1:7))
        write('tasks',{title:saved.title,priority:saved.priority,assigned_to:saved.assigned_to,repeat,status:'todo',
          linked_contact_id:saved.linked_contact_id,linked_deal_id:dealKey,previous_id:saved.id,due_date:date.toISOString()})
      }
    }else if(table==='crm_cases'){
      ensure(old?.status!=='closed','Closed cases are read-only.')
      const priority=one(v.priority,priorities),status=old?one(v.status,caseStates):'open'
      ensure(status!=='closed'||old.status==='resolved','Resolve the case first.')
      const start=old?Date.parse(old.created_at):+now
      saved=write(table,{title:string(v.title),description:string(v.description,4000),
        contact_id:link('contacts',v.contact_id),priority,status,origin:one(v.origin||'other',['email','phone','web','chat','other']),
        product_id:link('products',v.product_id),solution_id:link('solutions',v.solution_id),
        assigned_to:v.assigned_to===null&&actor.role==='admin'?null:owner(),
        case_no:old?.case_no??1001+data.crm_cases.length,due_at:new Date(start+caseHours[priority]*3600000).toISOString()},old)
      if(org.autoCase&&['high','critical'].includes(priority)&&!['high','critical'].includes(old?.priority))autoTask(saved,'case','Review #'+saved.case_no+' · ',0)
    }else if(table==='crm_case_messages'){
      const item=find('crm_cases',v.case_id)
      ensure(item.status!=='closed','Closed cases are read-only.')
      saved=write(table,{case_id:item.id,body:string(v.body,4000)})
    }else{
      const kind=one(v.kind,['call','email','note','meeting'])
      const details=kind==='call'?{direction:one(v.direction||'dialed',['dialed','received','missed']),
        minutes:amount(v.minutes??0,1440),outcome:text(v.outcome,120)}:kind==='email'?{
        template:text(v.template,100),result:one(v.result||'sent',['sent','delivered','opened','clicked','replied','bounced']),
        module:one(v.module||'contacts',['leads','contacts','deals','cases'])}:{}
      saved=write(table,{contact_id:find('contacts',v.contact_id).id,kind,body:string(v.body,4000),...details})
    }
  }
  const updated={...data}
  for(const {name,row} of changes)updated[name]=[row,...updated[name].filter(r=>r.id!==row.id)]
  return {id:saved.id,data:organizationSummary(updated),changes}
}
