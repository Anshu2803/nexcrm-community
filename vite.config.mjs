import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'

function offlineShell(){
  return {name:'nex-offline-shell',writeBundle(options,bundle){
    if(!bundle['index.html'])return
    const assets=Object.keys(bundle).filter(f=>f.startsWith('assets/')).map(f=>'/'+f)
    const worker=readFileSync('public/sw.js','utf8')
    const version=createHash('sha256').update(JSON.stringify(assets)+worker).digest('hex').slice(0,12)
    writeFileSync(resolve(options.dir,'sw.js'),worker.replace('__BUILD__',version).replace('/* ASSETS */',assets.map(a=>JSON.stringify(a)).join(',')))
  }}
}
export default defineConfig(({mode})=>({
  plugins:[react(),offlineShell()],
  define:{__DEMO__: JSON.stringify(mode==='showcase')},
  build:{outDir:mode==='showcase'?'showcase':'dist', sourcemap:false}
}))
