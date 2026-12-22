import {DatabaseSync,backup} from 'node:sqlite'
import {join,resolve} from 'node:path'
import {existsSync,chmodSync} from 'node:fs'
import {directory} from './storage.mjs'
const source=join(directory,'company.sqlite')
const target=resolve(process.argv[2]||join(directory,'backup-'+Date.now()+'.sqlite'))
if(!existsSync(source)||existsSync(target))throw Error('Check the source and choose a new backup path.')
const db=new DatabaseSync(source,{readOnly:true})
try {await backup(db,target)} finally {db.close()}
chmodSync(target,0o600)
const copy=new DatabaseSync(target)
if(copy.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='agent_settings'").get()){
  copy.exec('PRAGMA secure_delete=ON;DELETE FROM agent_settings;VACUUM')
}
if(copy.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='devices'").get())copy.exec('DELETE FROM devices;DELETE FROM receipts')
copy.exec('DELETE FROM presence;DELETE FROM sessions;UPDATE members SET invite=NULL,expires=NULL;PRAGMA wal_checkpoint(TRUNCATE)')
if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Backup verification failed.')
copy.close()
console.log('Verified local snapshot:',target,'Keep the host record key. Use Sync & backup for portable recovery.')
