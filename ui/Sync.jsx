import {useState} from 'react'
import {Cloud,CloudOff,RefreshCw,LockKeyhole,HardDriveDownload,WifiOff,ShieldCheck} from 'lucide-react'
import {Link} from 'react-router-dom'

export function SyncBadge({state}){
  const good=state.mode==='Online'&&!state.count
  const Icon=good?Cloud:state.count?RefreshCw:CloudOff
  return <Link to="/sync" className={'sync-badge '+(good?'ok':'wait')} aria-label={'Sync • '+state.mode+' • '+state.count+' pending'}>
    <Icon size={16}/><span>{state.count?state.count+' pending':state.mode}</span>
  </Link>
}
export function Unlock({state,client}){
  const [error,warn]=useState(''),[busy,wait]=useState(false)
  async function submit(e){
    e.preventDefault()
    wait(true);warn('')
    const pass=new FormData(e.currentTarget).get('pass')
    e.currentTarget.reset()
    try{await client.unlock(pass)}catch(error){warn(error.message)}finally{wait(false)}
  }
  return <main className="access nx"><form onSubmit={submit} className="nx-panel nx-stack">
    <div className="brand"><span className="logo">N</span> Nex CRM</div>
    <h1>Unlock your device</h1><small>{state.message||'Use the separate passphrase you chose when enabling offline access.'}</small>
    <label>Device passphrase<input type="password" autoComplete="off" name="pass" className="nx-field" required/></label>
    {error&&<p role="alert">{error}</p>}
    <button className="nx-btn primary" disabled={busy}><LockKeyhole size={16}/>Unlock workspace</button>
    <button type="button" className="nx-link" onClick={()=>client.lock()}>Sign in again</button>
    <button type="button" className="nx-link" onClick={()=>{if(confirm('Remove the local copy? Unsynced changes will be lost. This does not erase the server.'))client.forget().then(()=>location.reload())}}>Remove local copy</button>
  </form></main>
}
export function download(name,body){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([body],{type:'application/octet-stream'}))
  link.download=name;link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
