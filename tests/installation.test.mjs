import { test } from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {briefings} from '../ollama.mjs'
import {once} from 'node:events'
import {createCRM} from '../server.mjs'
import {analyse,classify} from '../lib/intelligence.js'
import {exampleWorkspace} from '../lib/workspaceDemo.js'
import {mutate,defaults} from '../lib/business.js'

const pass='a local test password only'
async function install(t){
  const dir=mkdtempSync(join(tmpdir(),'nex-install-'))
  const {createServer}=await import('node:net')
  const probe=createServer()
  probe.listen(0,'127.0.0.1');await once(probe,'listening')
  const port=probe.address().port,origin='http://127.0.0.1:'+port
  await new Promise(r=>probe.close(r))
  const prompts=[]
  const request=async (url,options)=>{
    prompts.push(JSON.parse(options.body))
    return Response.json({response:'Check overdue tasks.'})
  }
  let running
  async function start(){
    running=createCRM({dir,origin,request})
    running.server.listen(port,'127.0.0.1')
    await once(running.server,'listening')
    return running.setupCode
  }
  async function stop(){await new Promise(r=>running.server.close(r))}
  const code=await start()
  t.after(async()=>{await stop();rmSync(dir,{recursive:true,force:true})})
  function client(){
    let cookie=''
    return async(path='state',body,status=200,ref=origin)=>{
      const res=await fetch(origin+'/api/'+path,{method:body?'POST':'GET',headers:{Connection:'close','Content-Type':'application/json','X-Nex-Request':'1',Origin:ref,Cookie:cookie},body:body?JSON.stringify(body):undefined})
      if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
      const value=await res.json()
      assert.equal(res.status,status,JSON.stringify(value).slice(0,170))
      return value
    }
  }
  const owner=client()
  const setup={company:'Sample company',currency:'INR',email:'owner@example.invalid',name:'Owner',password:pass,code}
  await owner('setup',{...setup,code:'invalid'},403)
  await owner('setup',setup)
  await owner('setup',setup,403)
  return {owner,client,prompts,stop,start,dir}
}
test('owner setup, one-use invites, role checks, sessions, access revocation and persistence',async t=>{
  const {owner,client,start,stop}=await install(t)
  const alice=client(),bob=client()
  const invite=async name=>(await owner('invite',{name,email:name+'@example.invalid'})).link.split('=')[1]
  const code=await invite('Alice')
  await alice('join',{code,password:pass})
  await bob('join',{code,password:pass},403)
  await bob('join',{code:await invite('Bob'),password:pass})
  const id=(await alice()).actor
  await alice('invite',{name:'Bad'},403)
  await alice('company',{},403)
  await alice('record',{table:'contacts',body:{name:'A',assigned_to:(await bob()).actor}},403)
  await owner('record',{},403,'https://another.example')
  const contact=(await owner('record',{table:'contacts',body:{name:'A',assigned_to:id,email:'client@example.invalid'}})).id
  await owner('record',{table:'contacts',body:{name:'Same',email:'CLIENT@example.invalid'}},409)
  const lead=(await alice('record',{table:'leads',body:{title:'Private',stage:'qualified',priority:'high',contact_id:contact,value:5000}})).id
  const convert={table:'convert',body:{lead_key:lead,win_probability:0}}
  const deal=await alice('record',convert)
  assert.deepEqual(await alice('record',convert),deal)
  assert.equal((await alice()).tasks.length,1)
  assert.equal((await alice()).deals[0].probability,0)
  assert.equal((await bob()).deals.length,0)
  await bob('record',convert,404)
  await bob('record',{table:'deals',id:deal.id,body:{value:3},version:1},404)
  await alice('record',{table:'deals',id:deal.id,body:{value:1000},version:1})
  await alice('record',{table:'deals',id:deal.id,body:{value:22},version:1},409)
  await owner('member',{id,active:false})
  assert.equal((await alice()).actor,undefined)
  await alice('login',{email:'alice@example.invalid',password:pass},401)
  await stop()
  assert.equal(await start(),null)
  assert.equal((await owner()).deals[0].value,1000)
  await owner('logout',{})
  await owner('login',{email:'owner@example.invalid',password:pass})
  assert.equal((await owner()).company.currency,'INR')
})
test('independent installations, case deadlines, immutable replies and local model data boundary',async t=>{
  const a=await install(t),b=await install(t)
  const record=(table,body,id,version,status)=>a.owner('record',{table,body,id,version},status)
  const ticket=await record('crm_cases',{title:'Private client',description:'billing invoice contact details',priority:'critical'})
  const state=await a.owner()
  assert.equal(state.tasks.length,1)
  assert.equal((await b.owner()).crm_cases.length,0)
  assert.equal(Date.parse(state.crm_cases[0].due_at)-Date.parse(state.crm_cases[0].created_at),14400000)
  await record('crm_case_messages',{case_id:ticket.id,body:'Private message'})
  await record('crm_cases',{status:'closed'},ticket.id,1,400)
  assert.equal((await a.owner('analysis',{})).state,'ready')
  assert.equal(a.prompts.length,1)
  assert.equal(JSON.stringify(a.prompts).includes('Private'),false)
  assert.equal(JSON.parse(a.prompts[0].prompt).activeCases,1)
  await record('crm_cases',{status:'resolved'},ticket.id,1)
  await record('crm_cases',{status:'closed'},ticket.id,2)
  await record('crm_case_messages',{case_id:ticket.id,body:'Locked'},undefined,undefined,400)
  await a.owner('company',{...state.company,ai:false})
  assert.equal((await a.owner('analysis',{})).state,'disabled')
})
test('offline NLP abstains on unknown text and classifies synthetic CRM messages',()=>{
  assert.equal(classify('xyzzy'),null)
  assert.equal(classify('They want to cancel. Frustrated with no response.'),'Retention risk')
  assert.equal(classify('Please send a price quote for the purchase order.'),'Purchase interest')
  assert.equal(classify('Billing address invoice incorrect amount'),'Billing question')
  const result=analyse(exampleWorkspace())
  assert.equal(result.counts.lateCases,1)
  assert.equal(result.counts.likelyPurchase,1)
})
test('stage checks apply in the demo and local edition',()=>{
  const data=exampleWorkspace(), actor={id:'p0',role:'admin'}
  const apply=body=>mutate(data,actor,defaults,data.profiles,{table:'deals',body})
  assert.throws(()=>apply({title:'A',phase:'negotiation',value:1,probability:80}),/Negotiation/)
  assert.throws(()=>apply({title:'A',phase:'discovery',value:-1,probability:80}),/amount/)
})
test('verified backups keep business records and discard sessions and invitation codes',async t=>{
  const {dir,owner}=await install(t)
  await owner('record',{table:'contacts',body:{name:'Backup check'}})
  await owner('invite',{name:'Pending',email:'pending@example.invalid'})
  const target=join(dir,'snapshot.sqlite')
  const file=fileURLToPath(new URL('../backup.mjs',import.meta.url))
  execFileSync(process.execPath,[file,target],{env:{...process.env,NEX_DATA_DIR:dir},stdio:'pipe'})
  const db=new DatabaseSync(target,{readOnly:true})
  try{
    assert.equal(db.prepare('select count(*) n from sessions').get().n,0)
    assert.equal(db.prepare('select count(*) n from members where invite is not null').get().n,0)
    assert.equal(JSON.parse(db.prepare('select body from records').get().body).name,'Backup check')
  }finally{db.close()}
  assert.equal((await owner()).contacts.length,1)
})
test('Ollama outage keeps offline analysis and never falls back to a cloud endpoint',async()=>{
  const data=exampleWorkspace()
  const summarize=briefings({request:async url=>{assert.equal(url,'http://127.0.0.1:11434/api/generate');throw Error('unavailable')}})
  assert.equal((await summarize(data)).state,'offline')
  assert.throws(()=>briefings({url:'https://example.invalid'}),/local Ollama/)
  assert.ok(analyse(data).actions.length>0)
})
test('case access follows ownership and workflow tasks are idempotent',async t=>{
  const {owner,client}=await install(t)
  const alice=client(),bob=client()
  for(const [employee,name] of [[alice,'Alice'],[bob,'Bob']]){
    const {link}=await owner('invite',{name,email:name+'@example.invalid'})
    await employee('join',{code:link.split('=')[1],password:pass})
  }
  const id=(await alice()).actor
  const ticket=await owner('record',{table:'crm_cases',body:{title:'Case',priority:'high',description:'Help',assigned_to:id}})
  await alice('record',{table:'crm_case_messages',body:{case_id:ticket.id,body:'Staff reply'}})
  assert.equal((await bob()).crm_cases.length,0)
  assert.equal((await bob()).crm_case_messages.length,0)
  await bob('record',{table:'crm_case_messages',body:{case_id:ticket.id,body:'No access'}},404)
  for(const [i,priority] of ['medium','critical'].entries())await alice('record',{table:'crm_cases',body:{priority},version:i+1,id:ticket.id})
  assert.equal((await alice()).tasks.length,1)
  await owner('record',{table:'crm_cases',body:{assigned_to:(await bob()).actor},id:ticket.id,version:3})
  assert.equal((await bob()).crm_case_messages.length,1)
  assert.equal((await alice()).crm_cases.length,0)
})

