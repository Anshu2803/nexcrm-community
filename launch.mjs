// CLI for the portable package. All runtime modules ship with Node.
import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'
import {readFileSync,existsSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {homedir} from 'node:os'
import {once} from 'node:events'
import {createCRM} from './server.mjs'
import {restore} from './recovery.mjs'
import {directory} from './storage.mjs'

const [major,minor]=process.versions.node.split('.').map(Number)
if(major<24||major===24&&minor<14)throw Error('Install Node 24.14 or later from nodejs.org.')
const mode=process.argv[2]||'local'
const windows=process.platform==='win32'
process.env.NEX_PROTECT=windows?'1':'file'
const unquote=s=>s.trim().replace(/^"(.*)"$/,'$1')
async function main(){
  let muted=false
  const output=new Writable({write(buf,enc,done){if(!muted)process.stdout.write(buf);done()}})
  const tty=createInterface({input:process.stdin,output,terminal:!!process.stdin.isTTY})
  const prompt=async q=>unquote(await tty.question(q+' '))
  let origin='http://127.0.0.1:4313',port=4313,bind='127.0.0.1',tls,dir=directory
  try{
    if(mode==='restore'){
      if(!process.stdin.isTTY)throw Error('Restore requires a private terminal.')
      const file=await prompt('Path to the .nexbackup file?')
      if(!file||!existsSync(file))throw Error('Choose an existing backup file.')
      dir=join(homedir(),'.nex-restore-'+Date.now())
      process.stdout.write('Backup passphrase (hidden) ')
      muted=true
      const pass=await tty.question('')
      muted=false
      console.log()
      const n=restore(readFileSync(file,'utf8'),pass,dir)
      console.log('Restored',n,'records into',dir)
      port=4314;origin='http://127.0.0.1:4314'
      console.log('This separate copy is for checking recovery. Your primary database is unchanged.')
    }else if(mode==='team'){
      console.log('One host per company. Set up the company address, trusted certificate and network access first.')
      console.log('Enter the address used by staff, including the port if applicable. No trailing slash.')
      origin=process.env.NEX_ORIGIN||await prompt('Company HTTPS address?')
      const url=new URL(origin)
      if(url.protocol!=='https:'||origin!==url.origin)throw Error('Enter the exact HTTPS origin, without a path or trailing slash.')
      const proxy=process.env.NEX_CERT?'2':await prompt('Type 1 for a reverse proxy on this PC or 2 for direct HTTPS using local PEM files.')
      if(proxy==='2'){
        const cert=process.env.NEX_CERT||await prompt('Path to certificate chain file?')
        const key=process.env.NEX_KEY||await prompt('Path to private key file?')
        tls={cert:readFileSync(cert),key:readFileSync(key)}
        bind=process.env.NEX_BIND||await prompt('Local network IP to listen on?')
        if(!bind||bind==='0.0.0.0'||bind==='::')throw Error('Specify the private network interface address.')
        port=Number(url.port||443)
      }else if(proxy!=='1')throw Error('Choose either 1 or 2.')
      else console.log('Your HTTPS proxy must forward to 127.0.0.1:4313 and preserve the Host header.')
    }else if(mode!=='local')throw Error('Choose local, team or restore.')
  }finally{tty.close()}
  const {server,setupCode}=createCRM({dir,origin,tls})
  server.listen(port,bind)
  await once(server,'listening')
  console.log('Nex CRM 1.4.1 is running. Keep this terminal open. Press Ctrl+C to stop.')
  console.log('Data folder',resolve(dir))
  console.log(setupCode?'Open this private one-time administrator address in Chrome':'Open in Chrome')
  console.log(origin+'/'+(setupCode?'#setup='+setupCode:''))
  const stop=()=>{server.close();server.closeAllConnections()}
  process.once('SIGINT',stop)
  process.once('SIGTERM',stop)
}
main().catch(err=>{
  console.error(err.code==='EADDRINUSE'?'That port is busy. Close the other CRM instance first.':err.message)
  process.exitCode=1
})
