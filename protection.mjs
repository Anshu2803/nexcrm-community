import {createCipheriv,createDecipheriv,randomBytes,scryptSync} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {homedir} from 'node:os'

function seal(bytes,key,context){
  const nonce=randomBytes(12)
  const enc=createCipheriv('aes-256-gcm',key,nonce)
  enc.setAAD(Buffer.from(context))
  const encrypted=Buffer.concat([enc.update(bytes),enc.final()])
  return Buffer.concat([nonce,enc.getAuthTag(),encrypted]).toString('base64')
}
function unseal(value,key,context){
  const bytes=Buffer.from(value,'base64')
  const dec=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12))
  dec.setAAD(Buffer.from(context))
  dec.setAuthTag(bytes.subarray(12,28))
  return Buffer.concat([dec.update(bytes.subarray(28)),dec.final()])
}
function dpapi(dir){
  const file=join(dir,'records.dpapi')
  const exe=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const invoke=(mode,input)=>execFileSync(exe,['-NoProfile','-NonInteractive','-Command',
    '$ErrorActionPreference="Stop"; Add-Type -AssemblyName System.Security; $bytes=[Convert]::FromBase64String([Console]::ReadLine()); [Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::'+mode+'($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))'],
    {input:input+'\n',windowsHide:true,encoding:'utf8',timeout:12000}).trim()
  if(!existsSync(file))writeFileSync(file,invoke('Protect',randomBytes(32).toString('base64')),{flag:'wx',mode:0o600})
  return Buffer.from(invoke('Unprotect',readFileSync(file,'utf8')),'base64')
}
// Encrypt customer payloads, document bodies and audit detail. SQLite schema and login metadata remain separate.
function fileKey(){
  const file=join(homedir(),'.nex-crm-1.3.key')
  if(!existsSync(file))writeFileSync(file,randomBytes(32),{flag:'wx',mode:0o600})
  return readFileSync(file)
}
export function protection(dir){
  const key=process.env.NEX_RECORD_KEY?Buffer.from(process.env.NEX_RECORD_KEY,'base64'):
    (process.env.NEX_PROTECT==='1'||existsSync(join(dir,'records.dpapi')))?dpapi(dir):
    process.env.NEX_PROTECT==='file'?fileKey():null
  if(key&&key.length!==32)throw Error('A 32-byte record key is required.')
  return {
    enabled:!!key,
    encode:(v,context)=>key?'enc1.'+seal(Buffer.from(v),key,context):v,
    decode:(v,context)=>v.startsWith('enc1.')?unseal(v.slice(5),key,context).toString('utf8'):v
  }
}
const backupKey=(pass,salt)=>scryptSync(pass,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024})
export function archive(data,password){
  if(typeof password!=='string'||password.length<14||password.length>256)throw Error('Use a backup passphrase of 14 to 256 characters.')
  const salt=randomBytes(16)
  return JSON.stringify({format:'nex-1.3',salt:salt.toString('base64'),body:seal(JSON.stringify(data),backupKey(password,salt),'nex-1.3')})
}
export function unarchive(text,password){
  const {format,salt,body}=JSON.parse(text)
  if(format!=='nex-1.3')throw Error('Unknown backup format.')
  return JSON.parse(unseal(body,backupKey(password,Buffer.from(salt,'base64')),format))
}
