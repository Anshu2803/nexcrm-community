import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {createServer} from 'node:net'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {createCRM} from '../server.mjs'
import {createPreview} from '../preview-site.mjs'

const button=(page,name)=>page.getByRole('button',{name,exact:true})
const visit=(page,name)=>page.getByRole('navigation').getByRole('link',{name,exact:true}).click()
const fill=async(root,values)=>{
  for(const [key,value] of Object.entries(values))await root.locator('[name="'+key+'"]').fill(value)
}
async function saveLead(page,values,create=false){
  await button(page,create?'New lead':'Edit Field enquiry').click()
  const dialog=page.getByRole('dialog')
  await fill(dialog,values)
  await button(dialog,'Save lead').click()
  await dialog.waitFor({state:'hidden'})
}

test('two browser profiles review separate offline edits after a cold start and reconnect',async t=>{
  const probe=createServer().listen(0,'127.0.0.1')
  await once(probe,'listening')
  const port=probe.address().port,origin='http://127.0.0.1:'+port
  await new Promise(done=>probe.close(done))
  const dir=mkdtempSync(join(tmpdir(),'nex-browser-'))
  const {server,setupCode}=createCRM({origin,dir,request:async()=>Response.json({response:'Test'})})
  server.listen(port,'127.0.0.1')
  await once(server,'listening')
  let browser
  t.after(async()=>{
    await browser?.close()
    await new Promise(done=>server.close(done))
    rmSync(dir,{recursive:true,force:true})
  })
  browser=await chromium.launch({channel:process.env.NEX_BROWSER||'chrome'})
  const office=await browser.newPage(),field=await browser.newPage()
  const errors=[]
  for(const page of [office,field]){
    page.setDefaultTimeout(10000)
    page.on('pageerror',err=>errors.push(err.message))
  }
  await office.goto(origin+'/#setup='+setupCode)
  await fill(office,{company:'Test company',name:'Administrator',email:'admin@example.invalid',password:'test administrator secret'})
  await button(office,'Create workspace').click()
  await visit(office,'Employees')
  await fill(office.locator('form').filter({hasText:'Invite an employee'}),{name:'Sales Rep',email:'rep@example.invalid'})
  await button(office,'Create link').click()
  await field.goto(await office.locator('input[readonly]').inputValue())
  await fill(field,{password:'test employee secret'})
  await button(field,'Accept invitation').click()
  await visit(field,'Leads')
  await saveLead(field,{title:'Field enquiry',value:'345'},true)
  await visit(field,'Sync & backup')
  await field.waitForFunction(()=>navigator.serviceWorker.controller)
  const pass='test device passphrase'
  await fill(field,{label:'Field laptop',pass,confirm:pass})
  await button(field,'Save encrypted offline copy').click()
  await field.getByRole('heading',{name:'Offline access enabled'}).waitFor()

  // Boot from the actual service worker and unlock the encrypted IndexedDB copy.
  const unlock=async()=>{
    await field.reload()
    await fill(field,{pass})
    await button(field,'Unlock workspace').click()
  }
  await field.context().setOffline(true)
  await unlock()
  await field.getByRole('heading',{name:'Offline',exact:true}).waitFor()
  await visit(field,'Leads')
  await saveLead(field,{value:'100'})
  await visit(field,'Contacts')
  await button(field,'New contact').click()
  await fill(field.getByRole('dialog'),{name:'Independent contact'})
  await button(field,'Save contact').click()
  await visit(field,'Leads')
  await saveLead(field,{value:'110'})
  await visit(field,'Sync & backup')
  await field.getByText(/^3 pending changes/).waitFor()

  await office.reload()
  await visit(office,'Leads')
  await saveLead(office,{value:'720',source:'Referral'})
  const snapshot=async()=> (await office.request.get(origin+'/api/state')).json()
  await field.context().setOffline(false)
  await field.getByRole('cell',{name:'100',exact:true}).waitFor()
  field.once('dialog',dialog=>dialog.accept())
  await button(field,'Discard this change').click()
  await field.getByRole('cell',{name:'110',exact:true}).waitFor()
  await unlock()
  await field.getByRole('cell',{name:'720',exact:true}).waitFor()
  assert.deepEqual(await field.getByRole('cell').allTextContents(),['value','110','720'])
  const before=await snapshot()
  assert.equal(before.leads[0].value,720)
  assert.deepEqual(before.contacts.map(c=>c.name),['Independent contact'])
  await button(field,'Apply my fields to this version').click()
  await field.getByText(/^0 pending changes/).waitFor()
  const after=await snapshot()
  assert.deepEqual(after.leads.map(l=>[l.value,l.source,l.version]),[[110,'Referral',3]])
  assert.equal(after.contacts.length,1)
  assert.deepEqual(errors,[])
})

