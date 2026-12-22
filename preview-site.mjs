import {createServer} from 'node:http'
import {createReadStream,existsSync,readFileSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const root=fileURLToPath(new URL('.',import.meta.url))
const version=JSON.parse(readFileSync(join(root,'package.json'),'utf8')).version
const archive='NexCRM-'+version+'.zip'
const files={'/demo.html':'text/html; charset=utf-8','/NexCRM-Guide.pdf':'application/pdf',
  '/icon.png':'image/png','/tree.js':'text/javascript; charset=utf-8'}

// Keep the demo isolated from both the checkout and the authenticated CRM origin.
export function createPreview(dir=join(root,'site-dist'),packageDir=root){
  let html=readFileSync(join(dir,'index.html'),'utf8')
  const zip=join(packageDir,archive)
  const download=existsSync(zip)
  if(download)html=html.replaceAll('href="https://github.com/Anshu2803/nexcrm-community/releases"','download href="'+archive+'"')
  const {headers}=JSON.parse(readFileSync(join(root,'vercel.json'),'utf8'))
  const server=createServer((req,res)=>{
    const path=req.url.split('?')[0]
    for(const {key,value} of headers[0].headers)res.setHeader(key,value)
    res.setHeader('Cache-Control','no-store')
    if(!['GET','HEAD'].includes(req.method)||req.headers.host!=='127.0.0.1:'+server.address().port){
      res.writeHead(403);return res.end()
    }
    if(path==='/'||path==='/index.html'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
      return res.end(html)
    }
    const installer=download&&path==='/'+archive
    if(!installer&&!Object.hasOwn(files,path)){res.writeHead(404);return res.end()}
    const file=installer?zip:join(dir,path.slice(1))
    const stat=statSync(file,{throwIfNoEntry:false})
    if(!stat?.isFile()){res.writeHead(404);return res.end()}
    if(installer)res.setHeader('Content-Disposition','attachment; filename="'+archive+'"')
    res.writeHead(200,{'Content-Type':installer?'application/zip':files[path],'Content-Length':stat.size})
    if(req.method==='HEAD')return res.end()
    const stream=createReadStream(file)
    stream.on('error',()=>res.destroy())
    res.on('close',()=>stream.destroy())
    stream.pipe(res)
  })
  return server
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  createPreview().listen(4315,'127.0.0.1',()=>console.log('NexCRM local showcase at http://127.0.0.1:4315/'))
}
