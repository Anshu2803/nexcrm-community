import {randomBytes,createHash} from 'node:crypto'
import {ensure} from '../lib/business.js'
import {limitResponse} from './mcp.mjs'

const random=()=>randomBytes(32).toString('base64url')
export function googleAuth({origin,clientId,clientSecret,request}){
  const redirect=origin+'/agent'
  const enabled=!!(clientId&&clientSecret)
  const pending=new Map()
  function start(session,source,uid){
    ensure(enabled,'The host needs a Google OAuth client.',409)
    const state=random(),verifier=random()
    for(const [id,p] of pending)if(p.expires<Date.now())pending.delete(id)
    pending.set(session,{uid,state,verifier,source,expires:Date.now()+600000})
    const params=new URLSearchParams({client_id:clientId,redirect_uri:redirect,scope:source.scope,
      response_type:'code',access_type:'offline',prompt:'consent',state,
      code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'})
    return {url:'https://accounts.google.com/o/oauth2/v2/auth?'+params}
  }
  async function exchange(fields,source){
    let result
    try{
      const response=await request('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',
        signal:AbortSignal.timeout(12000),body:new URLSearchParams({...fields,client_id:clientId,client_secret:clientSecret})})
      if(response.ok)result=await limitResponse(response,65536).json()
      else await response.body?.cancel()
    }catch{}
    ensure(typeof result?.access_token==='string'&&result.access_token&&Number(result.expires_in)>0&&
      (!result.scope||result.scope.split(' ').includes(source.scope)),'Google authorization failed. Reconnect with the requested read permission.',422)
    return {access:result.access_token,refresh:result.refresh_token||fields.refresh_token,
      expires:Date.now()+1000*Number(result.expires_in),clientId}
  }
  async function finish(session,state,code){
    const flow=pending.get(session)
    ensure(flow&&flow.state===state&&flow.expires>Date.now(),'Connection expired. Start again in this browser.',403)
    pending.delete(session)
    const tokens=await exchange({grant_type:'authorization_code',redirect_uri:redirect,code,code_verifier:flow.verifier},flow.source)
    return {source:flow.source,tokens}
  }
  async function refresh(source,tokens){
    ensure(enabled&&tokens.clientId===clientId&&tokens.refresh,'Reconnect '+source.name+' to renew access.',409)
    return exchange({grant_type:'refresh_token',refresh_token:tokens.refresh},source)
  }
  function invalidate(uid){
    for(const [session,flow] of pending)if(!uid||flow.uid===uid)pending.delete(session)
  }
  return {enabled,redirect,start,finish,refresh,invalidate,cancel:session=>pending.delete(session)}
}