test('standalone demo supports the tour, keyboard shortcuts, motion preferences and reset without an API',async t=>{
  const browser=await chromium.launch({channel:process.env.NEX_BROWSER||'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'})
  page.setDefaultTimeout(10000)
  const errors=[],requests=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url())})
  await page.goto(new URL('../demo.html',import.meta.url).href)
  await button(page,'Weighted').click()
  const bar=page.locator('.month .column span').first()
  const animation=()=>bar.evaluate(el=>getComputedStyle(el).animationName)
  assert.equal(await animation(),'grow')
  await page.locator('.month').first().click()
  await button(page,'All months').click()
  await page.emulateMedia({reducedMotion:'reduce'})
  assert.equal(await animation(),'none')
  await page.setViewportSize({width:375,height:812})
  await page.getByRole('navigation').waitFor({state:'hidden'})
  await button(page,'Toggle menu').click()
  await page.getByRole('navigation').waitFor()
  await button(page,'Close menu').click({position:{x:340,y:100}})
  await page.setViewportSize({width:1440,height:900})
  await page.getByRole('navigation').waitFor()
  await button(page,'Take a guided tour').click()
  for(const section of ['accounts','leads','deals','queue','sync']){
    await button(page,'Next').click()
    await page.waitForURL(url=>url.hash==='#/'+section)
  }
  await button(page,'Finish').click()
  await page.keyboard.press('Control+k')
  await page.keyboard.type('Leads')
  await page.keyboard.press('Enter')
  await button(page,'New lead').waitFor()
  await page.keyboard.press('Alt+n')
  await button(page,'Lead').click()
  await fill(page.getByRole('dialog'),{title:'Temporary demo enquiry'})
  await button(page,'Save lead').click()
  await button(page,'Edit Temporary demo enquiry').waitFor()
  await Promise.all([page.waitForEvent('load'),button(page,'Reset demo').click()])
  await button(page,'New lead').waitFor()
  assert.equal(await button(page,'Edit Temporary demo enquiry').count(),0)
  await visit(page,'CRM agent')
  await button(page,'Ask').click()
  await button(page,'What is our weighted pipeline?').click()
  await button(page,'Analyze CRM').click()
  await page.getByText(/open deals worth/).waitFor()
  assert.ok(await page.locator('.agent-results a').count()>0)
  assert.deepEqual(requests,[])
  assert.deepEqual(errors,[])
})

