// IPC with the Windows launcher. A single loopback server lives for the tray app's lifetime.
import {createCRM} from '../server.mjs'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomInt} from 'node:crypto'
import {once} from 'node:events'

const test=process.argv[2]==='--self-test'
if(process.platform==='win32')process.env.NEX_PROTECT='1'
const port=test?randomInt(32000,47000):4313
const origin='http://127.0.0.1:'+port
const dir=test?mkdtempSync(join(tmpdir(),'nex-launch-check-')):undefined
const {server,setupCode}=createCRM({origin,dir})
let first=!!setupCode
server.on('request',(req,res)=>{
  if(req.method==='POST'&&req.url==='/api/setup'){
    res.once('finish',()=>{if(res.statusCode===200)first=false})
  }
})
try{
  server.listen(port,'127.0.0.1')
  await once(server,'listening')
  if(test){
    const state=await fetch(origin+'/api/state').then(r=>r.json())
    const manifest=await fetch(origin+'/manifest.webmanifest').then(r=>r.json())
    const page=await fetch(origin).then(r=>r.text())
    const js=page.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
    if(!state.setup||!setupCode||manifest.display!=='standalone'||!js||
        !(await fetch(origin+js)).ok||!(await fetch(origin+'/sw.js')).ok)throw Error('Application resources incomplete')
    process.stdout.write('SELFTEST_OK\n')
    await new Promise(resolve=>server.close(resolve))
    rmSync(dir,{recursive:true,force:true})
  }else{
    // Private launch information is delivered only to the parent via its pipe.
    const open=()=>process.stdout.write('OPEN '+origin+'/'+(first?'#setup='+setupCode:'')+'\n')
    const stop=()=>{server.close(()=>process.exit(0));server.closeAllConnections()}
    process.stdin.setEncoding('utf8')
    process.stdin.on('end',stop)
    process.stdin.on('data',chunk=>{
      for(const line of chunk.split(/\r?\n/)){
        if(line==='STOP')stop()
        if(line==='OPEN')open()
      }
    })
    open()
  }
}catch(err){
  process.stdout.write(err.code==='EADDRINUSE'?'PORT_BUSY\n':'START_FAILED\n')
  process.exitCode=1
  server.close()
}
