import {archive,unarchive} from './protection.mjs'
import {storage} from './storage.mjs'
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

// Portable, passphrase protected. Sessions, offline seats and invitations never travel.
export function createBackup(store,password){
  const {db,vault}=store
  const rows=table=>db.prepare('SELECT * FROM '+table).all()
  const data=store.tx(()=>({
    company:store.company(),
    members:rows('members').map(r=>({...r,invite:null,expires:null})),
    records:rows('records').map(r=>({...r,body:vault.decode(r.body,r.kind+':'+r.id)})),
    audit:rows('audit').map(r=>({...r,action:vault.decode(r.action,'audit')})),
    history:rows('history').map(r=>({...r,detail:vault.decode(r.detail,'history:'+r.record)})),
    documents:rows('documents').map(r=>({...r,body:vault.decode(r.body,'file:'+r.id)}))
  }))
  return archive(data,password)
}

export function restore(text,password,dir){
  if(!dir||existsSync(join(dir,'company.sqlite')))throw Error('Choose a new directory. Restore never replaces a database.')
  const data=unarchive(text,password)
  if(!data.company||!data.members.some(p=>p.role==='admin'))throw Error('Incomplete backup.')
  const {db,tx,vault}=storage(dir)
  try{
    tx(()=>{
      db.prepare('INSERT INTO company VALUES(1,?)').run(JSON.stringify(data.company))
      for(const p of data.members)db.prepare('INSERT INTO members(id,full_name,email,password,role,department,active,profile,manager) VALUES(?,?,?,?,?,?,?,?,?)')
        .run(p.id,p.full_name,p.email,p.password,p.role,p.department,p.active,p.profile,p.manager)
      for(const r of data.records)db.prepare('INSERT INTO records VALUES(?,?,?)').run(r.id,r.kind,vault.encode(r.body,r.kind+':'+r.id))
      for(const r of data.audit)db.prepare('INSERT INTO audit VALUES(?,?,?,?)').run(r.id,r.actor,vault.encode(r.action,'audit'),r.at)
      for(const r of data.history)db.prepare('INSERT INTO history VALUES(?,?,?,?,?,?,?)').run(r.id,r.actor,r.device,r.kind,r.record,r.at,vault.encode(r.detail,'history:'+r.record))
      for(const r of data.documents)db.prepare('INSERT INTO documents VALUES(?,?,?,?,?,?,?,?,?)')
        .run(r.id,r.parent,r.kind,r.name,r.revision,r.owner,r.created,r.size,vault.encode(r.body,'file:'+r.id))
      if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Restore verification failed.')
    })
    return data.records.length
  }finally{db.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  process.env.NEX_PROTECT||=process.platform==='win32'?'1':'file'
  const [, ,file,dir]=process.argv
  if(!file||!dir||!process.env.NEX_BACKUP_PASSPHRASE)throw Error('Set NEX_BACKUP_PASSPHRASE and supply a backup file and new target directory.')
  console.log('Restored',restore(readFileSync(file,'utf8'),process.env.NEX_BACKUP_PASSPHRASE,dir),'business records.')
}
