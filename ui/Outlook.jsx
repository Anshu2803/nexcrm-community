import {useState} from 'react'
import {Link} from 'react-router-dom'
import {TrendingUp,ArrowUpRight,CalendarDays,ChevronLeft,ChevronRight} from 'lucide-react'
import {localDay} from '../lib/records'
import {money,weighted,dayLabel} from '../lib/workspace'

const monthName=d=>d.toLocaleDateString('en-GB',{month:'short',year:'2-digit'})
export function Outlook({m}){
  const [mode,select]=useState('Open'),[focus,pick]=useState(null)
  const now=new Date(m.now)
  const past=mode==='Won'
  const buckets=Array.from({length:6},(_,i)=>{
    const d=new Date(now.getFullYear(),now.getMonth()+i-(past?5:0),1)
    const month=localDay(d).slice(0,7)
    const deals=m.deals.filter(r=>r.status===(past?'won':'open')&&r.close_date?.startsWith(month))
    const amount=deals.reduce((n,r)=>n+(mode==='Weighted'?weighted(r):r.value),0)
    return {month,title:monthName(d),deals,amount}
  })
  const peak=Math.max(1,...buckets.map(b=>b.amount))
  const shown=buckets.find(b=>b.month===focus)
  const total=shown?.amount??buckets.reduce((n,b)=>n+b.amount,0)
  return <section className="nx-panel outlook">
    <div className="nx-between"><h2><TrendingUp size={18}/>Revenue outlook</h2>
      <div className="nx-tabs">{['Open','Weighted','Won'].map(k=><button key={k} aria-pressed={mode===k} onClick={()=>{select(k);pick(null)}}>{k}</button>)}</div>
    </div>
    <div className="chart-total"><strong>{money(total)}</strong><small>{shown?.title||(past?'Last six months':'Next six months')} · {mode.toLowerCase()} by close date</small></div>
    <div className="month-bars">
      {buckets.map(b=><button key={b.month} className="month" aria-pressed={focus===b.month}
        aria-label={b.title+', '+money(b.amount)+', '+b.deals.length+' deals'} onClick={()=>pick(focus===b.month?null:b.month)}>
        <span className="column"><span key={mode} style={{height:(b.amount?Math.max(3,b.amount/peak*100):0)+'%'}}/></span>
        <span>{b.title}</span><em>{money(b.amount)}</em>
      </button>)}
    </div>
    <div className="chart-foot">{shown?<><button className="nx-link" onClick={()=>pick(null)}>All months</button>
      <span>{shown.deals.length} {shown.deals.length===1?'deal':'deals'}</span></>:<span>Select a month to see its deals.</span>}
      <Link className="nx-link" to="/forecast">Forecast <ArrowUpRight size={14}/></Link></div>
    {shown?.deals.map(d=><Link to={m.url('forecast',d.id)} key={d.id} className="nx-line"><b className="nx-grow">{d.title}</b><small>{dayLabel(d.close_date)}</small>{money(mode==='Weighted'?weighted(d):d.value)}</Link>)}
  </section>
}
export function Agenda({m}){
  const [offset,step]=useState(0),[selected,choose]=useState(0)
  const now=new Date(m.now)
  const date=n=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+n)
  const day=localDay(date(offset+selected))
  const items=[...m.tasks.filter(r=>r.status!=='done'&&r.assigned_to===m.actor&&r.due_date).map(r=>({...r,when:r.due_date.slice(0,10),route:'tasks',time:'Task'})),
    ...m.meetings.filter(r=>r.status==='planned'&&r.assigned_to===m.actor).sort((a,b)=>a.start.localeCompare(b.start)).map(r=>({...r,when:localDay(new Date(r.start)),time:new Date(r.start).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}),route:'meetings'}))]
  const onDay=items.filter(r=>r.when===day)
  return <section className="nx-panel agenda"><div className="nx-between">
    <h2><CalendarDays size={17}/>My schedule</h2>
    <div className="nx-actions"><button aria-label="Previous week" className="cal-step" onClick={()=>step(offset-7)}><ChevronLeft size={16}/></button><button className="nx-link" onClick={()=>{step(0);choose(0)}}>Today</button>
      <button aria-label="Next week" className="cal-step" onClick={()=>step(offset+7)}><ChevronRight size={16}/></button></div>
    </div>
    <div className="days">{Array.from({length:7},(_,i)=>{
      const d=date(offset+i),n=items.filter(r=>r.when===localDay(d)).length
      const weekday=d.toLocaleDateString('en-GB',{weekday:'short'})
      return <button key={i} aria-label={weekday+' '+dayLabel(localDay(d))+', '+n+(n===1?' item':' items')} aria-pressed={selected===i} onClick={()=>choose(i)}>
        {weekday} <b>{d.getDate()}</b><i className={n?'has':''}/></button>
    })}</div>
    <div className="nx-between"><small>{dayLabel(day)} · {onDay.length} planned</small>
      <button className="nx-link" onClick={()=>m.open({type:'task',date:day})}>+ Add task</button></div>
    <div className="agenda-list">{onDay.map(r=><Link key={r.id} className="agenda-item" to={m.url(r.route,r.id)}>
      <span>{r.time}</span><b>{r.title}</b><ChevronRight size={15}/></Link>)}
      {!onDay.length&&<div className="cal-empty">No tasks or meetings on this day.</div>}</div>
  </section>
}
