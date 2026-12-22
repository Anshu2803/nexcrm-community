import {useEffect,useRef,useState} from 'react'
import {ArrowUpRight,Bot,Globe2,KeyRound,MessageCircle,Plus,RotateCcw,Search,Send,ShieldCheck} from 'lucide-react'

const sample=[
  {title:'Juniper Works',snippet:'A fictional manufacturer opening a second production line in Pune.'},
  {title:'Cedar Industrial',snippet:'A fictional parts supplier expanding its distribution network in Pune.'},
  {title:'Fern Automation',snippet:'A fictional automation company hiring for field sales in Pune.'}
]
const demoPrompt='Find manufacturers expanding in Pune'
const prompts=[demoPrompt,'Find logistics companies hiring in London','Find solar installers near Austin']
const followUps=['Summarize these leads','Which should I contact first?','Draft an introduction']
const native=p=>p.id==='openrouter'||p.id==='openai'
const domain=url=>new URL(url).hostname.replace(/^www\./,'')
const canonical=value=>{try{return new URL(value).href}catch{return ''}}

// Render source references using only the URLs validated by the host.
function Answer({text,sources}){
  return <div className="agent-answer">{text.split(/(\[[^\]\n]*\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()]+|\[\d+\])/g).map((token,i)=>{
    const match=token.match(/^\[([^\]]*)\]\((https?:\/\/.*)\)$/)
    const number=token.match(/^\[(\d+)\]$/)
    if(!number&&!match&&!/^https?:\/\//.test(token))return token
    const url=canonical((match?.[2]||token).replace(/[.,;]+$/,''))
    const index=number?Number(number[1])-1:sources.findIndex(s=>s.url===url)
    const source=sources[index]
    return source?.url?<a key={i} className="lead-citation" title={source.title} href={source.url} target="_blank" rel="noopener noreferrer">[{index+1}] {domain(source.url)}</a>:
      number?token:match?.[1]||'(uncited link omitted)'
  })}</div>
}

function demoReply(question,follow){
  if(!follow)return {thread:'sample',sources:sample,answer:'Three fictional prospects in Pune show signs of expansion. Juniper Works [1] is adding a production line. Cedar Industrial [2] is widening distribution. Fern Automation [3] is growing its sales team.'}
  const answer=/first|prioriti|rank/i.test(question)?'Start with Juniper Works [1]. A second production line suggests a concrete operational change. Verify its launch date and procurement plans before reaching out.':
    /draft|intro/i.test(question)?'Example draft for Juniper Works [1]\n\nHello, I saw your team is growing production in Pune. Are you reviewing suppliers for the new line? I’d be glad to share a short overview if useful.':
    'Juniper Works [1] is adding capacity, Cedar Industrial [2] is expanding distribution, and Fern Automation [3] is hiring. These sample signals do not establish purchase intent.'
  return {thread:'sample',sources:sample,answer}
}

