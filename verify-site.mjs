import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
const read=name=>readFileSync('site-dist/'+name,'utf8')
assert.deepEqual(readdirSync('site-dist').sort(),['NexCRM-Guide.pdf','demo.html','icon.png','index.html','tree.js'])
assert.ok(read('index.html').includes('src="tree.js"')&&read('tree.js').includes('prefers-reduced-motion'))
const home=read('index.html'),demo=read('demo.html')
const releases='https://github.com/Anshu2803/nexcrm-community/releases'
// The live site keeps the last published pilot while the next one is in development.
const version=home.match(/Community edition · (\d+\.\d+\.\d+) pilot/)?.[1]
assert.ok(version,'Show the published pilot version next to the download')
const archive=releases+'/download/v'+version+'/NexCRM-'+version+'.zip'
const downloads=[...home.matchAll(/data-package href="([^"]+)"/g)].map(m=>m[1])
assert.deepEqual(downloads,[archive,archive,archive])
for (const part of ['demo.html','NexCRM-Guide.pdf',releases+'/tag/v'+version+'"'])assert.ok(home.includes(part))
assert.ok(demo.includes('Summit Works')&&demo.includes('Take a guided tour'))
assert.ok(demo.includes('Web lead finder')&&home.includes('demo.html#/agent?id=sample'))
for(const [,href] of home.matchAll(/href="([^"]+)"/g)){
  if(href.startsWith('https:'))continue
  if(href.startsWith('#'))assert.ok(home.includes('id="'+href.slice(1)+'"'),href)
  else assert.ok(readdirSync('site-dist').includes(href.split('#')[0]),href)
}
assert.ok(!demo.includes('<script src=')&&!demo.includes('src="/assets/'))
assert.ok(read('NexCRM-Guide.pdf').startsWith('%PDF'))
assert.doesNotMatch(home+read('tree.js'),/<script[^>]+src=["']https?:|NEX_(RECORD_KEY|GOOGLE_CLIENT_SECRET)|mcp-sdk\.mjs/i)
const {headers}=JSON.parse(readFileSync('vercel.json','utf8'))
const policy=headers.find(rule=>rule.source==='/(.*)').headers.find(h=>h.key==='Content-Security-Policy').value
for(const directive of ["connect-src 'none'","frame-ancestors 'none'","object-src 'none'"])assert.ok(policy.includes(directive))
console.log('Checked the public output, interactive demo and download links.')
