import {useState} from 'react'
import {useLocation,useNavigate} from 'react-router-dom'
import {ArrowRight,Compass,X} from 'lucide-react'

const steps=[
  ['home','Read the pipeline','Switch Revenue outlook to Weighted. Pick a month to see which deals make up the total. Use My schedule to plan a follow-up.'],
  ['accounts','Bring people together','Open a company to see its contacts and history. Add a contact to the right company, even when two businesses have the same name.'],
  ['leads','Qualify a new enquiry','Use Create to add a lead. Choose Qualify when the enquiry is promising. Convert it when you are ready to open a deal.'],
  ['deals','Move a deal forward','Drag an open deal to Proposal or use its pencil. A negotiation needs a contact and a closing date.'],
  ['queue','Choose what needs attention','Review overdue work and approvals. Use the message icon in the top bar to talk to a colleague.'],
  ['sync','Prepare for a day offline','On your own device, sign in to your company and save an encrypted offline copy. Check for zero pending changes when you reconnect.']
]
export default function Tour({m}){
  const [step,show]=useState(null)
  const location=useLocation(),go=useNavigate()
  const jump=n=>{
    if(n<0||n>=steps.length){show(null);return}
    show(n)
    go('/'+steps[n][0])
  }
  if(step==null)return m.section==='home'?<div className="tour-invite">
    <button className="nx-link" onClick={()=>jump(0)}><Compass size={15}/>Take a guided tour</button>
    <small>{m.demo?'Try every step with fictional data. Changes reset on reload.':'Six steps to get started. Changes you save here are real.'}</small></div>:null
  const [section,title,text]=steps[step]
  return <div className="tour-card" role="region" aria-label="Guided tour">
    <div className="nx-between"><small>GETTING STARTED • {step+1} / {steps.length}</small>
      <button aria-label="End tour" onClick={()=>show(null)}><X size={16}/></button></div>
    <div className="tour-steps">{steps.map(([name],i)=><button key={name} title={steps[i][1]} aria-label={steps[i][1]} aria-current={i===step?'step':undefined} className={i<=step?'reached':''} onClick={()=>jump(i)}/>)}</div>
    <div key={step} className="tour-detail" aria-live="polite">
      <div><h2>{title}</h2><p>{text}</p></div>
      <div className="nx-actions">{step>0&&<button className="nx-btn" onClick={()=>jump(step-1)}>Back</button>}
        {location.pathname!=='/'+section&&<button className="nx-link" onClick={()=>jump(step)}>Return to step</button>}
        <button className="nx-btn primary" onClick={()=>jump(step+1)}>{step===steps.length-1?'Finish':'Next'}<ArrowRight size={15}/></button></div>
    </div>
  </div>
}