export function LeadChat({m,config,models,local,openSettings,onAsk,active}){
  const [draft,setDraft]=useState(''),[conversation,setConversation]=useState(()=>{
    if(!m.demo||m.id!=='sample')return null
    const reply=demoReply(demoPrompt,false)
    return {...reply,turns:[{question:demoPrompt,answer:reply.answer}]}
  })
  const [selection,select]=useState(''),[pending,setPending]=useState(''),[error,setError]=useState('')
  const feed=useRef(null),input=useRef(null),inFlight=useRef(false)
  const demo=m.demo
  const choices=models.filter(p=>p.id!=='builtin'&&(native(p)||config?.brave))
  const provider=choices.find(p=>p.id===selection)||choices.find(p=>p.id===config?.preferred)||choices.find(native)||choices[0]
  const ready=demo||(!local&&config?.ai&&config?.external&&config?.protected&&!!provider)
  const follow=!!conversation
  const example=demo&&(follow?followUps:prompts.slice(0,1))
  const explanation=demo?'This demo uses a fictional shortlist. Live searches run in your installed CRM.':
    local?'Reconnect to the company host to search the web.':
    !config?'Loading your provider settings…':
    !config.ai?'An administrator can enable AI in Automation.':
    !config.external?'Your administrator must enable external access in Providers.':
    !config.protected?'Start the protected host before saving credentials.':
    !provider?'Save an OpenRouter or OpenAI model, or connect Brave Search for Ollama or a compatible gateway.':''
  useEffect(()=>{
    if(active&&feed.current)feed.current.scrollTop=feed.current.scrollHeight
  },[conversation,pending,error,active])
  function reset(){
    if(conversation&&!demo&&!local)m.api('agent/clear-chat',{thread:conversation.thread}).catch(()=>{})
    setConversation(null);setDraft('');setError('')
  }
  function suggest(value){
    setDraft(value)
    input.current?.focus()
  }
  async function submit(e){
    e.preventDefault()
    const question=draft.trim()
    if(!ready||!question||inFlight.current)return
    inFlight.current=true
    setError('');setPending(question);setDraft('')
    try{
      const reply=demo?demoReply(question,follow):await m.api('agent/chat',{
        provider:provider.id,question,mode:follow?'followup':'web',thread:conversation?.thread,approved:true
      })
      setConversation({thread:reply.thread,sources:reply.sources,turns:[...(conversation?.turns||[]),{question,answer:reply.answer}].slice(-12)})
    }catch(err){setDraft(question);setError(err.message)}
    finally{setPending('');inFlight.current=false;input.current?.focus()}
  }
  return <div className="agent-layout lead-layout">
    <section className="nx-panel lead-chat" aria-label="Lead research chat">
      <div className="nx-between lead-head">
        <div className="agent-title"><span><Globe2 size={21}/></span><div><h2>Web lead finder</h2><small>{demo?'Fictional example':follow?'Follow-up · Using the same sources':'Search public websites'}</small></div></div>
        <button type="button" className="nx-link" disabled={!!pending||(!conversation&&!draft&&!error)} onClick={reset}><RotateCcw size={14}/>New search</button>
      </div>
      <div ref={feed} className="lead-feed" tabIndex={0} role="log" aria-label="Lead chat messages" aria-live="polite">
        {!conversation&&!pending&&<div className="lead-welcome">
          <div className="lead-emblem"><Search size={26}/></div>
          <h3>Who would you like to reach?</h3>
          <p>Describe a market, location and buying signal. Get a shortlist with sources, then ask me to compare the prospects.</p>
          {explanation&&<div className="lead-setup"><p>{explanation}</p>
            {!demo&&!local&&config&&<button className="nx-btn primary" onClick={openSettings}><KeyRound size={16}/>Set up providers</button>}</div>}
        </div>}
        {conversation?.turns.map((turn,i)=><div className="lead-turn" key={i}>
          <div className="lead-user">{turn.question}</div>
          <div className="lead-reply"><b><Bot size={16}/>{demo?'Sample reply':provider?.name}</b><Answer text={turn.answer} sources={conversation.sources}/></div>
        </div>)}
        {pending&&<div className="lead-turn"><div className="lead-user">{pending}</div><p role="status">{follow?'Reviewing the shortlist…':'Searching public sources…'}</p></div>}
        {error&&<div role="alert">{error}</div>}
      </div>
      <form onSubmit={submit} className="lead-composer">
        {!pending&&<div className="agent-prompts">{(example||(follow?followUps:prompts)).map(text=><button type="button" key={text} onClick={()=>suggest(text)}>{text}</button>)}</div>}
        <div className="lead-input">
          <textarea ref={input} rows={2} maxLength={1200} aria-label="Lead chat message" value={draft} readOnly={!!pending}
            onChange={e=>setDraft(e.target.value)} placeholder={follow?'Ask about these leads…':'Find companies by location, industry or expansion plans…'}
            onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit()}}}/>
          <div className="nx-between">
            {demo?<small>Offline example</small>:ready?<select className="nx-field" aria-label="Chat model" disabled={follow||!!pending} value={provider.id} onChange={e=>{select(e.target.value);setError('')}}>
              {choices.map(p=><option key={p.id} value={p.id}>{p.name} · {p.model}</option>)}
            </select>:<small>Web search unavailable</small>}
            <button className="nx-btn primary" disabled={!ready||!draft.trim()||!!pending}>{demo?(follow?'Try follow-up':'Try sample search'):follow?'Send':'Search web'}<Send size={15}/></button>
          </div>
        </div>
        <small>{demo?'This demo always uses the same three fictional companies in Pune. No external requests.':ready?
          follow?'Sends this follow-up and recent chat context to '+provider.destination+'. No new search. Model fees may apply.':
          'Sends your message to '+(native(provider)?provider.destination+' and its search service':'Brave Search and '+provider.destination)+'. Search and model fees may apply.':
          'You can still analyze saved records in Ask.'}</small>
      </form>
    </section>
    <aside className="nx-stack" aria-label="Research details">
      {conversation&&<section className="nx-panel nx-pad nx-stack lead-sources">
        <h2><Globe2 size={17}/>{demo?'Sample prospects':'Sources'} · {conversation.sources.length}</h2>
        <small>Check each source before adding a lead. You review the form before saving.</small>
        {conversation.sources.map((s,i)=><article key={i}>
          <div className="agent-source"><span className="agent-index">{i+1}</span>
            {s.url?<a href={s.url} className="nx-grow" target="_blank" rel="noopener noreferrer"><b>{s.title} <ArrowUpRight size={14}/></b><small>{domain(s.url)}</small></a>:<b>{s.title}</b>}</div>
          {s.snippet&&<small>{s.snippet.slice(0,160)}</small>}
          <button className="nx-link" disabled={!!pending} aria-label={'Add lead from '+s.title} onClick={()=>m.open({type:'leads',stay:true,row:{title:s.title,source:demo?'Sample search':'Web research',notes:[s.url,s.snippet].filter(Boolean).join('\n')}})}><Plus size={14}/>Add lead</button>
        </article>)}
      </section>}
      <section className="nx-panel nx-pad nx-stack">
        <h2><ShieldCheck size={18}/>What gets shared?</h2>
        <p>Lead chat uses your messages and public results. Your CRM records, Gmail and files stay separate. Start a new search to change the model or market.</p>
        <button className="nx-link" onClick={onAsk}><MessageCircle size={15}/>Ask about CRM records</button>
        {!local&&<button className="nx-link" onClick={openSettings}><KeyRound size={15}/>Manage providers</button>}
        {!demo&&<small>Recent context expires after 15 minutes of inactivity. Leaving this page clears the visible chat.</small>}
      </section>
    </aside>
  </div>
}
