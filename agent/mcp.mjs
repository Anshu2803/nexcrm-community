import {Client,McpServer,InMemoryTransport,StreamableHTTPClientTransport,z} from '../dist/mcp-sdk.mjs'
import {overview,pipeline,priorities,searchRecords,plan} from '../lib/agent.js'
import {ensure} from '../lib/business.js'

const app={name:'nexcrm-agent',version:'1.4.1'}
const readOnly={readOnlyHint:true,destructiveHint:false,openWorldHint:false}
const noArgs=z.strictObject({})

// Every connection gets exactly one authorized snapshot. No shared tools or cross-user cache.
export function crmServer(data){
  const server=new McpServer({name:'nexcrm',version:app.version})
  function register(name,description,inputSchema,read){
    server.registerTool(name,{description,inputSchema,annotations:readOnly},async args=>{
      const result=read(args)
      return {content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result}
    })
  }
  register('crm_overview','Summarize workload, service and sales counts.',noArgs,()=>overview(data))
  register('crm_pipeline','Forecast weighted revenue and identify risky open deals.',noArgs,()=>pipeline(data))
  register('crm_priorities','Rank overdue work, risks and buying signals.',
    z.strictObject({area:z.enum(['all','cases','invoices','leads','tasks']).optional()}),a=>priorities(data,a.area))
  register('crm_search','Find accessible records by name, title or company.',
    z.strictObject({query:z.string().trim().min(1).max(120)}),a=>searchRecords(data,a.query))
  return server
}
export async function crmReport(data,{question,scope,query}){
  const server=crmServer(data),client=new Client(app)
  const [local,remote]=InMemoryTransport.createLinkedPair()
  try{
    await server.connect(local)
    await client.connect(remote)
    const {name,args}=plan(question,scope,query)
    const result=await client.callTool({name,arguments:args})
    ensure(!result.isError&&result.structuredContent,'Could not read the selected CRM data.',422)
    return {...result.structuredContent,tools:[name]}
  }finally{await Promise.allSettled([client.close(),server.close()])}
}

export const googleSources=[
  {id:'gmail',name:'Gmail',tool:'search_threads',scope:'gmail.readonly',hint:'Gmail search, e.g. from:buyer@example.com newer_than:30d'},
  {id:'calendar',name:'Google Calendar',tool:'search_events',scope:'calendar.events.readonly',hint:'Search primary calendar events'},
  {id:'drive',name:'Google Drive',tool:'search_files',scope:'drive.readonly',hint:'File name or content keywords'}
].map(s=>({...s,google:true,scope:'https://www.googleapis.com/auth/'+s.scope,url:'https://'+s.id+'mcp.googleapis.com/mcp/v1self'}))

export function hostURL(value){
  const u=new URL(value)
  const local=['127.0.0.1','[::1]','localhost'].includes(u.hostname)
  if(u.username||u.password||u.search||u.hash||!(u.protocol==='https:'||local&&u.protocol==='http:'))
    throw Error('Use an HTTPS endpoint or HTTP loopback endpoint without embedded credentials, query or fragment.')
  return u.href
}
export function sources(config='[]'){
  const extra=z.array(z.strictObject({
    id:z.string().regex(/^[a-z][a-z0-9_-]{1,30}$/),name:z.string().min(1).max(60),
    url:z.string(),tool:z.string().regex(/^(search|find|lookup|list)([_.-][a-zA-Z0-9_-]+)?$/),
    argument:z.enum(['query','q','text','search']).default('query')
  })).max(12).parse(JSON.parse(config))
  const result=[...googleSources,...extra.map(s=>({...s,url:hostURL(s.url),hint:'Search '+s.name}))]
  if(new Set(result.map(s=>s.id)).size!==result.length)throw Error('Use unique MCP connector IDs.')
  return result
}
function argumentsFor(source,query){
  if(!source.google)return {[source.argument]:query}
  if(source.id==='drive')query="fullText contains '"+query.replaceAll('\\','\\\\').replaceAll("'","\\'")+"'"
  return {query,pageSize:5}
}
export function limitResponse(response,limit=1024*1024){
  if(!response.body)return response
  let bytes=0
  const body=response.body.pipeThrough(new TransformStream({
    transform(chunk,controller){
      bytes+=chunk.byteLength
      if(bytes>limit)throw Error('Response too large')
      controller.enqueue(chunk)
    }
  }))
  return new Response(body,{status:response.status,headers:response.headers})
}

// Google may return structuredContent or the equivalent JSON text. Project both
// through the same field list so email bodies and recipient lists stay out.
function googleSummary(id,result){
  const data=result.structuredContent??JSON.parse(result.content.find(c=>c.type==='text')?.text)
  const rows=data[{gmail:'threads',calendar:'events',drive:'files'}[id]]??[]
  if(!Array.isArray(rows))throw Error('Invalid search results')
  return rows.slice(0,5).map(row=>{
    const r=id==='gmail'?row.messages?.at(-1)||row:row
    const fields=[r.subject||r.summary||r.title||r.name,r.date||r.start?.dateTime||r.start?.date||r.modifiedTime,
      r.snippet||r.contentSnippet||r.description]
    if(id==='gmail'&&Number.isInteger(row.messageCount))fields.push('Messages in thread: '+row.messageCount)
    return fields.filter(x=>typeof x==='string'&&x).join(' · ').slice(0,700)||'Matching item without a summary'
  }).join('\n')
}

// Tool names, servers and argument keys are fixed by the host. Never accept them from a model.
export async function remoteSearch(source,token,query,request=fetch,check=()=>{}){
  const client=new Client(app)
  const timeout=AbortSignal.timeout(15000)
  const transport=new StreamableHTTPClientTransport(new URL(source.url),{
    requestInit:{redirect:'error',headers:token?{Authorization:'Bearer '+token}:{}},
    onInsufficientScope:'throw',
    fetch:async(url,init)=>{
      if(String(url)!==source.url)throw Error('Unexpected destination')
      check()
      const signal=init.signal?AbortSignal.any([timeout,init.signal]):timeout
      const response=await request(source.url,{...init,redirect:'error',signal})
      return limitResponse(response,2*1024*1024)
    }
  })
  try{
    await client.connect(transport,{timeout:15000,signal:timeout})
    const {tools}=await client.listTools({},{signal:timeout})
    const tool=tools.find(t=>t.name===source.tool)
    if(!tool||tool.annotations?.destructiveHint===true||tool.annotations?.readOnlyHint===false||
        (!source.google&&tool.annotations?.readOnlyHint!==true))throw Error('Unapproved tool')
    const result=await client.callTool({name:tool.name,arguments:argumentsFor(source,query)},{signal:timeout})
    if(result.isError)throw Error('Search failed')
    const content=source.google?googleSummary(source.id,result):
      result.content.filter(c=>c.type==='text').map(c=>c.text).join('\n')||JSON.stringify(result.structuredContent||{})
    return {name:source.name,tool:source.tool,text:content.slice(0,4000)||'No results.'}
  }catch{
    ensure(false,source.name+' search failed. Check account permissions, the search tool and the connection.',422)
  }finally{
    if(transport.sessionId&&!timeout.aborted)await transport.terminateSession().catch(()=>{})
    await client.close().catch(()=>{})
  }
}
