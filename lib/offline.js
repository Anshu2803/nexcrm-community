import {mutate,ensure} from './business.js'

const epoch=72*60*60*1000
const bytes=s=>new TextEncoder().encode(s)
const uuid=()=>crypto.randomUUID()
export async function derive(passphrase,salt){
  const password=await crypto.subtle.importKey('raw',bytes(passphrase),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},password,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function seal(value,key,enrollment){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const blob=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes(enrollment.id)},key,bytes(JSON.stringify(value)))
  return {...enrollment,iv,blob,revision:uuid()}
}
export async function openVault(row,key){
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv,additionalData:bytes(row.id)},key,row.blob)
  return JSON.parse(new TextDecoder().decode(plain))
}

// Compare revisions in one IndexedDB transaction. A second window cannot replace an unseen queue.
export function localStore(indexed){
  let connection
  function connect(){
    if(!connection)connection=new Promise((ok,fail)=>{
      const request=(indexed||globalThis.indexedDB).open('nex-private-workspace',1)
      request.onupgradeneeded=()=>request.result.createObjectStore('vault')
      request.onsuccess=()=>ok(request.result)
      request.onerror=()=>fail(request.error)
    })
    return connection
  }
  async function access(write,revision,next){
    const db=await connect()
    return new Promise((ok,fail)=>{
      const tx=db.transaction('vault',write?'readwrite':'readonly')
      const store=tx.objectStore('vault'),read=store.get('active')
      tx.oncomplete=()=>ok(write?next:read.result)
      tx.onabort=()=>fail(tx.error||new Error('Offline data changed in another window. Close this window and reopen the app.'))
      read.onsuccess=()=>{
        if(!write)return
        if(read.result?.revision!==revision){tx.abort();return}
        if(next)store.put(next,'active')
        else store.delete('active')
      }
    })
  }
  return {read:()=>access(false),replace:(revision,next)=>access(true,revision,next)}
}
const editable=['messages','organizations','contacts','leads','deals','tasks','meetings','crm_cases','crm_case_messages','crm_touchpoints']
function project(state,change){
  const self=state.profiles.find(p=>p.id===state.actor)
  return mutate(state,self,state.company,state.profiles,change,new Date(change.when))
}
export function prepareChange(data,input){
  const change={...input,operation:uuid(),actor:data.actor,when:Date.now()}
  const result=project(data,change)
  if(change.id){
    // Forms submit every control, including stale copies of fields the user never touched.
    // Compare normalized rows (dates, empty links, numbers) but keep the original input format.
    const {table,id,body}=change
    const before=data[table].find(r=>r.id===id)
    const after=result.data[table].find(r=>r.id===id)
    const changed=k=>after[k]!==before[k]
    change.body=Object.fromEntries(Object.entries(body).filter(([k,value])=>{
      if(table==='contacts'&&(k==='organization_id'||k==='company'))
        return changed('organization_id')||changed('company')
      if(table==='deals'&&(k==='phase'||k==='status'))return changed('phase')||changed('status')
      if(['confirm_repeat','dismiss','check_in'].includes(k))return value===true
      return changed(k)
    }))
  }
  // Reuse provisional IDs on the server, including linked accounts and automatically created tasks.
  change.keys=Object.fromEntries(result.changes.filter(c=>c.row.version===1).map(c=>[c.name,c.row.id]))
  return {change,result}
}
export function createSync(api,disk=localStore(),clock=Date.now){
  let row,key,cache,serverState,blocked,started=false,busy=Promise.resolve(),locked=false
  let status={mode:'Loading',data:null,count:0}
  const listeners=new Set()
  function emit(patch){
    status={...status,...patch,enrolled:!!row,unlocked:!!key,count:cache?.queue.length||0,
      conflict:blocked,deviceId:row?.id,last:cache?.last}
    for(const listener of listeners)listener()
  }
  function serialize(fn){
    const result=busy.then(fn,fn)
    busy=result.catch(()=>{})
    return result
  }
  function clear(){
    key=undefined;cache=undefined;blocked=undefined;serverState=undefined
  }
  async function persist(next){
    const encrypted=await seal(next,key,{id:row.id,secret:row.secret,salt:row.salt})
    await disk.replace(row.revision,encrypted)
    row=encrypted
    cache=next
  }
  function lock(message='',needLogin=false){
    clear()
    locked=true
    emit({mode:'Locked',data:{},message,needLogin})
  }
  async function erase(){
    if(row)await disk.replace(row.revision,undefined)
    row=undefined
    lock('Offline access ended. The local workspace was removed.',true)
  }
  function lease(){
    return cache&&clock()-cache.last<epoch&&clock()>=cache.last-60000
  }
  async function initialize(){
    if(started)return
    try{row=await disk.read()}catch{emit({storageError:true})}
    started=true
  }
  async function refresh(){
    await initialize()
    try{
      if(row){
        const check=await api('device-check',{secret:row.secret})
        if(!check.valid){await erase();return}
        if(!check.signedIn){
          lock('Sign in to your offline account to resume sync.',true)
          const active=await api('state')
          if(active.actor){locked=false;emit({mode:'Online only',data:active,needLogin:false,message:'This browser has another account’s locked workspace. Use a separate browser profile.'})}
          return
        }
        if(!key){locked=true;emit({mode:'Locked',data:{},needLogin:false});return}
        while(cache.queue.length){
          const change=cache.queue[0]
          try{
            ensure(!change.needsReview,'An earlier edit to this record was discarded. Compare this edit with the current record before applying it.',409)
            await api('sync',{secret:row.secret,change})
          }
          catch(err){
            if(err.status===401){lock('Sign in again to resume sync.',true);return}
            if(!err.status||err.status>=500||err.status===429)throw err
            serverState=await api('state')
            if(serverState.actor!==cache.data.actor){lock('Sign in to the original workspace.',true);return}
            const current=serverState[change.table]?.find(r=>r.id===change.id)
            blocked={change,current,reason:err.message,duplicate:err.message.startsWith('Possible duplicate')}
            emit({data:cache.data,mode:'Review changes',message:'A change needs review before the queue can continue.'})
            return
          }
          await persist({...cache,queue:cache.queue.slice(1)})
          blocked=undefined
        }
      }
      const state=await api('state')
      if(key){
        if(state.actor!==cache.data.actor){lock('Sign in again to continue.',true);return}
        if(JSON.stringify(cache.data)!==JSON.stringify(state)||clock()-cache.last>300000)
          await persist({data:state,queue:[],last:clock()})
        else cache.data=state
      }
      locked=false
      emit({mode:'Online',data:state,message:'',needLogin:false})
    }catch(err){
      if(err.status===401){lock('Sign in again.',true);return}
      if(key&&!lease()){lock('Reconnect to renew offline access.');return}
      if(!err.network){emit({message:err.message,mode:'Sync error'});return}
      if(key&&lease())emit({mode:'Offline',message:'Changes stay on this device until you reconnect.',data:cache.data})
      else if(row)lock(key?'Reconnect to renew offline access.':'Enter your device passphrase to work offline.')
      else emit({mode:'Disconnected',message:'Cannot reach the company server. Reconnect to load or save records.',data:status.data||{}})
    }
  }
  async function enable(passphrase,label){
    ensure(!row&&status.mode==='Online'&&status.data.actor,'Sign in online before enabling this device.')
    ensure(passphrase.length>=12&&passphrase.length<=256,'Use 12 to 256 characters.')
    const salt=crypto.getRandomValues(new Uint8Array(16))
    const derived=await derive(passphrase,salt)
    const enrollment=await api('enroll',{label})
    const value={data:status.data,queue:[],last:clock()}
    const encrypted=await seal(value,derived,{...enrollment,salt})
    await disk.replace(undefined,encrypted)
    row=encrypted
    const check=await disk.read()
    ensure(check?.revision===row.revision,'Could not verify the device copy. Reload before leaving the network.')
    await openVault(check,derived)
    key=derived;cache=value
    emit({message:''})
  }
  async function unlock(passphrase){
    await initialize()
    row=await disk.read()
    ensure(row,'No offline workspace on this browser.')
    const derived=await derive(passphrase,row.salt)
    let value
    try{value=await openVault(row,derived)}catch{throw Error('Incorrect device passphrase or unreadable offline copy.')}
    key=derived;cache=value;locked=false
    await refresh()
  }
  async function write(change){
    ensure(status.data?.actor&&!locked,'Unlock this workspace first.')
    ensure(!blocked,'Resolve the pending change under Sync before editing.')
    if(!key||!editable.includes(change.table)){
      ensure(!cache?.queue.length&&!['Offline','Disconnected'].includes(status.mode),'Reconnect and sync before using this action.')
      const {id}=await api('record',{...change,actor:status.data.actor,operation:uuid()})
      await refresh()
      return id
    }
    ensure(lease(),'Reconnect to renew offline access.')
    const {result,change:op}=prepareChange(cache.data,change)
    // Saving an imported company also confirms its grouping, even if its name stays the same.
    if(op.id&&!Object.keys(op.body).length&&op.table!=='organizations')return op.id
    await persist({...cache,data:result.data,queue:[...cache.queue,op]})
    emit({data:cache.data})
    if(status.mode!=='Offline')await refresh()
    return result.id
  }
  async function resolve(action,reviewed){
    ensure(blocked&&serverState,'Refresh the conflict before continuing.')
    const {change,current,duplicate}=blocked
    // A reconnect or background refresh can finish while the user is deciding.
    ensure(reviewed?.change.operation===change.operation&&reviewed.current?.version===current?.version&&reviewed.duplicate===duplicate,
      'The record changed again. Review the latest values before continuing.')
    let queue=cache.queue.slice(1)
    if(action==='retry'){
      ensure(current||duplicate,'This change cannot be retried.')
      const body=duplicate?{...change.body,confirm_repeat:true}:change.body
      const retry={...change,body,version:current?.version,operation:uuid()}
      delete retry.needsReview
      project(serverState,retry)
      queue.unshift(retry)
    }else{
      ensure(action==='skip','Choose how to resolve this change.')
      // A server edit and a discarded local edit can produce the same version number.
      // Persist the review requirement with the queue so reopening cannot bypass it.
      if(change.id)queue=queue.map(op=>op.table===change.table&&op.id===change.id?{...op,needsReview:true}:op)
    }
    // Rebase remaining edits on the latest authorized state. Never rewrite their versions silently.
    let data=serverState
    for(const op of queue){
      if(op.needsReview)break
      try{data=project(data,op).data}catch{break}
    }
    await persist({...cache,queue,data})
    blocked=undefined;emit({data})
    await refresh()
  }
  return {
    get:()=>status,subscribe:f=>{listeners.add(f);return ()=>listeners.delete(f)},
    refresh:()=>serialize(refresh),write:c=>serialize(()=>write(c)),enable:(p,l)=>serialize(()=>enable(p,l)),
    unlock:p=>serialize(()=>unlock(p)),resolve:(action,reviewed=blocked)=>serialize(()=>resolve(action,reviewed)),
    lock:()=>serialize(async()=>{lock('Workspace locked.',true);try{await api('logout',{})}catch{} }),
    forget:()=>serialize(erase)
  }
}
