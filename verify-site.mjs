import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
const read=name=>readFileSync('site-dist/'+name,'utf8')
assert.deepEqual(readdirSync('site-dist').sort(),['NexCRM-Guide.pdf','demo.html','icon.png','index.html'])
const home=read('index.html'),demo=read('demo.html')
for (const part of ['demo.html','NexCRM-Guide.pdf','Anshu2803/nexcrm-community/releases'])assert.ok(home.includes(part))
assert.ok(demo.includes('Summit Works')&&demo.includes('Take a guided tour'))
assert.ok(!demo.includes('<script src=')&&!demo.includes('src="/assets/'))
assert.ok(read('NexCRM-Guide.pdf').startsWith('%PDF'))
console.log('Checked the public output, interactive demo and download links.')