export default function Sync({m}){
  const {syncClient:client,sync:s}=m
  const [error,warn]=useState(''),[busy,wait]=useState(false)
  const run=async work=>{
    wait(true);warn('')
    try{await work()}catch(e){warn(e.message)}finally{wait(false)}
  }
  async function submit(e){
    e.preventDefault()
    const form=e.currentTarget,values=new FormData(form)
    await run(async()=>{
      const password=values.get('pass')
      if(values.get('confirm')!==password)throw Error('Both passphrases must match.')
      if(values.has('label')){
        if(!navigator.serviceWorker||!window.isSecureContext)throw Error('Offline access needs a trusted HTTPS or local address.')
        const reg=await navigator.serviceWorker.getRegistration()
        if(!reg?.active)throw Error('The app is still installing. Reload online and try again.')
        await client.enable(password,values.get('label'))
        navigator.storage?.persist?.().catch(()=>{})
        m.notify('Offline access enabled')
      }else{
        const {backup}=await m.api('backup',{password})
        download('NexCRM-'+new Date().toISOString().slice(0,10)+'.nexbackup',backup)
        await m.refresh();m.notify('Encrypted backup prepared')
      }
      form.reset()
    })
  }
  const c=s.conflict
  const record=c&&(c.current?.title||c.current?.name||c.change.body.title||c.change.body.name)
  const credentials=min=><div className="form-grid">{['pass','confirm'].map(k=><label key={k}>{k==='pass'?'Passphrase · '+min+'+ characters':'Confirm passphrase'}
    <input className="nx-field" type="password" name={k} autoComplete="new-password" required minLength={min} maxLength={256}/></label>)}</div>
  return <div className="nx-stack">
    <section className="nx-panel nx-pad nx-stack">
      <div className="nx-between"><h2>{s.mode==='Offline'?<WifiOff/>:<Cloud/>}{m.demo?'Preview workspace':s.mode}</h2>
        {!m.demo&&<button className="nx-btn" disabled={busy} onClick={()=>run(m.refresh)}><RefreshCw size={15}/>Sync now</button>}</div>
      <p>{s.count} pending changes{s.last?' · Last online copy '+new Date(s.last).toLocaleString():''}</p>
      <small>Offline editing covers accounts, contacts, leads, deals, tasks, meetings, contact history, team messages and cases. Approval decisions, conversions, sales documents, file transfers and team administration require a connection.</small>
      {m.demo&&<p>Sign in to a company installation to set up this device.</p>}
      {s.storageError&&<p role="alert">Device storage is unavailable. Offline access is disabled.</p>}
    </section>
    {error&&<p role="alert">{error}</p>}
    {c&&<section className="nx-panel nx-pad nx-stack"><h2>Review {record||c.change.table.replaceAll('_',' ')}</h2><p>{c.reason}</p>
      {c.current&&<small>Applying this edit replaces the server values shown below. Older offline edits can include the whole form. To keep the server values, discard this change and edit the record again after syncing.</small>}
      <div className="nx-scroll"><table><thead><tr><th>Field</th><th>Pending change</th><th>On server</th></tr></thead>
        <tbody>{Object.entries(c.change.body).filter(([k,v])=>v!==c.current?.[k]).map(([k,v])=>
          <tr key={k}><td>{k}</td><td>{String(v??'—')}</td><td>{String(c.current?.[k]??'—')}</td></tr>)}</tbody></table></div>
      <div className="nx-actions">{(c.current||c.duplicate)&&<button disabled={busy} className="nx-btn primary" onClick={()=>run(()=>client.resolve('retry',c))}>{c.duplicate?'Confirm separate enquiry':'Apply my fields to this version'}</button>}
        <button className="nx-btn" disabled={busy} onClick={()=>{if(confirm('Discard this pending change? Other pending items will be checked separately.'))run(()=>client.resolve('skip',c))}}>Discard this change</button></div>
    </section>}
    {!m.demo&&!s.enrolled&&!s.storageError&&<form onSubmit={submit} className="nx-panel nx-pad nx-stack">
      <h2><LockKeyhole size={18}/>Enable offline work</h2>
      <p>Use your own device and browser profile. Choose a separate passphrase and keep it safe. Unsynced changes cannot be recovered if you lose it or clear browser storage.</p>
      <label>Device name<input className="nx-field" name="label" placeholder="My work laptop" required maxLength={70}/></label>
      {credentials(12)}
      <button className="nx-btn primary" disabled={busy||s.mode!=='Online'}>Save encrypted offline copy</button>
    </form>}
    {s.unlocked&&<section className="nx-panel nx-pad nx-stack"><h2><ShieldCheck size={18}/>Offline access enabled</h2>
      <p>Reconnect within 72 hours to renew access. Keep this window open until the pending count reaches zero. Automatic sync runs while the app is active.</p></section>}
    {!!m.devices?.length&&<section className="nx-panel"><div className="nx-bar"><h2>Offline devices</h2></div>
      {m.devices.map(d=><div key={d.id} className="nx-line"><div className="nx-grow"><b>{d.label}{s.deviceId===d.id?' · This device':''}</b><small>{m.owner(d.user)} · {new Date(d.created).toLocaleDateString()}</small></div>
        {d.revoked?<small>Revoked</small>:<button className="nx-btn" disabled={busy} onClick={()=>{if(confirm('Sign this user out of all sessions and erase this offline copy on reconnect? Pending changes on it will be lost.'))run(async()=>{await m.api('revoke',{id:d.id});await m.refresh()})}}>Revoke</button>}</div>)}
    </section>}
    {m.admin&&!m.demo&&<form className="nx-panel nx-pad nx-stack" onSubmit={submit}>
      <h2><HardDriveDownload size={18}/>Back up the company</h2>
      <small>{m.protectedRecords?'Host record encryption is on.':'Host record encryption is off. Protect the host disk before using sensitive records.'} The encrypted download includes server records, files, audit history and local accounts. Pending device edits are excluded. Save the recovery passphrase separately.</small>
      {credentials(14)}<button className="nx-btn" disabled={busy||s.mode!=='Online'||s.count>0}>Download encrypted backup</button>
    </form>}
  </div>
}
