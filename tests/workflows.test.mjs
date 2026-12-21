import {test} from 'node:test'
import assert from 'node:assert/strict'
import {empty,defaults,mutate,visible} from '../lib/business.js'
import {dataset,templates,report,fields,measures} from '../lib/reports.js'
import {exampleWorkspace} from '../lib/workspaceDemo.js'
import {analyse,leadScore} from '../lib/intelligence.js'
import {bookStatus} from '../lib/commerce.js'
import {csv} from '../lib/workspace.js'

function workspace(){
  const admin={role:'admin',id:'a',active:true,full_name:'Owner'}
  const rep={role:'employee',id:'e',active:true,full_name:'Sales'}
  const people=[admin,rep]
  let records={...empty(),profiles:people}
  function save(table,body,old,actor=admin){
    const result=mutate(records,actor,defaults,people,{table,body,id:old?.id,version:old?.version})
    records=result.data
    return result.id
  }
  return {state:()=>records,save,rep}
}
test('conversion creates an account contact once and carries campaign attribution into revenue',()=>{
  const {save,state}=workspace()
  const campaign_id=save('campaigns',{name:'Workshop',channel:'event',cost:100})
  const lead_key=save('leads',{title:'Pilot',value:150,stage:'qualified',priority:'high',industry:'IT',campaign_id})
  const conversion={lead_key,name:'Buyer',company:'Partner',email:'a@example.invalid',win_probability:35}
  const deal=save('convert',conversion)
  assert.equal(save('convert',conversion),deal)
  assert.equal(state().contacts.length,1)
  assert.equal(state().deals[0].contact_id,state().leads[0].contact_id)
  assert.equal(dataset(state(),'Campaigns')[0].Pipeline,150)
  save('deals',{status:'won',close_date:'2025-04-30'},state().deals[0])
  assert.equal(dataset(state(),'Campaigns')[0]['ROI %'],50)
  const second=save('leads',{title:'Two',value:10,stage:'qualified',priority:'low'})
  assert.throws(()=>save('convert',{...conversion,lead_key:second}),/already/)
  assert.equal(state().contacts.length,1)
})
test('monthly recurrence clamps to month end and is idempotent when reopened',()=>{
  const {save,state}=workspace()
  const id=save('tasks',{title:'Renew',due_date:'2028-01-31',repeat:'monthly',priority:'low',status:'todo'})
  const task=()=>state().tasks.find(t=>t.id===id)
  save('tasks',{status:'done'},task())
  assert.equal(state().tasks[0].due_date.slice(0,10),'2028-02-29')
  save('tasks',{status:'todo'},task())
  save('tasks',{status:'done'},task())
  assert.equal(state().tasks.length,2)
})
test('meetings check in once and observe ownership, while solution popularity respects private cases',()=>{
  const {save,state,rep}=workspace()
  save('meetings',{title:'Client review',start:new Date().toISOString(),locality:'Pune'})
  save('meetings',{status:'completed',check_in:true},state().meetings[0])
  assert.throws(()=>save('meetings',{status:'planned'},state().meetings[0]),/read-only/)
  assert.equal(dataset(state(),'Meetings')[0]['Check-ins'],1)
  assert.deepEqual(visible(state(),rep).meetings,[])
  const solution_id=save('solutions',{title:'Installation',body:'Use the company link.'})
  save('solution_comments',{solution_id,body:'Updated'},null,rep)
  save('crm_cases',{title:'Setup',description:'Need help',origin:'web',priority:'low',solution_id})
  assert.equal(dataset(state(),'Solutions')[0].Uses,1)
  assert.equal(dataset(visible(state(),rep),'Solutions')[0].Uses,0)
  assert.equal(dataset(state(),'Solutions')[0].Comments,1)
  assert.throws(()=>save('solutions',{title:'Changed'},state().solutions[0],rep),/author/)
})
test('lead rank and invoice signals use the current scope without adding text to model input',()=>{
  const data=exampleWorkspace()
  const r={...data.leads[0],stage:'negotiation',priority:'critical',notes:'Please send a price quote for the purchase order.'}
  assert.equal(leadScore(r),100)
  assert.equal(leadScore({...r,converted_at:'2026-03-01'}),0)
  assert.equal(analyse(data).counts.overdueInvoices,1)
  assert.equal(analyse(visible(data,data.profiles[1])).counts.overdueInvoices,0)
  assert.ok(Object.values(analyse(data).counts).every(Number.isFinite))
})
test('all 36 guide reports and custom layouts run on empty and populated workspaces',()=>{
  assert.equal(templates.length,36)
  assert.equal(new Set(templates.map(r=>r.folder)).size,11)
  assert.equal(new Set(templates.map(r=>r.title)).size,36)
  const m=exampleWorkspace()
  for(const def of templates){
    for(const data of [m,{...empty(),profiles:[]}]){
      const result=report(data,def)
      assert.ok(result.rows.every(r=>r.length===result.headings.length),def.title)
      assert.doesNotMatch(csv([result.headings,...result.rows]),/NaN|undefined|Infinity/)
    }
  }
  for(const [source,list] of Object.entries(fields)){
    for(const measure of measures(source)){
      const result=report(m,{format:'Matrix',source,measure,group:list[0],across:list[1]})
      assert.ok(result.rows.length>0,source)
    }
  }
  const find=title=>templates.find(x=>x.title===title)
  assert.equal(report(m,find('Invoices by status & accounts')).rows[0][1],2376)
  assert.equal(report(m,find('Top 10 templates by click rate')).rows[0][1],100)
  assert.equal(report(m,find('Bounce report')).size,1)
  assert.equal(report(m,find('Converted leads')).size,1)
  assert.equal(report(m,find('Converted leads'),{from:'2999-01-01'}).size,0)
  assert.equal(report(m,find('Leads by industry'),{search:'Food'}).size,2)
  assert.equal(bookStatus({status:'sent',due_date:'2026-01-01'},'2026-01-02'),'overdue')
  assert.equal(bookStatus({status:'paid',due_date:'2026-01-01'},'2026-01-02'),'paid')
  assert.ok(csv([['=1+1']]).includes("'="))
})
