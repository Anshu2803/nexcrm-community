import {randomBytes,randomUUID,createHash} from 'node:crypto'
import {ensure,string} from './lib/business.js'
import {createBackup} from './recovery.mjs'

const digest=v=>createHash('sha256').update(string(v,100)).digest('hex')
const attachmentTypes=['contacts','organizations','deals','leads','crm_cases','quotes','orders','invoices','products','campaigns']
export function teamRequest(store,user,path,b){
  const {db,tx,snapshot,audit,apply,vault}=store
  const admin=user?.role==='admin'
  const device=()=>db.prepare('SELECT d.* FROM devices d JOIN members m ON d.user=m.id WHERE d.secret=? AND m.active=1 AND d.revoked=0').get(digest(b.secret))
  if(path==='/api/device-check'){
    const d=device()
    return {valid:!!d,signedIn:!!d&&d.user===user?.id}
  }
  ensure(user,'Sign in to continue.',401)
  switch(path){
    case '/api/enroll':{
      const secret=randomBytes(32).toString('base64url'),id=randomUUID()
      db.prepare('INSERT INTO devices(id,user,label,secret,created) VALUES(?,?,?,?,?)')
        .run(id,user.id,string(b.label,70),digest(secret),new Date().toISOString())
      audit(user.id,'Enabled offline access')
      return {id,secret}
    }
    case '/api/revoke':{
      tx(()=>{
        const d=db.prepare('SELECT * FROM devices WHERE id=?').get(string(b.id,60))
        ensure(d&&(admin||d.user===user.id),'Device unavailable.',404)
        db.prepare('UPDATE devices SET revoked=1 WHERE id=?').run(d.id)
        db.prepare('DELETE FROM sessions WHERE user=?').run(d.user)
        audit(user.id,'Revoked offline device '+d.label)
      })
      return {ok:true}
    }
    case '/api/sync':{
      const d=device()
      ensure(d&&d.user===user.id,'Offline access revoked.',403)
      ensure(b.change?.actor===user.id&&b.change.operation,'Incorrect workspace.',403)
      return {id:apply(user,b.change,d.id)}
    }
    case '/api/profile':{
      ensure(admin,'Administrator access required.',403)
      ensure(['rep','manager','support'].includes(b.profile),'Invalid role.')
      const id=string(b.id,60),manager=b.manager||null
      if(manager)ensure(manager!==id&&b.profile!=='manager'&&db.prepare("SELECT 1 FROM members WHERE id=? AND profile='manager' AND active=1").get(manager),'Select a different active manager.')
      const previous=db.prepare("SELECT manager,profile FROM members WHERE id=? AND role='employee'").get(id)
      ensure(previous,'Employee unavailable.',404)
      if(previous.profile===b.profile&&previous.manager===manager)return {ok:true}
      tx(()=>{
        ensure(db.prepare("UPDATE members SET profile=?,manager=? WHERE id=? AND role='employee'").run(b.profile,manager,id).changes===1)
        if(b.profile!=='manager')db.prepare('UPDATE members SET manager=NULL WHERE manager=?').run(id)
        // Changes to the reporting chain also invalidate cached manager access.
        db.prepare("UPDATE devices SET revoked=1 WHERE user IN (?,?)").run(id,previous.manager)
        db.prepare('DELETE FROM sessions WHERE user=?').run(id)
        audit(user.id,'Changed employee access to '+b.profile+' for '+id)
      })
      return {ok:true}
    }
    case '/api/backup':{
      ensure(admin,'Administrator access required.',403)
      ensure(typeof b.password==='string'&&b.password.length>=14&&b.password.length<=256,'Choose a backup passphrase of 14 to 256 characters.')
      const backup=createBackup(store,b.password)
      audit(user.id,'Created encrypted backup')
      return {backup}
    }
    case '/api/upload':{
      const data=snapshot(user)
      ensure(attachmentTypes.includes(b.kind)&&data[b.kind].some(r=>r.id===b.parent),'Record unavailable.',404)
      const name=string(b.name,150)
      ensure(/^[^\\/:*?"<>|\x00-\x1f]+\.(pdf|png|jpg|jpeg|txt)$/i.test(name),'Choose a PDF, PNG, JPG or text file.')
      ensure(typeof b.body==='string'&&Buffer.from(b.body,'base64').toString('base64')===b.body,'Invalid file.')
      const size=Buffer.byteLength(b.body,'base64')
      ensure(size>0&&size<=5*1024*1024,'Files must be between 1 byte and 5 MB.')
      return tx(()=>{
        const prev=db.prepare('SELECT owner,revision FROM documents WHERE parent=? AND kind=? AND name=? ORDER BY revision DESC LIMIT 1').get(b.parent,b.kind,name)
        ensure(!prev||admin||prev.owner===user.id,'Only the author or an administrator can revise this file.',403)
        const id=randomUUID()
        db.prepare('INSERT INTO documents VALUES(?,?,?,?,?,?,?,?,?)').run(id,b.parent,b.kind,name,(prev?.revision||0)+1,prev?.owner||user.id,new Date().toISOString(),size,vault.encode(b.body,'file:'+id))
        audit(user.id,'Uploaded document '+name)
        return {id}
      })
    }
    case '/api/download':{
      const d=snapshot(user).docs.find(d=>d.id===b.id)
      ensure(d,'File unavailable.',404)
      audit(user.id,'Downloaded document '+d.name+' v'+d.revision)
      return {name:d.name,body:vault.decode(db.prepare('SELECT body FROM documents WHERE id=?').get(d.id).body,'file:'+d.id)}
    }
    default:ensure(false,'Unknown action.',404)
  }
}