test('quoting, immutable order pricing, invoice lifecycle, role-scoped exports, purchases and restarts',async t=>{
  const {owner,client,start,stop}=await install(t)
  const rep=client(),other=client()
  for(const [employee,name] of [[rep,'Sales'],[other,'Ops']]){
    const {link}=await owner('invite',{name,email:name+'@example.invalid'})
    await employee('join',{code:link.split('=')[1],password:pass})
  }
  const create=async(who,table,body,status)=>(await who('record',{table,body},status)).id
  const update=(who,table,id,version,body,status)=>who('record',{table,id,version,body},status)
  const product={name:'Plan',price:10.25,tax:18,sku:'tier-b',active:true}
  await create(rep,'products',product,403)
  const product_id=await create(owner,'products',product)
  await create(owner,'products',{...product,sku:'TIER-B'},409)
  const contact_id=await create(rep,'contacts',{name:'Buyer',company:'Box'})
  const line={product_id,product_version:1,quantity:3,discount:10,price:0}
  const quote={contact_id,lines:[line],total:1,status:'accepted'}
  await create(rep,'quotes',{...quote,lines:[{...line,quantity:-5}]},400)
  const q=await create(rep,'quotes',quote)
  const draft=(await rep()).quotes[0]
  assert.deepEqual([draft.subtotal,draft.saving,draft.vat,draft.total],[3075,308,498,3265])
  assert.equal(draft.status,'draft')
  assert.equal((await other()).quotes.length,0)
  await other('export',{kind:'print',target:q},404)
  await rep('export',{kind:'print',target:q})
  await rep('export',{kind:'csv',target:'Leads'},403)
  await owner('export',{kind:'csv',target:'Leads'})
  await update(rep,'quotes',q,1,{status:'accepted'},409)
  await update(rep,'quotes',q,1,{status:'sent'})
  await update(rep,'quotes',q,1,{status:'accepted'},409)
  await update(rep,'quotes',q,2,{lines:[]},409)
  await create(rep,'orders',{source_id:q},409)
  await update(rep,'quotes',q,2,{status:'accepted'})
  await update(owner,'products',product_id,1,{price:77})
  await create(rep,'quotes',quote,409)
  const o=await create(rep,'orders',{source_id:q})
  await create(rep,'orders',{source_id:q},409)
  await update(rep,'orders',o,1,{status:'confirmed'})
  await create(rep,'invoices',{source_id:o},400)
  const i=await create(rep,'invoices',{source_id:o,due_date:'2026-01-01',total:1})
  await update(rep,'invoices',i,1,{status:'sent'})
  await update(rep,'invoices',i,2,{status:'paid'})
  const vendor_id=await create(owner,'vendors',{name:'Source'})
  const purchase={vendor_id,lines:[{...line,product_version:2,price:8}]}
  await create(rep,'purchases',purchase,403)
  const p=await create(owner,'purchases',purchase)
  await update(owner,'purchases',p,1,{status:'ordered'})
  await update(owner,'purchases',p,2,{status:'received'})
  assert.equal((await owner()).purchases[0].status,'received')
  await stop()
  await start()
  const saved=await rep()
  assert.equal(saved.invoices[0].total,3265)
  assert.equal(saved.invoices[0].status,'paid')
  assert.deepEqual(saved.vendors,[])
  assert.deepEqual(saved.purchases,[])
  assert.equal((await other()).orders.length,0)
  assert.ok((await owner()).auditLog.some(a=>a.action.startsWith('Requested CSV')))
})
test('session idle expiry, append-only audit and migration of an existing database',async t=>{
  const {owner,dir,stop,start}=await install(t)
  await owner('record',{table:'contacts',body:{name:'Before upgrade'}})
  await stop()
  const database=()=>new DatabaseSync(join(dir,'company.sqlite'))
  const before=database()
  before.exec('DROP TABLE presence')
  before.close()
  await start()
  assert.equal((await owner()).actor,undefined)
  await owner('login',{email:'owner@example.invalid',password:pass})
  const state=await owner()
  assert.equal(state.contacts[0].name,'Before upgrade')
  assert.deepEqual(state.products,[])
  const db=database()
  try{
    assert.throws(()=>db.exec('DELETE FROM audit'),/read-only/)
    assert.throws(()=>db.exec("UPDATE audit SET action='test'"),/read-only/)
    const last=Date.now()-600000
    db.prepare('UPDATE presence SET seen=?').run(last)
    await owner()
    await owner('analysis',{})
    assert.equal(db.prepare('SELECT seen FROM presence').get().seen,last)
    await owner('active',{})
    assert.ok(db.prepare('SELECT seen FROM presence').get().seen>last)
    db.prepare('UPDATE presence SET seen=?').run(Date.now()-900001)
    assert.equal((await owner()).actor,undefined)
    await owner('record',{table:'contacts',body:{name:'Expired'}},401)
    await owner('active',{},401)
  }finally{db.close()}
})
