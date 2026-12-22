import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {createCRM} from '../server.mjs'
import {storage} from '../storage.mjs'
import {createSync,prepareChange} from '../lib/offline.js'
import {dataset,templates,report} from '../lib/reports.js'
import {customerAccounts} from '../lib/workspace.js'
import {migrateAccounts} from '../lib/accounts.js'
import {restore} from '../recovery.mjs'
import {exampleWorkspace} from '../lib/workspaceDemo.js'
const password='test-only account secret'
const pass='device only passphrase'
const lead={title:'Test enquiry',value:345,stage:'qualified',priority:'medium'}
const disk=()=>{
  let row
  return {read:async()=>row,replace:async(revision,next)=>{
    if(row?.revision!==revision)throw Error('Stale cache')
    row=structuredClone(next)
  }}
}
async function startHost(t,dir){
  const socket=createServer().listen(0,'127.0.0.1')
  await once(socket,'listening')
  const port=socket.address().port
  await new Promise(r=>socket.close(r))
  const origin='http://127.0.0.1:'+port
  const {server,setupCode}=createCRM({dir,origin})
  server.listen(port,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{await new Promise(r=>server.close(r))})
  function client(){
    let cookie=''
    const api=async(path,body)=>{
      if(api.down)throw Object.assign(Error('No network'),{network:true})
      const res=await fetch(origin+'/api/'+path,{method:body?'POST':'GET',body:JSON.stringify(body),headers:{Origin:origin,Cookie:cookie,'X-Nex-Request':'1','Content-Type':'application/json',Connection:'close'}})
      const value=await res.json()
      if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
      if(!res.ok)throw Object.assign(Error(value.error),{status:res.status})
      if(api.loseAck&&path==='sync'){api.loseAck=false;throw Object.assign(Error('lost response'),{network:true})}
      return value
    }
    return api
  }
  return {client,setupCode}
}
async function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'nex-test-offline-'))
  const {client,setupCode}=await startHost(t,dir)
  t.after(()=>rmSync(dir,{force:true,recursive:true}))
  const boss=client()
  await boss('setup',{company:'Test',name:'Administrator',currency:'INR',email:'admin@example.invalid',password,code:setupCode})
  async function employee(name){
    const api=client()
    const {link}=await boss('invite',{name,email:name+'@example.invalid'})
    await api('join',{code:link.split('=')[1],password})
    api.id=(await api('state')).actor
    return api
  }
  return {boss,employee,dir,client}
}
test('offline reboot preserves encrypted work, dependencies and replay after a lost response',async t=>{
  const {boss,employee}=await setup(t)
  const api=await employee('staff'),device=disk()
  let s=createSync(api,device)
  await s.refresh();await s.enable(pass,'My workstation')
  api.down=true
  await s.refresh()
  const contact_id=await s.write({table:'contacts',body:{name:'UniqueSecretPerson',company:'Sample Ltd'}})
  const id=await s.write({table:'leads',body:{...lead,contact_id}})
  await s.write({table:'leads',id,version:1,body:{title:'Another'}})
  assert.equal(s.get().count,3)
  const row=await device.read()
  assert.ok(!Buffer.from(row.blob).includes('UniqueSecretPerson'))
  s=createSync(api,device)
  await s.refresh()
  assert.equal(s.get().mode,'Locked')
  await assert.rejects(s.unlock('wrong passphrase'),/Incorrect/)
  await s.unlock(pass)
  assert.equal(s.get().data.leads[0].title,'Another')
  api.down=false;api.loseAck=true
  await s.refresh();assert.equal(s.get().count,3)
  await s.refresh();assert.equal(s.get().count,0)
  const data=await boss('state')
  assert.equal(data.contacts.length,1)
  assert.equal(data.organizations.length,1)
  assert.equal(data.leads[0].title,'Another')
  assert.equal(data.leads[0].contact_id,data.contacts[0].id)
})
test('simultaneous edits stop for review, user chooses, revoked seat purges on reconnect',async t=>{
  const {boss,employee}=await setup(t)
  const api=await employee('rep'),device=disk(),s=createSync(api,device)
  const {id}=await api('record',{table:'leads',body:lead})
  await s.refresh();await s.enable(pass,'Field')
  api.down=true
  await s.write({table:'leads',body:{value:127},id,version:1})
  await boss('record',{table:'leads',id,version:1,body:{value:670,source:'Referral'}})
  api.down=false
  await s.refresh()
  assert.equal(s.get().conflict.current.value,670)
  assert.equal(s.get().conflict.change.body.value,127)
  assert.equal((await api('state')).leads[0].value,670)
  const updates=async()=> (await boss('state')).auditLog.filter(e=>e.action.startsWith('Updated leads'))
  const pending=await updates()
  assert.equal(pending.length,1)
  assert.equal(pending[0].actor,(await boss('state')).actor)
  await s.resolve('retry')
  await s.refresh()
  const committed=await updates()
  assert.equal(committed.length,2)
  assert.equal(committed[0].actor,api.id)
  assert.ok(Date.parse(committed[0].at)>=Date.parse(pending[0].at))
  assert.equal(s.get().count,0)
  assert.equal(s.get().data.leads[0].value,127)
  assert.equal(s.get().data.leads[0].version,3)
  assert.equal(s.get().data.leads[0].source,'Referral')
  await boss('revoke',{id:s.get().deviceId})
  await s.refresh()
  assert.equal(await device.read(),undefined)
  assert.equal(s.get().data.actor,undefined)
})
test('a background refresh cannot apply a decision to a version the employee did not review',async t=>{
  const {boss,employee}=await setup(t)
  const rep=await employee('online'),s=createSync(rep,disk())
  const {id}=await rep('record',{table:'leads',body:lead})
  await s.refresh();await s.enable(pass,'Sales')
  await boss('record',{table:'leads',id,version:1,body:{value:450}})
  await s.write({table:'leads',id,version:1,body:{value:320}})
  const reviewed=s.get().conflict
  assert.equal(reviewed.current.value,450)
  await boss('record',{table:'leads',id,version:2,body:{value:770}})
  const refresh=s.refresh()
  await assert.rejects(s.resolve('retry',reviewed),/changed again/)
  await refresh
  assert.equal(s.get().conflict.current.value,770)
  assert.equal(s.get().count,1)
  assert.equal((await boss('state')).leads[0].value,770)
  await s.resolve('retry',s.get().conflict)
  assert.equal((await boss('state')).leads[0].value,320)
})
test('discard removes only the conflicting edit and syncs the following independent contact once',async t=>{
  const {boss,employee}=await setup(t)
  const api=await employee('field'),device=disk(),s=createSync(api,device)
  const {id}=await api('record',{table:'leads',body:lead})
  await s.refresh()
  await s.enable(pass,'Offline laptop')
  api.down=true
  await s.write({table:'leads',id,version:1,body:{value:127}})
  const contact=await s.write({table:'contacts',body:{name:'Sample contact'}})
  await boss('record',{table:'leads',id,version:1,body:{value:670,source:'Referral'}})
  api.down=false
  await s.refresh()
  assert.equal(s.get().count,2)
  assert.equal(s.get().conflict.change.body.value,127)
  assert.equal(s.get().conflict.current.value,670)
  assert.equal((await boss('state')).contacts.length,0)
  await s.resolve('skip')
  await s.refresh()
  assert.equal(s.get().count,0)
  assert.equal(s.get().conflict,undefined)
  const server=await boss('state')
  for(const state of [server,s.get().data]){
    assert.equal(state.leads[0].value,670)
    assert.equal(state.leads[0].source,'Referral')
    assert.equal(state.leads[0].version,2)
    assert.deepEqual(state.contacts.map(row=>row.id),[contact])
  }
  const changes=server.auditLog.filter(e=>e.action.startsWith('Updated leads'))
  assert.equal(changes.length,1)
  assert.equal(changes[0].actor,server.actor)
  assert.equal(server.auditLog.filter(e=>e.action.startsWith('Created contacts')&&e.actor===api.id).length,1)
})
test('discarding an offline edit never silently accepts a later edit based on it, even after restart',async t=>{
  const {boss,employee}=await setup(t)
  const rep=await employee('mobile'),device=disk()
  const {id}=await rep('record',{table:'leads',body:lead})
  let mobile=createSync(rep,device)
  const office=createSync(boss,disk())
  await mobile.refresh();await mobile.enable(pass,'Field laptop')
  await office.refresh();await office.enable(pass,'Office laptop')
  rep.down=true
  await mobile.refresh()
  await mobile.write({table:'leads',id,version:1,body:{value:100}})
  const contact=await mobile.write({table:'contacts',body:{name:'Independent contact'}})
  await mobile.write({table:'leads',id,version:2,body:{value:110}})
  await office.write({table:'leads',id,version:1,body:{value:720,source:'Referral'}})
  rep.down=false
  await mobile.refresh()
  assert.equal(mobile.get().conflict.change.body.value,100)
  assert.equal(mobile.get().count,3)
  await mobile.resolve('skip')
  // The two version 2s have different histories. Matching version numbers are insufficient.
  await office.refresh()
  assert.equal(office.get().data.leads[0].value,720)
  assert.deepEqual(office.get().data.contacts.map(r=>r.id),[contact])
  assert.equal(mobile.get().count,1)
  assert.equal(mobile.get().conflict.change.body.value,110)
  mobile=createSync(rep,device)
  await mobile.unlock(pass)
  assert.equal(mobile.get().conflict.current.value,720)
  assert.equal(mobile.get().conflict.change.body.value,110)
  assert.equal(mobile.get().count,1)
  assert.equal((await boss('state')).leads[0].value,720)
  rep.loseAck=true
  await mobile.resolve('retry')
  assert.equal(mobile.get().count,1)
  mobile=createSync(rep,device)
  await mobile.unlock(pass)
  await office.refresh()
  assert.equal(mobile.get().count,0)
  for(const client of [mobile,office]){
    const data=client.get().data
    assert.equal(data.leads[0].version,3)
    assert.equal(data.leads[0].value,110)
    assert.equal(data.leads[0].source,'Referral')
    assert.deepEqual(data.contacts.map(r=>r.id),[contact])
  }
  assert.equal(office.get().data.auditLog.filter(e=>e.action.startsWith('Updated leads')).length,2)
})
test('discarding every dependent edit preserves the office value and drains unrelated work',async t=>{
  const {boss,employee}=await setup(t)
  const api=await employee('travel'),s=createSync(api,disk())
  const {id}=await api('record',{table:'leads',body:lead})
  await s.refresh();await s.enable(pass,'Laptop')
  api.down=true
  await s.refresh()
  for(const version of [1,2,3])await s.write({table:'leads',id,version,body:{value:100+version}})
  const contact=await s.write({table:'contacts',body:{name:'Unrelated buyer'}})
  await boss('record',{table:'leads',id,version:1,body:{value:600}})
  api.down=false
  await s.refresh()
  for(const version of [1,2,3]){
    assert.equal(s.get().conflict.change.body.value,100+version)
    assert.equal(s.get().conflict.current.value,600)
    assert.equal(s.get().count,5-version)
    await s.resolve('skip')
  }
  assert.equal(s.get().count,0)
  assert.equal(s.get().conflict,undefined)
  const data=await boss('state')
  assert.deepEqual(data.leads.map(r=>[r.version,r.value]),[[2,600]])
  assert.deepEqual(data.contacts.map(r=>r.id),[contact])
  assert.equal(data.auditLog.filter(e=>e.action.startsWith('Updated leads')).length,1)
})
test('queued form edits keep deliberate clears, linked company changes and reminder actions',async t=>{
  const {boss}=await setup(t)
  const {id}=await boss('record',{table:'leads',body:{...lead,source:'Conference',notes:'Keep these notes'}})
  const contact=await boss('record',{table:'contacts',body:{name:'Example buyer',company:'Original'}})
  const task=await boss('record',{table:'tasks',body:{title:'Call',priority:'medium',status:'todo',
    due_date:'2027-01-21',reminder_at:'2027-01-21T10:00:00.000Z'}})
  const state=await boss('state')
  const edit=(table,id,body)=>prepareChange(state,{table,id,body,version:1}).change.body
  assert.deepEqual(edit('leads',id,{...lead,notes:'Keep these notes',source:'',contact_id:'',
    expected_close_date:'',confirm_repeat:false}),{source:''})
  assert.deepEqual(edit('tasks',task.id,{title:'Call again',due_date:'2027-01-21'}),{title:'Call again'})
  assert.deepEqual(edit('tasks',task.id,{dismiss:true}),{dismiss:true})
  const client=createSync(boss,disk())
  await client.refresh();await client.enable(pass,'Office')
  await client.write({table:'contacts',id:contact.id,version:1,body:{name:'Example buyer',organization_id:'new',company:'Original'}})
  const updated=await boss('state')
  assert.equal(updated.organizations.length,2)
  assert.notEqual(updated.contacts[0].organization_id,state.contacts[0].organization_id)
  await client.write({table:'contacts',id:contact.id,version:2,body:{name:'Example buyer',organization_id:'',company:''}})
  assert.equal((await boss('state')).contacts[0].organization_id,null)
})
test('offline lease expires, stale windows cannot overwrite pending records',async t=>{
  const {boss}=await setup(t)
  const device=disk()
  let now=Date.now()
  const first=createSync(boss,device,()=>now),second=createSync(boss,device,()=>now)
  await first.refresh();await first.enable(pass,'Seat')
  boss.down=true;await second.unlock(pass)
  await first.write({table:'leads',body:lead})
  await assert.rejects(second.write({table:'leads',body:{...lead,title:'New'}}),/Stale cache/)
  now+=73*3600000
  await first.refresh()
  assert.equal(first.get().mode,'Locked')
  assert.equal(first.get().data.actor,undefined)
  boss.down=false;await first.unlock(pass)
  assert.equal(first.get().data.leads.length,1)
})
test('permanent IDs, separate same-name accounts, duplicate review, campaign and invoice history',async t=>{
  const {boss}=await setup(t)
  const add=async(table,body,id,version)=>(await boss('record',{table,body,id,version})).id
  const contact_id=await add('contacts',{name:'Customer',company:'Example A'})
  const org=(await boss('state')).organizations[0].id
  await add('contacts',{name:'Other',company:'Example A',organization_id:'new'})
  const campaign_id=await add('campaigns',{name:'Ads',channel:'ads',cost:24})
  const body={...lead,contact_id,campaign_id}
  const lead_key=await add('leads',body)
  await assert.rejects(add('leads',{...body,title:'  test   ENQUIRY '}),/duplicate/)
  await add('leads',{...body,confirm_repeat:true})
  const deal_id=await add('convert',{lead_key,win_probability:50})
  await assert.rejects(add('leads',{campaign_id:''},lead_key,2),/attribution/)
  const product_id=await add('products',{sku:'A',name:'Service',price:250,tax:18,active:true})
  const quote=await add('quotes',{contact_id,deal_id,lines:[{product_id,quantity:2,discount:10,product_version:1}]})
  await add('quotes',{status:'sent'},quote,1);await add('quotes',{status:'accepted'},quote,2)
  const order=await add('orders',{source_id:quote})
  await add('orders',{status:'confirmed'},order,1)
  await add('invoices',{source_id:order,due_date:'2030-02-11'})
  await add('organizations',{name:'Example B'},org,1)
  const x=await boss('state')
  assert.equal(x.organizations.length,2)
  assert.equal(customerAccounts(x.contacts,x.leads,x.deals,x.tasks,x.crm_cases,x.organizations).length,2)
  assert.equal(x.contacts.find(r=>r.id===contact_id).company,'Example B')
  assert.equal(dataset(x,'Invoices')[0].Account,'Example A')
  assert.equal(dataset(x,'Invoices')[0].Amount,531)
  await assert.rejects(add('organizations',{parent_id:org},org,2),/ancestor/)
})
test('legacy groups migrate once, vendor drafts excluded and duration clocks separated',()=>{
  const m=exampleWorkspace()
  const {updated}=migrateAccounts(m)
  assert.equal(migrateAccounts(updated).records.length,0)
  assert.ok(updated.organizations.every(r=>r.review))
  const fixture={...m,purchases:[{...m.purchases[0],status:'draft'}],
    deals:[{...m.deals[6],close_date:'2026-06-30',created_at:'2026-06-20T00:00:00Z'}],
    leads:[{...m.leads[3],created_at:'2026-06-01T00:00:00Z'}]}
  assert.deepEqual(templates.filter(t=>t.title.includes('duration')).map(t=>report(fixture,t).rows[0][1]),[29,10])
  assert.equal(report(fixture,templates.find(t=>t.title==='Amount by vendors')).size,0)
})
test('manager scope, versioned files, revocation, portable encrypted restore and wrong password',async t=>{
  const {boss,employee,dir}=await setup(t)
  const rep=await employee('rep'),mgr=await employee('manager'),other=await employee('other')
  const {id}=await rep('record',{table:'leads',body:lead})
  await rep('record',{table:'contacts',body:{name:'Buyer',phone:'55555'}})
  assert.equal((await mgr('state')).contacts[0].phone,'')
  await boss('profile',{id:mgr.id,profile:'manager'})
  await boss('profile',{id:rep.id,profile:'rep',manager:mgr.id})
  for(const [api,email] of [[mgr,'manager'],[rep,'rep']])await api('login',{email:email+'@example.invalid',password})
  assert.equal((await mgr('state')).leads.length,1)
  assert.equal((await mgr('state')).contacts[0].phone,'55555')
  await assert.rejects(mgr('record',{table:'leads',id,version:1,body:{value:9}}),/owner/)
  const upload={name:'Proposal.txt',kind:'leads',parent:id,body:Buffer.from('secret test file').toString('base64')}
  const d=await rep('upload',upload)
  await rep('upload',upload)
  assert.equal((await mgr('state')).docs[0].revision,2)
  assert.equal((await other('state')).docs.length,0)
  await assert.rejects(other('download',d),/unavailable/)
  await assert.rejects(other('backup',{password}),/Administrator/)
  const {backup}=await boss('backup',{password})
  assert.ok(!backup.includes('Proposal.txt'))
  const dest=join(dir,'restore')
  assert.throws(()=>restore(backup,'incorrect',dest))
  assert.ok(restore(backup,password,dest)>0)
  assert.throws(()=>restore(backup,password,dest),/never replaces/)
  const copy=storage(dest)
  assert.equal(copy.db.prepare('SELECT count(*) AS n FROM sessions').get().n,0)
  assert.equal(copy.db.prepare('SELECT count(*) AS n FROM documents').get().n,2)
  copy.db.close()
})

