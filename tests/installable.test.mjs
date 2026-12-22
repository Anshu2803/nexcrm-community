import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {runInNewContext} from 'node:vm'
import {createCRM} from '../server.mjs'

test('web installation supplies the manifest, icon files, service worker and no-store responses',async t=>{
  const probe=createServer()
  probe.listen(0,'127.0.0.1');await once(probe,'listening')
  const port=probe.address().port
  await new Promise(resolve=>probe.close(resolve))
  const dir=mkdtempSync(join(tmpdir(),'nex-pwa-'))
  const origin='http://127.0.0.1:'+port
  const {server}=createCRM({dir,origin})
  server.listen(port,'127.0.0.1');await once(server,'listening')
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));rmSync(dir,{recursive:true,force:true})})
  const read=async path=>{
    const r=await fetch(origin+path)
    assert.equal(r.status,200)
    assert.equal(r.headers.get('cache-control'),'no-store')
    return r
  }
  const response=await read('/')
  assert.equal(response.headers.get('referrer-policy'),'no-referrer')
  assert.equal(response.headers.get('x-content-type-options'),'nosniff')
  assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/)
  const page=await response.text()
  assert.equal(await (await read('/mcp-sdk.mjs')).text(),page)
  const denied=await fetch(origin+'/api/agent/settings',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.invalid','X-Nex-Request':'1'},body:'{}'})
  assert.equal(denied.status,403)
  assert.equal(denied.headers.get('cache-control'),'no-store')
  assert.match(page,/rel="manifest" href="\/manifest.webmanifest"/)
  const res=await read('/manifest.webmanifest')
  assert.equal(res.headers.get('content-type'),'application/manifest+json')
  const manifest=await res.json()
  assert.equal(manifest.start_url,'/')
  assert.equal(manifest.scope,'/')
  assert.equal(manifest.display,'standalone')
  assert.ok(manifest.icons.find(icon=>icon.sizes==='192x192'))
  assert.ok(manifest.icons.find(icon=>icon.sizes==='512x512'&&icon.purpose==='any'))
  for(const icon of [...manifest.icons,{src:'/app-180.png',sizes:'180x180'}]){
    const png=await read(icon.src)
    assert.equal(png.headers.get('content-type'),'image/png')
    const image=Buffer.from(await png.arrayBuffer())
    assert.equal(image.readUInt32BE(16)+'x'+image.readUInt32BE(20),icon.sizes)
  }
  const sw=await read('/sw.js')
  assert.match(sw.headers.get('content-type'),/javascript/)
  assert.equal(sw.headers.get('service-worker-allowed'),'/')
  assert.match(await (await read('/offline.html')).text(),/Reconnect/)
  assert.deepEqual(await (await read('/api/state')).json(),{setup:true})
  for(const {url} of manifest.shortcuts)assert.equal(await (await read(url)).text(),page)
})

test('worker caches the app shell and never intercepts CRM data',async()=>{
  const listeners={},cached=[]
  const origin='https://crm.example.invalid'
  runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),{
    URL,self:{location:{origin},skipWaiting(){},addEventListener:(k,fn)=>{listeners[k]=fn}},
    caches:{open:async()=>({addAll:list=>{cached.push(...list)}}),match:async path=>path},
    fetch:async()=>{throw Error('No connection')}
  })
  let promise
  listeners.install({waitUntil:p=>{promise=p}})
  await promise
  assert.deepEqual(cached,['/offline.html','/app-192.png','/app-512.png','/','/manifest.webmanifest','/app-180.png','/app-maskable.png'])
  function fetchRoute(path,method='GET',mode='navigate'){
    let response
    listeners.fetch({request:{url:origin+path,mode,method},respondWith:p=>{response=p}})
    return response
  }
  assert.equal(fetchRoute('/api/state'),undefined)
  assert.equal(fetchRoute('/api/agent/prepare','POST'),undefined)
  assert.equal(fetchRoute('/api/agent/settings','POST'),undefined)
  assert.equal(fetchRoute('/api/record','POST'),undefined)
  assert.equal(fetchRoute('/api/login','POST'),undefined)
  assert.equal(fetchRoute('/assets/private-data','GET','cors'),undefined)
  assert.equal(await fetchRoute('/deals?id=private'),'/')
  assert.equal(await fetchRoute('/app-192.png','GET','no-cors'),'/app-192.png')
})
