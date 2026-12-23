import {copyFileSync, mkdirSync, readdirSync, writeFileSync} from 'node:fs'
import {build} from 'vite'

// Inline the current build directly, without writing an intermediate asset tree.
const {output}=await build({mode:'showcase',build:{write:false}})
const scripts=output.filter(file=>file.type==='chunk')
const styles=output.filter(file=>file.fileName.endsWith('.css'))
if(scripts.length!==1||styles.length!==1)throw Error('The standalone demo requires one script and one stylesheet.')
const js=scripts[0].code,css=styles[0].source
if(!js.includes('Summit Works')||js.includes('/api/record'))throw Error('Build the in-memory showcase first.')
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Nex CRM · Offline demo</title><style>'+css+'</style></head><body><div id="root"></div><script type="module">'+js.replace(/<\\?\/script/gi,'<\\/script')+'</script></body></html>'
writeFileSync('demo.html',html)
console.log('Created standalone demo.html')

// This public site is isolated from the Node/SQLite company server.
if(!process.argv.includes('--demo-only')){
  const out='site-dist'
  const pages={
    'index.html':'download.html',
    'tree.js':'tree.js',
    'demo.html':'demo.html',
    'NexCRM-Guide.pdf':'NexCRM-Guide.pdf',
    'icon.png':'public/app-192.png'
  }
  mkdirSync(out,{recursive:true})
  for(const [name,source] of Object.entries(pages))copyFileSync(source,out+'/'+name)
  if(readdirSync(out).some(name=>!Object.hasOwn(pages,name))){
    throw Error('Unexpected files in the public output. Rebuild in a clean directory.')
  }
  console.log('Built public site with '+Object.keys(pages).length+' static files.')
}