test('a recovered host accepts both accounts, serves both document versions and requires fresh devices',async t=>{
  const previous=process.env.NEX_RECORD_KEY
  t.after(()=>{
    if(previous===undefined)delete process.env.NEX_RECORD_KEY
    else process.env.NEX_RECORD_KEY=previous
  })
  process.env.NEX_RECORD_KEY=randomBytes(32).toString('base64')
  const {boss,employee}=await setup(t)
  const rep=await employee('recovery')
  const device=await rep('enroll',{label:'Before recovery'})
  const {id}=await rep('record',{table:'leads',body:lead})
  const versions=[]
  for(const text of ['First proposal','Second proposal']){
    const body=Buffer.from(text).toString('base64')
    const file=await rep('upload',{name:'Proposal.txt',kind:'leads',parent:id,body})
    versions.push({id:file.id,body})
  }
  const {link}=await boss('invite',{name:'Pending',email:'pending@example.invalid'})
  const {backup}=await boss('backup',{password})
  const dest=mkdtempSync(join(tmpdir(),'nex-test-restore-'))
  process.env.NEX_RECORD_KEY=randomBytes(32).toString('base64')
  assert.equal(restore(backup,password,dest),1)
  assert.ok(!readFileSync(join(dest,'company.sqlite')).includes(lead.title))
  const {client,setupCode}=await startHost(t,dest)
  t.after(()=>rmSync(dest,{force:true,recursive:true}))
  assert.equal(setupCode,null)
  const owner=client(),staff=client()
  assert.equal((await staff('state')).actor,undefined)
  await assert.rejects(staff('join',{code:link.split('=')[1],password}),/Invitation unavailable/)
  await owner('login',{email:'admin@example.invalid',password})
  await staff('login',{email:'recovery@example.invalid',password})
  assert.equal((await staff('device-check',{secret:device.secret})).valid,false)
  assert.equal((await owner('state')).devices.length,0)
  const snapshot=await staff('state')
  assert.equal(snapshot.actor,rep.id)
  assert.equal(snapshot.protectedRecords,true)
  assert.deepEqual(snapshot.leads.map(r=>[r.id,r.value]),[[id,lead.value]])
  assert.deepEqual(snapshot.docs.map(d=>d.revision),[2,1])
  for(const file of versions)assert.equal((await staff('download',{id:file.id})).body,file.body)
  await staff('record',{table:'leads',id,version:1,body:{value:999}})
  assert.equal((await owner('state')).leads[0].value,999)
  assert.equal((await boss('state')).leads[0].value,lead.value)
})
test('approval requires the named reviewer, is final and messages are participant scoped',async t=>{
  const {boss,employee}=await setup(t)
  const rep=await employee('owner'),review=await employee('review'),other=await employee('unrelated')
  const {id}=await rep('record',{table:'approvals',body:{title:'Pricing exception',reviewer:review.id}})
  const decision={table:'approvals',id,version:1,body:{status:'approved'}}
  assert.equal((await other('state')).approvals.length,0)
  await assert.rejects(rep('record',decision),/named reviewer/)
  await assert.rejects(boss('record',decision),/named reviewer/)
  await review('record',decision)
  assert.equal((await rep('state')).approvals[0].status,'approved')
  await assert.rejects(review('record',{...decision,version:2}),/already been decided/)
  const s=createSync(rep,disk())
  await s.refresh();await s.enable(pass,'Staff laptop')
  rep.down=true
  await s.write({table:'messages',body:{body:'Follow up',recipient:review.id}})
  assert.equal(s.get().count,1)
  rep.down=false
  await s.refresh()
  assert.equal((await review('state')).messages[0].body,'Follow up')
  for(const api of [boss,other])assert.equal((await api('state')).messages.length,0)
})
test('reminders can be snoozed or dismissed and never repeat after completion',async t=>{
  const {boss}=await setup(t)
  const reminder_at=new Date().toISOString()
  const {id}=await boss('record',{table:'tasks',body:{title:'Review',priority:'medium',status:'todo',reminder_at}})
  const save=(version,body)=>boss('record',{table:'tasks',id,version,body})
  await assert.rejects(save(1,{reminder_at:'invalid'}),/reminder time/)
  const later=new Date(Date.now()+600000).toISOString()
  await save(1,{reminder_at:later})
  assert.equal((await boss('state')).tasks[0].reminder_at,later)
  await save(2,{dismiss:true})
  const [task]=(await boss('state')).tasks
  assert.equal(task.reminder_at,null)
  assert.ok(task.acknowledged_at)
  await save(3,{reminder_at:later})
  await save(4,{status:'done'})
  assert.equal((await boss('state')).tasks[0].reminder_at,null)
})
test('Windows host opens protected records after restarting under the same account',{skip:process.platform!=='win32'},t=>{
  const dir=mkdtempSync(join(tmpdir(),'nex-dpapi-'))
  const prior=process.env.NEX_PROTECT
  process.env.NEX_PROTECT='1'
  t.after(()=>{if(prior)process.env.NEX_PROTECT=prior;else delete process.env.NEX_PROTECT;rmSync(dir,{recursive:true,force:true})})
  const store=storage(dir)
  const admin={role:'admin',id:randomUUID()}
  store.db.prepare("INSERT INTO members(id,full_name,email,role,password,department) VALUES(?,?,?,'admin','test','sales')").run(admin.id,'Test','test@example.invalid')
  store.apply(admin,{table:'contacts',body:{name:'FictionalPrivateName'}})
  assert.equal(store.vault.enabled,true)
  store.db.close()
  assert.ok(!readFileSync(join(dir,'company.sqlite')).includes('FictionalPrivateName'))
  const next=storage(dir)
  try{assert.equal(next.snapshot(admin).contacts[0].name,'FictionalPrivateName')}finally{next.db.close()}
})
test('another local login works online and cannot change or read the first offline queue',async t=>{
  const {boss,employee}=await setup(t)
  const rep=await employee('original')
  const device=disk(),s=createSync(rep,device)
  await s.refresh()
  await s.enable(pass,'Own profile')
  rep.down=true
  await s.write({table:'leads',body:lead})
  rep.down=false
  await s.lock()
  await rep('login',{email:'admin@example.invalid',password})
  await s.refresh()
  assert.equal(s.get().mode,'Online only')
  assert.equal(s.get().data.leads.length,0)
  assert.equal(s.get().unlocked,false)
  await s.write({table:'contacts',body:{name:'Second account'}})
  assert.equal((await boss('state')).contacts.length,1)
  await s.lock()
  await rep('login',{email:'original@example.invalid',password})
  await s.refresh()
  assert.equal(s.get().mode,'Locked')
  await s.unlock(pass)
  assert.equal(s.get().count,0)
  assert.equal((await boss('state')).leads[0].assigned_to,rep.id)
})
