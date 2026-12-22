import {copyFileSync, mkdirSync, readdirSync} from 'node:fs'

// This public site is isolated from the Node/SQLite company server.
const out = 'site-dist'
const pages = {
  'index.html': 'download.html',
  'tree.js': 'tree.js',
  'demo.html': 'demo.html',
  'NexCRM-Guide.pdf': 'NexCRM-Guide.pdf',
  'icon.png': 'public/app-192.png'
}
mkdirSync(out,{recursive:true})
for (const [output,source] of Object.entries(pages)) copyFileSync(source,out+'/'+output)
if (readdirSync(out).some(name=>!Object.hasOwn(pages,name))) {
  throw Error('Unexpected files in the public output. Rebuild in a clean directory.')
}
console.log('Built public site with '+Object.keys(pages).length+' static files.')
