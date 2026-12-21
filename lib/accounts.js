// Only legacy contacts use text grouping. New records link by a stable organization id.
export const normalized=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase()
export function migrateAccounts(data,uuid=()=>crypto.randomUUID()){
  const records=[]
  const groups=new Map()
  const contacts=data.contacts.map(c=>{
    if(c.organization_id!==undefined||!normalized(c.company))return c
    const key=normalized(c.company)
    if(!groups.has(key)){
      const row={id:uuid(),name:c.company.trim(),created_at:c.created_at,created_by:c.created_by,
        updated_at:c.updated_at||c.created_at,version:1,review:true}
      groups.set(key,row)
      records.push(['organizations',row])
    }
    const row={...c,organization_id:groups.get(key).id}
    records.push(['contacts',row])
    return row
  })
  const orgs=[...data.organizations,...groups.values()]
  const updated={...data,contacts,organizations:orgs}
  for(const table of ['quotes','orders','invoices']){
    updated[table]=data[table].map(r=>{
      if(r.bill_to!=null)return r
      const person=contacts.find(c=>c.id===r.contact_id)
      const row={...r,bill_to:r.party?.split(' · ')[0]||person?.company||person?.name||'',organization_id:person?.organization_id||null}
      records.push([table,row])
      return row
    })
  }
  return {updated,records}
}

export function organizationSummary(data){
  const names=new Map(data.organizations.map(o=>[o.id,o.name]))
  return {...data,contacts:data.contacts.map(c=>c.organization_id?{...c,company:names.get(c.organization_id)||c.company}:c)}
}

export function sameEnquiry(leads,b,id){
  return leads.some(r=>r.id!==id&&!r.converted_at&&!r.stage.startsWith('closed')&&
    normalized(r.title)===normalized(b.title)&&(r.contact_id||null)===(b.contact_id||null))
}
