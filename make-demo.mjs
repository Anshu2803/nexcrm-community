import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
const files=readdirSync('showcase/assets')
const source=ext=>readFileSync('showcase/assets/'+files.find(f=>f.endsWith(ext)),'utf8')
const js=source('.js'),css=source('.css')
if(!js.includes('Summit Works')||js.includes('/api/record'))throw Error('Build the in-memory showcase first.')
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Nex CRM · Offline demo</title><style>'+css+'</style></head><body><div id="root"></div><script type="module">'+js.replace(/<\\?\/script/gi,'<\\/script')+'</script></body></html>'
writeFileSync('demo.html',html)
console.log('Created standalone demo.html')