test('CRM agent previews MCP results before sending to a personal model, and clears secrets',async t=>{
  const probe=createServer().listen(0,'127.0.0.1')
  await once(probe,'listening')
  const port=probe.address().port,origin='http://127.0.0.1:'+port
  await new Promise(done=>probe.close(done))
  const dir=mkdtempSync(join(tmpdir(),'nex-agent-browser-'))
  const requests=[],errors=[]
  const request=async(url,init)=>{
    if(url.endsWith('/api/generate'))return Response.json({response:'Test'})
    if(url.endsWith('/models'))return Response.json({data:[{id:'example/agent'}]})
    if(url==='https://oauth2.googleapis.com/token'){
      assert.equal(init.body.get('code'),'test-grant')
      return Response.json({access_token:'stub-google-token',expires_in:3600})
    }
    requests.push({url,body:init.body})
    const payload=JSON.parse(init.body)
    if(payload.plugins)return Response.json({choices:[{message:{content:'Expansion in Pune [1].',annotations:[
      {type:'url_citation',url_citation:{title:'Factory West',url:'https://factory.example.com',content:'New production line'}}]}}]})
    if(payload.messages?.at(-1).content.includes('Expansion in Pune'))return Response.json({choices:[{message:{content:'Check capacity with Factory West [1].'}}]})
    return Response.json({choices:[{message:{content:'Review the open enquiry [1].'}}]})
  }
  const oldKey=process.env.NEX_RECORD_KEY
  process.env.NEX_RECORD_KEY=randomBytes(32).toString('base64')
  const {server,setupCode}=createCRM({origin,dir,request,agentConfig:{NEX_GOOGLE_CLIENT_ID:'stub',NEX_GOOGLE_CLIENT_SECRET:'test-secret'}})
  if(oldKey===undefined)delete process.env.NEX_RECORD_KEY
  else process.env.NEX_RECORD_KEY=oldKey
  server.listen(port,'127.0.0.1')
  await once(server,'listening')
  let browser
  t.after(async()=>{
    await browser?.close()
    await new Promise(done=>server.close(done))
    rmSync(dir,{recursive:true,force:true})
  })
  browser=await chromium.launch({channel:process.env.NEX_BROWSER||'chrome'})
  const page=await browser.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(origin+'/#setup='+setupCode)
  await fill(page,{company:'Test company',name:'Admin',email:'admin@example.invalid',password:'test agent password'})
  await button(page,'Create workspace').click()
  await visit(page,'Leads')
  await saveLead(page,{title:'Field enquiry',value:'345'},true)
  await visit(page,'CRM agent')
  await button(page,'Providers').click()
  assert.ok(await button(page,'Save provider').isDisabled())
  await button(page,'Enable external access').click()
  await button(page,'Load available models').click()
  await page.getByText(/1 model\./).waitFor()
  await fill(page,{model:'example/agent',key:'test-only-model-key'})
  await button(page,'Save provider').click()
  await page.getByText('Provider saved').waitFor()
  assert.equal(await page.locator('[name="key"]').first().inputValue(),'')
  await button(page,'MCP connectors').click()
  for(const name of ['Gmail','Google Calendar','Google Drive'])assert.ok(await button(page,'Connect '+name).isEnabled())
  await page.route('https://accounts.google.com/**',route=>{
    const auth=new URL(route.request().url())
    const callback=new URL(auth.searchParams.get('redirect_uri'))
    callback.searchParams.set('code','test-grant')
    callback.searchParams.set('state',auth.searchParams.get('state'))
    return route.fulfill({contentType:'text/html',body:'<a href="'+callback.href+'">Authorize test account</a>'})
  })
  await button(page,'Connect Gmail').click()
  await page.getByText('Authorize test account').click()
  await page.getByText('Google account connected').waitFor()
  assert.equal(page.url(),origin+'/agent')
  await button(page,'Disconnect Gmail').click()
  await button(page,'Connect Gmail').waitFor()
  await button(page,'Lead chat').click()
  assert.equal(await page.getByLabel('Chat model').inputValue(),'openrouter')
  const field=page.getByRole('textbox',{name:'Lead chat message',exact:true})
  await field.fill('Find expanding companies in Pune')
  await field.press('Enter')
  await page.getByText(/Expansion in Pune/).waitFor()
  assert.equal(await page.locator('.lead-citation').getAttribute('href'),'https://factory.example.com/')
  assert.equal(requests.length,1)
  assert.doesNotMatch(requests[0].body,/Field enquiry|test-only-model-key/)
  await button(page,'Summarize these leads').click()
  await button(page,'Send').click()
  await page.getByText(/Check capacity/).waitFor()
  assert.equal(requests.length,2)
  assert.ok(!JSON.parse(requests[1].body).plugins)
  await button(page,'Add lead from Factory West').click()
  const lead=page.getByRole('dialog')
  assert.equal(await lead.locator('[name="title"]').inputValue(),'Factory West')
  assert.match(await lead.locator('[name="notes"]').inputValue(),/factory.example.com/)
  await button(lead,'Save lead').click()
  await lead.waitFor({state:'hidden'})
  await page.getByText(/Check capacity/).waitFor()
  await button(page,'New search').click()
  assert.equal(await page.locator('.lead-turn').count(),0)
  requests.length=0
  await button(page,'Ask').click()
  await page.getByLabel('Analysis provider').selectOption('openrouter')
  await page.getByLabel('CRM focus').selectOption('search')
  await page.getByLabel('Question',{exact:true}).fill('What should I do next?')
  await page.getByLabel('Record or company name').fill('Field')
  await button(page,'Review sources').click()
  await page.getByText('Review before sending').waitFor()
  assert.equal(requests.length,0)
  await button(page,'Send for analysis').click()
  await page.getByText('Review the open enquiry [1].').waitFor()
  assert.equal(requests.length,1)
  assert.match(requests[0].body,/Field enquiry/)
  assert.doesNotMatch(requests[0].body,/test-only-model-key/)
  assert.ok(!await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]).includes('test-only-model-key')))
  await page.setViewportSize({width:375,height:810})
  await page.getByRole('navigation').waitFor({state:'hidden'})
  await page.evaluate(()=>Promise.allSettled(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished)))
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375)
  await button(page,'Providers').click()
  await button(page,'Remove key and reset').click()
  await page.getByText('Provider reset').waitFor()
  assert.deepEqual(errors,[])
})

