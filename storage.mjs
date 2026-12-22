import {protection} from './protection.mjs'
import {migrateAccounts,organizationSummary} from './lib/accounts.js'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { mkdirSync } from 'node:fs'
import { empty, ensure, visible, mutate } from './lib/business.js'

export const directory=process.env.NEX_DATA_DIR||join(homedir(),'.nex-crm-1.3')
export function storage(dir=directory){
  mkdirSync(dir,{recursive:true,mode:0o700})
  const vault=protection(dir)
  const db=new DatabaseSync(join(dir,'company.sqlite'))
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY,user TEXT NOT NULL REFERENCES members(id), label TEXT NOT NULL, secret TEXT UNIQUE NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS receipts(actor TEXT, operation TEXT, record TEXT NOT NULL, PRIMARY KEY(actor,operation));
    CREATE TABLE IF NOT EXISTS documents(id TEXT PRIMARY KEY, parent TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, revision INTEGER NOT NULL, owner TEXT NOT NULL, created TEXT NOT NULL, size INTEGER NOT NULL, body TEXT NOT NULL, UNIQUE(parent,kind,name,revision));
    CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY, actor TEXT, device TEXT, kind TEXT, record TEXT, at TEXT, detail TEXT);
    CREATE TRIGGER IF NOT EXISTS history_no_update BEFORE UPDATE ON history BEGIN SELECT RAISE(ABORT,'History is read-only'); END;
    CREATE TRIGGER IF NOT EXISTS history_no_delete BEFORE DELETE ON history BEGIN SELECT RAISE(ABORT,'History is read-only'); END;
    CREATE TABLE IF NOT EXISTS company(id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS members(
      id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      role TEXT NOT NULL CHECK(role IN ('admin','employee')), password TEXT, active INTEGER NOT NULL DEFAULT 1,
      invite TEXT UNIQUE, expires INTEGER, department TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(
      digest TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS by_user ON sessions(user);
    CREATE TABLE IF NOT EXISTS agent_settings(user TEXT NOT NULL REFERENCES members(id), name TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(user,name));
    CREATE TRIGGER IF NOT EXISTS agent_reset AFTER UPDATE OF password,active ON members
      WHEN OLD.password IS NOT NEW.password OR NEW.active=0
      BEGIN DELETE FROM agent_settings WHERE user=NEW.id; END;
    CREATE TABLE IF NOT EXISTS presence(digest TEXT PRIMARY KEY REFERENCES sessions(digest) ON DELETE CASCADE, seen INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, kind TEXT NOT NULL, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, actor TEXT, action TEXT, at TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'Audit entries are read-only'); END;
    CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'Audit entries are read-only'); END;
  `)
  const cols=db.prepare('PRAGMA table_info(members)').all()
  if(!cols.some(c=>c.name==='profile'))db.exec("ALTER TABLE members ADD COLUMN profile TEXT DEFAULT 'rep';")
  if(!cols.some(c=>c.name==='manager'))db.exec("ALTER TABLE members ADD COLUMN manager TEXT;")
  function tx(work){
    db.exec('BEGIN IMMEDIATE')
    try{const value=work();db.exec('COMMIT');return value}
    catch(err){db.exec('ROLLBACK');throw err}
  }
  const company=()=>JSON.parse(db.prepare('SELECT body FROM company WHERE id=1').get()?.body||'null')
  function people(){
    return db.prepare('SELECT id,full_name,email,role,profile,manager,department,active,password IS NULL AS pending,expires FROM members ORDER BY full_name').all()
      .map(p=>({...p,active:!!p.active,pending:!!p.pending}))
  }
  function all(){
    const data=empty()
    for(const row of db.prepare('SELECT id,kind,body FROM records ORDER BY rowid DESC').iterate())data[row.kind].push(JSON.parse(vault.decode(row.body,row.kind+':'+row.id)))
    return organizationSummary(data)
  }
  function audit(actor,action){
    db.prepare('INSERT INTO audit(actor,action,at) VALUES(?,?,?)').run(actor,vault.encode(action,'audit'),new Date().toISOString())
  }
  function put(name,row,isNew=false){
    const body=vault.encode(JSON.stringify(row),name+':'+row.id)
    if(isNew)db.prepare('INSERT INTO records VALUES(?,?,?)').run(row.id,name,body)
    else db.prepare('INSERT INTO records VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body').run(row.id,name,body)
  }
  tx(()=>{
    const legacy=all()
    for(const [name,row] of migrateAccounts(legacy).records)put(name,row)
    if(vault.enabled){
      for(const r of db.prepare("SELECT * FROM records WHERE body NOT LIKE 'enc1.%'").all())put(r.kind,JSON.parse(r.body))
    }
  })
  function snapshot(user){
    const admin=user.role==='admin'
    const directory=people()
    const profiles=directory.filter(p=>admin||p.active&&!p.pending)
      .map(p=>admin||p.id===user.id?p:{id:p.id,full_name:p.full_name,role:p.role,department:p.department,active:p.active})
    const auditLog=admin?db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 60').all().map(r=>({...r,action:vault.decode(r.action,'audit')})):[]
    const data=visible({...all(),profiles:directory},user)
    const docs=db.prepare('SELECT id,parent,kind,name,revision,owner,created,size FROM documents ORDER BY rowid DESC').all()
      .filter(doc=>data[doc.kind]?.some(r=>r.id===doc.parent))
    const devices=db.prepare('SELECT id,user,label,revoked,created FROM devices WHERE user=? OR ? ORDER BY created DESC').all(user.id,Number(admin))
    return {...data,company:company(),actor:user.id,profiles,auditLog,docs,devices,protectedRecords:vault.enabled}
  }
  function apply(user,change,device=null){
    return tx(()=>{
      ensure(people().some(p=>p.active&&p.id===user.id),'Sign in again.',401)
      const op=change.operation
      if(op){
        ensure(typeof op==='string'&&/^[a-f0-9-]{36}$/.test(op)&&change.actor===user.id,'Wrong account for pending changes.',403)
        const ack=db.prepare('SELECT record FROM receipts WHERE actor=? AND operation=?').get(user.id,op)
        if(ack)return ack.record
      }
      const list=people().filter(p=>!p.pending)
      const before={...all(),profiles:list}
      const result=mutate(before,user,company(),list,change)
      for(const {name,row} of result.changes){
        const previous=before[name].find(r=>r.id===row.id)
        put(name,row,!previous)
        db.prepare('INSERT INTO history(actor,device,kind,record,at,detail) VALUES(?,?,?,?,?,?)')
          .run(user.id,device,name,row.id,row.updated_at,vault.encode(JSON.stringify({before:previous||null,after:row}),'history:'+row.id))
        audit(user.id,(row.version===1?'Created ':'Updated ')+name+' · '+(row.title||row.name||row.kind||'Reply').slice(0,80))
      }
      if(op)db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(user.id,op,result.id)
      return result.id
    })
  }
  return {db,tx,company,people,audit,snapshot,apply,vault}
}
