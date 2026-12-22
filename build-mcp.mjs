// Bundle just the server SDK. A portable host has Node but no npm installation.
import {rolldown} from 'rolldown'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {isBuiltin} from 'node:module'
const bundle=await rolldown({input:'agent/sdk.mjs',platform:'node',external:isBuiltin})
const {output}=await bundle.write({format:'esm',file:'dist/mcp-sdk.mjs',minify:true,codeSplitting:false})
await bundle.close()
const packages=new Set()
for(const file of output){
  if(file.type!=='chunk')continue
  for(const name of file.imports)if(!isBuiltin(name))throw Error('Unexpected runtime dependency: '+name)
  for(const id of file.moduleIds){
    const path=id.replaceAll('\\','/').match(/^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//)
    if(path)packages.add(path[1])
  }
}
const notices=[...packages].sort().map(folder=>{
  const {name,version}=JSON.parse(readFileSync(folder+'/package.json','utf8'))
  const license=readdirSync(folder).find(n=>/^licen[cs]e(\.(txt|md))?$/i.test(n))
  if(!license)throw Error('Missing license for '+name)
  return name+' '+version+'\n\n'+readFileSync(folder+'/'+license,'utf8').trim()
})
writeFileSync('dist/MCP-NOTICES.txt',notices.join('\n\n------------------------\n\n')+'\n')
console.log('Bundled MCP for the private host with '+notices.length+' dependency notices.')