test('download site scatters and reforms on touch, respects reduced motion and switches install steps',async t=>{
  const server=createPreview().listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const origin='http://127.0.0.1:'+server.address().port
  for(const path of ['/api/state','/server.mjs','/package.json','/agent/host.mjs'])assert.equal((await fetch(origin+path)).status,404)
  assert.match((await fetch(origin)).headers.get('content-security-policy'),/connect-src 'none'/)
  const browser=await chromium.launch({channel:process.env.NEX_BROWSER||'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage({hasTouch:true,viewport:{width:375,height:812},reducedMotion:'no-preference'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',req=>{if(new URL(req.url()).origin!==origin)errors.push(req.url())})
  page.setDefaultTimeout(12000)
  await page.goto(origin+'/index.html')
  const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version
  const zip='NexCRM-'+version+'.zip'
  const link=await page.getByRole('link',{name:'Download ZIP'}).getAttribute('href')
  if(existsSync(new URL('../'+zip,import.meta.url))){
    assert.equal(link,zip)
    const response=await fetch(origin+'/'+zip,{method:'HEAD'})
    assert.equal(response.status,200)
    assert.equal(response.headers.get('content-disposition'),'attachment; filename="'+zip+'"')
  }else assert.match(link,/^https:\/\/github\.com\/Anshu2803\/nexcrm-community\/releases\/download\/v[\d.]+\/NexCRM-[\d.]+\.zip$/)
  const tree=page.locator('.tree')
  await button(page,'Pause rotation').tap()
  await button(page,'Resume rotation').waitFor()
  const ink=()=>page.locator('canvas').evaluate(el=>{
    const c=el.getContext('2d'),w=el.width,h=el.height
    const data=c.getImageData(w*.3,h*.25,w*.4,h*.56).data
    let n=0
    for(let i=3;i<data.length;i+=4)if(data[i]>200)n++
    return n
  })
  const before=await ink()
  assert.ok(before>500)
  await tree.tap()
  await page.locator('[data-state="scattering"]').waitFor()
  await page.waitForFunction(initial=>{
    const canvas=document.querySelector('canvas'),w=canvas.width,h=canvas.height
    const data=canvas.getContext('2d').getImageData(w*.3,h*.25,w*.4,h*.56).data
    let n=0
    for(let i=3;i<data.length;i+=4)if(data[i]>200)n++
    return n<initial*.25
  },before)
  await page.locator('[data-state="ready"]').waitFor()
  assert.ok(await ink()>before*.95)
  await tree.press('Enter')
  await page.locator('[data-state="scattering"]').waitFor()
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.locator('[data-state="still"]').waitFor()
  assert.ok(await tree.isDisabled())
  assert.ok(await ink()>500)
  for(const width of [320,375,900,1440]){
    await page.setViewportSize({width,height:820})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
  }
  for(const [tab,step] of [['Mac or Linux','Start the local server'],['Join a team','Use your invitation'],['Windows','Extract the full ZIP']]){
    await button(page,tab).click()
    assert.equal(await page.locator('.steps:visible').count(),1)
    await page.getByRole('heading',{name:step}).waitFor()
  }
  await page.locator('.brand').click()
  assert.ok(page.url().endsWith('index.html#top'))
  for(const route of ['deals','reports']){
    await page.locator('.preview a[href$="/'+route+'"]').click()
    await page.getByRole('heading',{level:1,name:route==='deals'?'Deals':'Reports',exact:true}).waitFor()
    await page.goBack()
  }
  await page.locator('.preview a[href*="agent"]').click()
  await page.getByText(/Three fictional prospects/).waitFor()
  await button(page,'Summarize these leads').click()
  await button(page,'Try follow-up').click()
  await page.getByText(/sample signals do not establish/).waitFor()
  await button(page,'New search').click()
  await button(page,'Find manufacturers expanding in Pune').click()
  await button(page,'Try sample search').click()
  await page.getByText(/Three fictional prospects/).waitFor()
  assert.deepEqual(errors,[])
})
