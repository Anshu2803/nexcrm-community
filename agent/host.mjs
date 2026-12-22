import {randomUUID} from 'node:crypto'
import {ensure,string} from '../lib/business.js'
import {crmReport,remoteSearch,sources} from './mcp.mjs'
import {providers,generate,evidence,catalog} from './providers.mjs'
import {googleAuth} from './google.mjs'
import {researchTurn} from './research.mjs'

const secret=value=>{
  const key=string(value,4096)
  ensure(/^[!-~]+$/.test(key),'Enter a valid key without spaces.')
  return key
}
export function createAgent({store,origin,request=fetch,ollama,config}){
  const {db,vault,audit,snapshot,company}=store
  const models=providers(ollama,config.NEX_LLM_BASE_URL)
  const connectors=sources(config.NEX_MCP_SERVERS)
  const google=googleAuth({origin,request,clientId:config.NEX_GOOGLE_CLIENT_ID,clientSecret:config.NEX_GOOGLE_CLIENT_SECRET})
  const pending=new Map(),active=new Map(),chats=new Map()
  const get=(user,name)=>{
    const row=db.prepare('SELECT body FROM agent_settings WHERE user=? AND name=?').get(user,name)
    return row?JSON.parse(vault.decode(row.body,'agent:'+user+':'+name)):null
  }
  function put(user,name,value){
    if(!value)return db.prepare('DELETE FROM agent_settings WHERE user=? AND name=?').run(user,name)
    ensure(vault.enabled||name==='external','Enable host record encryption before saving credentials.',409)
    db.prepare('INSERT OR REPLACE INTO agent_settings VALUES(?,?,?)')
      .run(user,name,vault.encode(JSON.stringify(value),'agent:'+user+':'+name))
  }
  const allowExternal=()=>!!get(db.prepare("SELECT id FROM members WHERE role='admin'").get().id,'external')
  const modelProfile=(user,p)=>{
    const saved=get(user,'model/'+p.id)
    return saved&&saved.url===p.url?saved:{model:p.model}
  }
  const connection=(user,s)=>{
    const saved=get(user,'source/'+s.id)
    if(saved?.url===s.url&&saved.tool===s.tool&&(!s.google||saved.clientId===config.NEX_GOOGLE_CLIENT_ID))return saved
  }
  const saveSource=(user,s,value)=>put(user,'source/'+s.id,value&&{...value,url:s.url,tool:s.tool})
  function describe(user){
    return {external:allowExternal(),protected:vault.enabled,ai:company().ai,redirect:google.redirect,
      preferred:get(user.id,'preferred'),brave:!!get(user.id,'brave'),
      providers:models.map(p=>{
        const profile=modelProfile(user.id,p)
        return {id:p.id,name:p.name,model:profile.model,requiresKey:!!p.key,hasKey:!!profile.key,
          destination:p.url?new URL(p.url).host:'',external:!!p.external}
      }),
      connectors:connectors.map(s=>({id:s.id,name:s.name,hint:s.hint,tool:s.tool,google:!!s.google,
        destination:new URL(s.url).host,configured:!s.google||google.enabled,connected:!!connection(user.id,s)}))}
  }
  function clear(session){
    pending.delete(session)
    chats.delete(session)
    google.cancel(session)
  }
  // A single account can be signed in on multiple devices. Policy changes
  // invalidate all grants in progress, credential changes only this account.
  function invalidate(uid){
    for(const [session,item] of chats)if(!uid||item.uid===uid)chats.delete(session)
    for(const [session,item] of pending)if(!uid||item.uid===uid)pending.delete(session)
    for(const [user,operation] of active)if(!uid||user===uid)operation.cancelled=true
    google.invalidate(uid)
  }
  const expire=setInterval(()=>{
    for(const cache of [pending,chats])for(const [key,p] of cache)if(p.until<=Date.now())cache.delete(key)
  },60000)
  expire.unref()
  async function handle(user,session,action,b){
    const uid=user.id
    const operation={cancelled:false}
    const check=()=>{
      ensure(!operation.cancelled,'Agent settings changed. Review the sources again.',409)
      const current=db.prepare('SELECT m.id,m.profile,m.manager FROM sessions s JOIN members m ON m.id=s.user JOIN presence p ON p.digest=s.digest WHERE s.digest=? AND s.expires>? AND p.seen>? AND m.active=1')
        .get(session,Date.now(),Date.now()-900000)
      ensure(current?.id===uid&&current.profile===user.profile&&current.manager===user.manager,'Sign in again to refresh agent access.',401)
    }
    const external=()=>ensure(allowExternal()&&company().ai,'External AI and MCP connections are disabled by the administrator.',403)
    const protectedHost=()=>ensure(vault.enabled,'Start with the protected launcher to store credentials.',409)
    if(action==='settings')return describe(user)
    if(action==='policy'){
      ensure(user.role==='admin','Administrator access required.',403)
      ensure(typeof b.enabled==='boolean')
      put(uid,'external',b.enabled)
      invalidate()
      audit(uid,b.enabled?'Allowed external agent connections':'Disabled external agent connections')
      return describe(user)
    }
    const p=models.find(item=>item.id===b.provider)
    const s=connectors.find(item=>item.id===b.connector)
    if(action==='catalog'){
      ensure(p&&company().ai,'Model lookup is disabled.',403)
      if(p.external)external()
      const ids=await catalog(p,request)
      check()
      return {ids}
    }
    if(action==='brave'){
      if(b.remove===true)put(uid,'brave',null)
      else{external();protectedHost();put(uid,'brave',secret(b.key))}
      invalidate(uid)
      audit(uid,b.remove?'Removed Brave Search key':'Updated Brave Search key')
      return describe(user)
    }
    if(action==='provider'){
      ensure(p&&p.id!=='builtin','Unknown model provider.')
      if(b.remove===true){
        put(uid,'model/'+p.id,null)
        if(get(uid,'preferred')===p.id)put(uid,'preferred',null)
      }
      else{
        if(p.external)external()
        protectedHost()
        const model=string(b.model,160)
        ensure(/^[a-zA-Z0-9][a-zA-Z0-9_.:/@+-]*$/.test(model),'Enter a valid model ID.')
        const key=p.id==='ollama'?undefined:b.key?secret(b.key):modelProfile(uid,p).key
        ensure(!p.key||key,'An API key is required.')
        put(uid,'model/'+p.id,{url:p.url,model,key})
        put(uid,'preferred',p.id)
      }
      invalidate(uid)
      audit(uid,'Updated agent provider · '+p.id)
      return describe(user)
    }
    if(action==='disconnect'){
      ensure(s,'Unknown connector.')
      invalidate(uid)
      saveSource(uid,s,null)
      audit(uid,'Removed MCP connection · '+s.id)
      return describe(user)
    }
    if(action==='connect'){
      ensure(s,'Unknown connector.')
      external();protectedHost()
      if(s.google)return google.start(session,s,uid)
      invalidate(uid)
      saveSource(uid,s,{access:b.token?secret(b.token):''})
      audit(uid,'Added MCP connection · '+s.id)
      return describe(user)
    }
    ensure(['authorize','prepare','answer','chat','clear-chat'].includes(action),'Unknown agent request.',404)
    ensure(!active.has(uid),'Wait for your current request to finish.',429)
    active.set(uid,operation)
    try{
      if(action==='clear-chat'){
        if(chats.get(session)?.id===b.thread)chats.delete(session)
        return {ok:true}
      }
      if(action==='chat'){
        external();protectedHost()
        ensure(p&&p.id!=='builtin','Choose a model for lead chat.')
        const profile=modelProfile(uid,p)
        ensure(profile.model&&(!p.key||profile.key),'Save this provider in Providers first.',409)
        const question=string(b.question,1200)
        const previous=b.thread?chats.get(session):null
        if(b.thread)ensure(previous&&previous.uid===uid&&previous.id===b.thread&&previous.provider===p.id&&
          previous.model===profile.model&&previous.until>Date.now(),'This chat expired or changed. Start a new search.',409)
        ensure(b.approved===true&&b.mode===(previous?'followup':'web'),'Confirm the chat destination and search mode.')
        const guardedRequest=(...args)=>{check();external();return request(...args)}
        const result=await researchTurn({question,provider:p,profile,previous,request:guardedRequest,braveKey:get(uid,'brave')})
        check();external()
        chats.set(session,{uid,id:result.id,provider:p.id,model:profile.model,sources:result.sources,turns:result.turns,until:Date.now()+900000})
        audit(uid,(previous?'Lead chat follow-up · ':'Web lead search · ')+p.id)
        return {thread:result.id,answer:result.answer,sources:result.sources}
      }
      if(action==='authorize'){
        external();protectedHost()
        const {source,tokens}=await google.finish(session,string(b.state,160),string(b.code,4096))
        check();external()
        invalidate(uid)
        saveSource(uid,source,tokens)
        audit(uid,'Connected MCP · '+source.id)
        return describe(user)
      }
      if(action==='prepare'){
        pending.delete(session)
        ensure(p,'Choose an available provider.')
        ensure(p.id==='builtin'||company().ai,'AI models are disabled.',403)
        if(p.external)external()
        const profile=modelProfile(uid,p)
        ensure(p.id==='builtin'||profile.model&&(!p.key||profile.key),'Configure the model in Providers first.')
        const input={question:string(b.question,1200),query:string(b.query??'',120,false),scope:b.scope||'auto'}
        ensure(['auto','search','priorities','pipeline','overview'].includes(input.scope),'Unknown CRM tool.')
        const report=await crmReport(snapshot(user),input)
        const crm=JSON.stringify(report)
        if(b.connector){
          check();external()
          ensure(s&&b.searchApproved===true,'Choose and approve the connector search.')
          const term=string(b.term,240)
          let credentials=connection(uid,s)
          ensure(credentials,'Connect '+s.name+' first.',409)
          if(s.google&&credentials.expires<Date.now()+60000){
            const fresh=await google.refresh(s,credentials)
            check();external()
            ensure(connection(uid,s)?.access===credentials.access,'The connection changed. Start again.',409)
            saveSource(uid,s,fresh)
            credentials=fresh
          }
          report.connector=await remoteSearch(s,credentials.access,term,request,()=>{check();external()})
          check();external()
          ensure(connection(uid,s)?.access===credentials.access,'The connection changed. Start again.',409)
          report.tools.push(s.tool)
          audit(uid,'Searched MCP · '+s.id)
        }
        check()
        if(p.id==='builtin')return {report}
        const id=randomUUID()
        pending.set(session,{id,uid,until:Date.now()+300000,input,crm,report,p,s,model:profile.model})
        return {id,report,model:profile.model,destination:new URL(p.url).host}
      }
      const item=pending.get(session)
      ensure(item&&b.id===item.id&&item.until>Date.now()&&b.approved===true,'Review the sources again before sending.',409)
      pending.delete(session)
      const provider=item.p,profile=modelProfile(uid,provider)
      const recheck=()=>{
        check()
        ensure(company().ai,'AI models are disabled.',403)
        if(provider.external||item.s)external()
        if(item.s)ensure(connection(uid,item.s),'The connection changed. Start again.',409)
        ensure(profile.model===item.model&&(!provider.key||profile.key),'The provider changed. Start again.',409)
      }
      recheck()
      const current=await crmReport(snapshot(user),item.input)
      recheck()
      ensure(JSON.stringify(current)===item.crm,'The CRM records changed. Review the updated sources first.',409)
      audit(uid,'Requested agent analysis · '+provider.id)
      const answer=await generate(provider,profile,evidence(item.input.question,item.report),request)
      recheck()
      return {answer}
    }finally{active.delete(uid)}
  }
  return {handle,clear,invalidate,close(){clearInterval(expire);invalidate()}}
}
