import {teamRequest} from './team.mjs'
import {createServer as createSecureServer} from 'node:https'
import {readFileSync} from 'node:fs'
import { createServer } from 'node:http'
import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { storage } from './storage.mjs'
import { string, ensure, defaults, settings } from './lib/business.js'
import { briefings } from './ollama.mjs'
import {createAgent} from './agent/host.mjs'

const idleLimit=15*60*1000
const token=()=>randomBytes(32).toString('base64url')
const digest=value=>createHash('sha256').update(value).digest('hex')
const derive=(password,salt)=>promisify(scrypt)(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})
async function passwordHash(password){
  ensure(typeof password==='string'&&password.length>=12&&password.length<=200,'Use 12 to 200 characters for your password.')
  const salt=token()
  return salt+':'+(await derive(password,salt)).toString('hex')
}
function address(value){
  const email=string(value,254).toLowerCase()
  ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Enter your work email.')
  return email
}
async function json(req,limit=32768){
  const chunks=[]
  let size=0
  for await(const chunk of req){size+=chunk.length;ensure(size<=limit,'Request too large.',413);chunks.push(chunk)}
  let value
  try{value=JSON.parse(Buffer.concat(chunks).toString())}catch{ensure(false,'Invalid request.')}
  ensure(value&&typeof value==='object'&&!Array.isArray(value))
  return value
}
const content={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',png:'image/png',webmanifest:'application/manifest+json'}
export function createCRM({dir,origin,request,tls,ollama=process.env.NEX_OLLAMA,agentConfig=process.env}={}){
  const site=new URL(origin)
  const secure=site.protocol==='https:'
  ensure(site.origin===origin&&(secure||site.protocol==='http:'&&['localhost','127.0.0.1'].includes(site.hostname)),
    'NEX_ORIGIN must be an exact HTTPS origin or local HTTP loopback URL without a trailing slash.')
  const generate=briefings({url:ollama,request})
  const store=storage(dir)
  const {db,tx,company,audit,snapshot,apply}=store
  const agent=createAgent({store,origin,request,ollama,config:agentConfig})
  const setupCode=company()?null:token()
  const attempts=new Map()
  let pending=0
  const cookieName=secure?'__Host-nex13':'nex13'
  const handler=async(req,res)=>{
    const respond=(data,status=200)=>{
      res.writeHead(status,{'Content-Type':'application/json'})
      res.end(JSON.stringify(data))
    }
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:")
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cache-Control','no-store')
    try{
      ensure(req.headers.host===site.host,'Use the configured company address.',403)
      const path=new URL(req.url,origin).pathname
      if(!path.startsWith('/api/')){
        ensure(req.method==='GET'||req.method==='HEAD','Method not allowed.',405)
        const appFile=['/manifest.webmanifest','/app-180.png','/app-192.png','/app-512.png','/app-maskable.png','/offline.html','/sw.js'].includes(path)
        const file=appFile||/^\/assets\/[a-zA-Z0-9_.-]+\.(js|css|svg)$/.test(path)?path:'/index.html'
        const data=await readFile(new URL('./dist'+file,import.meta.url))
        if(path==='/sw.js')res.setHeader('Service-Worker-Allowed','/')
        res.writeHead(200,{'Content-Type':content[file.split('.').pop()]})
        return res.end(req.method==='HEAD'?null:data)
      }
      const get=req.method==='GET'
      ensure(get||req.method==='POST','Method not allowed.',405)
      if(!get)ensure(req.headers.origin===origin&&req.headers['content-type']==='application/json'&&req.headers['x-nex-request']==='1','Invalid request origin.',403)
      const b=get?{}:await json(req,path==='/api/upload'?7*1024*1024:32768)
      const cookie=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)
      const session=digest(cookie||'')
      const user=cookie&&db.prepare('SELECT m.id,m.role,m.profile,m.manager FROM sessions s JOIN members m ON m.id=s.user JOIN presence p ON p.digest=s.digest WHERE s.digest=? AND s.expires>? AND p.seen>? AND m.active=1').get(session,Date.now(),Date.now()-idleLimit)
      const setCookie=(value,age)=>res.setHeader('Set-Cookie',cookieName+'='+value+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age+(secure?'; Secure':''))
      function login(id){
        const key=token()
        db.prepare('DELETE FROM sessions WHERE expires<=? OR digest=?').run(Date.now(),session)
        db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(key),id,Date.now()+43200000)
        db.prepare('INSERT INTO presence VALUES(?,?)').run(digest(key),Date.now())
        setCookie(key,43200)
        return respond({ok:true})
      }
      if(get&&path==='/api/state'){
        if(!user)return respond({setup:!company(),name:company()?.name})
        return respond(snapshot(user))
      }
      if(!get&&path==='/api/logout'){
        agent.clear(session)
        db.prepare('DELETE FROM sessions WHERE digest=?').run(session)
        setCookie('',0)
        return respond({ok:true})
      }
      if(!get&&['/api/setup','/api/login','/api/join'].includes(path)){
        const key=path+':'+String(b.email||'').toLowerCase().trim().slice(0,254)
        for(const [k,row] of attempts)if(row.until<Date.now())attempts.delete(k)
        const rate=attempts.get(key)||{count:0,until:Date.now()+300000}
        ensure(++rate.count<=10&&pending<4&&attempts.size<5000,'Too many attempts. Try again later.',429)
        attempts.set(key,rate)
        pending++
        try{
          let id
          if(path==='/api/setup'){
            ensure(!company()&&setupCode&&b.code===setupCode,'Use the setup link printed by the company server.',403)
            const org=settings({...defaults,name:b.company,currency:b.currency})
            const pass=await passwordHash(b.password)
            id=randomUUID()
            tx(()=>{
              ensure(!company(),'Company already configured.',409)
              db.prepare('INSERT INTO company VALUES(1,?)').run(JSON.stringify(org))
              db.prepare("INSERT INTO members(id,full_name,email,password,role,department) VALUES(?,?,?,?,'admin','Administration')").run(id,string(b.name,80),address(b.email),pass)
              audit(id,'Created company workspace')
            })
          }else if(path==='/api/join'){
            const code=digest(string(b.code,100))
            const invite=db.prepare('SELECT id FROM members WHERE invite=? AND expires>? AND active=1').get(code,Date.now())
            ensure(invite,'Invitation unavailable. Ask the administrator for a new link.',403)
            const pass=await passwordHash(b.password)
            id=invite.id
            tx(()=>{
              ensure(db.prepare('UPDATE members SET password=?,invite=NULL,expires=NULL WHERE id=? AND active=1 AND invite=? AND expires>?').run(pass,id,code,Date.now()).changes===1,'Invitation expired.',403)
              db.prepare('DELETE FROM sessions WHERE user=?').run(id)
              db.prepare('UPDATE devices SET revoked=1 WHERE user=?').run(id)
              audit(id,'Set account password')
            })
          }else{
            const account=db.prepare('SELECT * FROM members WHERE email=?').get(address(b.email))
            const [salt,hash]=(account?.password||'dummy:').split(':')
            const result=await derive(typeof b.password==='string'?b.password.slice(0,201):'',salt)
            const current=account&&db.prepare('SELECT password,active FROM members WHERE id=?').get(account.id)
            ensure(hash&&current?.active&&current.password===account.password&&timingSafeEqual(result,Buffer.from(hash,'hex')),'Email or password is incorrect.',401)
            id=account.id
          }
          attempts.delete(key)
          return login(id)
        }finally{pending--}
      }
      if(!get&&path==='/api/device-check')return respond(teamRequest(store,user,path,b))
      ensure(user,'Sign in to continue.',401)
      if(!get&&path!=='/api/analysis')db.prepare('UPDATE presence SET seen=? WHERE digest=?').run(Date.now(),session)
      if(!get&&path==='/api/active')return respond({ok:true})
      if(!get&&path.startsWith('/api/agent/'))return respond(await agent.handle(user,session,path.slice(11),b))
      if(!get&&['enroll','revoke','sync','profile','backup','upload','download'].includes(path.slice(5)))return respond(teamRequest(store,user,path,b))
      if(!get&&path==='/api/export'){
        const target=string(b.target,140)
        if(b.kind==='print'){
          const data=snapshot(user)
          const row=[...data.quotes,...data.orders,...data.invoices,...data.purchases].find(r=>r.id===target)
          ensure(row,'Document unavailable.',404)
          audit(user.id,'Requested print / PDF · '+row.title)
        }else{
          ensure(b.kind==='csv'&&user.role==='admin','Administrator access required.',403)
          audit(user.id,'Requested CSV · '+target)
        }
        return respond({ok:true})
      }
      if(!get&&path==='/api/analysis'){
        const data=snapshot(user)
        return respond(data.company.ai?await generate(data):{state:'disabled'})
      }
      if(!get&&path==='/api/record')return respond({id:apply(user,b)})
      ensure(user.role==='admin','Administrator access required.',403)
      if(!get&&path==='/api/company'){
        const next=settings(b)
        const changedAI=next.ai!==company().ai
        ensure(next.currency===company().currency||!db.prepare("SELECT 1 FROM records WHERE kind IN ('deals','leads','products','campaigns','quotes','purchases') LIMIT 1").get(),'Currency is fixed after monetary records are created.',409)
        tx(()=>{db.prepare('UPDATE company SET body=? WHERE id=1').run(JSON.stringify(next));audit(user.id,'Updated company settings')})
        if(changedAI)agent.invalidate()
        return respond({ok:true})
      }
      if(!get&&path==='/api/invite'){
        const key=token(),expiry=Date.now()+86400000
        tx(()=>{
          if(b.id){
            ensure(b.id!==user.id&&db.prepare("UPDATE members SET invite=?,expires=? WHERE id=? AND active=1 AND role='employee'").run(digest(key),expiry,b.id).changes===1,'Choose an active employee.')
          }else{
            const email=address(b.email)
            ensure(!db.prepare('SELECT id FROM members WHERE email=?').get(email),'This address already has a seat. Use a new link.',409)
            db.prepare("INSERT INTO members(id,full_name,email,department,role,invite,expires) VALUES(?,?,?,?,'employee',?,?)")
              .run(randomUUID(),string(b.name,80),email,string(b.department||'Sales',60),digest(key),expiry)
          }
          audit(user.id,b.id?'Issued new employee link':'Invited employee')
        })
        return respond({link:origin+'/#join='+key})
      }
      if(!get&&path==='/api/member'){
        ensure(b.id!==user.id&&typeof b.active==='boolean')
        tx(()=>{
          ensure(db.prepare("UPDATE members SET active=?,invite=NULL,expires=NULL WHERE id=? AND role='employee'").run(Number(b.active),b.id).changes===1)
          db.prepare('DELETE FROM sessions WHERE user=?').run(b.id)
          if(!b.active)db.prepare('UPDATE devices SET revoked=1 WHERE user=?').run(b.id)
          audit(user.id,b.active?'Restored employee access':'Disabled employee access')
        })
        return respond({ok:true})
      }
      return respond({error:'Unknown endpoint.'},404)
    }catch(err){
      if(!err.status)console.error('CRM request failed:',err.code||err.name)
      respond({error:err.status?err.message:'Request failed. Check the company server.'},err.status||500)
    }
  }
  const server=tls?createSecureServer({...tls,minVersion:'TLSv1.3'},handler):createServer(handler)
  server.on('close',()=>{agent.close();db.close()})
  return {server,setupCode}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  process.env.NEX_PROTECT||=process.platform==='win32'?'1':'file'
  const port=Number(process.env.PORT||4313)
  const origin=process.env.NEX_ORIGIN||'http://127.0.0.1:'+port
  const tls=process.env.NEX_CERT||process.env.NEX_KEY?{cert:readFileSync(process.env.NEX_CERT),key:readFileSync(process.env.NEX_KEY)}:null
  if(tls&&!origin.startsWith('https://'))throw Error('Set an HTTPS company origin for TLS.')
  if(!origin.startsWith('https://')&&process.env.NEX_BIND&&!['127.0.0.1','localhost'].includes(process.env.NEX_BIND))throw Error('Use an HTTPS company origin for shared access.')
  const {server,setupCode}=createCRM({origin,tls})
  server.listen(port,process.env.NEX_BIND||'127.0.0.1',()=>{
    console.log('Nex CRM · '+origin)
    if(setupCode)console.log('Private first-run link for the administrator (keep secret): '+origin+'/#setup='+setupCode)
  })
}
