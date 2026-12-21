import {nextDay} from './workspace.js'

export const books={
  quotes:{title:'Quote',prefix:'QT',steps:{draft:['sent'],sent:['accepted','rejected']}},
  orders:{title:'Sales order',prefix:'SO',source:'quotes',required:'accepted',steps:{draft:['confirmed','cancelled']}},
  invoices:{title:'Invoice',prefix:'INV',source:'orders',required:'confirmed',steps:{draft:['sent'],sent:['paid']}},
  purchases:{title:'Purchase order',prefix:'PO',steps:{draft:['ordered','cancelled'],ordered:['received','cancelled']}}
}
export const bookStatus=(row,today=nextDay(0))=>row.status==='sent'&&row.due_date&&row.due_date<today?'overdue':row.status
export const cents=n=>Math.round(n*100)
export const decimal=n=>Number.isFinite(n)&&Math.abs(n*100-cents(n))<0.00001

// Currency in minor units. Round discount first, then tax on the net line amount.
export function priceLine(price,quantity,discount,tax){
  const subtotal=cents(price)*quantity
  const saving=Math.round(subtotal*cents(discount)/10000)
  const vat=Math.round((subtotal-saving)*cents(tax)/10000)
  return {subtotal,saving,vat,total:subtotal-saving+vat}
}
export function totals(lines){
  const result={subtotal:0,saving:0,vat:0,total:0}
  for(const line of lines)for(const key of Object.keys(result))result[key]+=line[key]
  return result
}
export function saveBook({table,old,b,org,data,actor,write,find,ensure,string,day,amount,stamp}){
  const book=books[table]
  const purchase=table==='purchases'
  if(purchase)ensure(actor.role==='admin','Procurement is restricted to administrators.',403)
  if(old&&b.status!==undefined){
    ensure(Object.keys(b).length===1&&book.steps[old.status]?.includes(b.status),'Invalid status transition.',409)
    return write(table,{status:b.status,status_at:stamp},old)
  }
  ensure(!old||old.status==='draft','Only drafts can be edited.',409)
  const base=old||{title:book.prefix+'-'+(1001+data[table].length),status:'draft',currency:org.currency,issuer:org.name,assigned_to:actor.id}
  const due_date=table==='invoices'?day(b.due_date):null
  ensure(table!=='invoices'||due_date,'Set a payment due date.')
  const notes=string(b.notes??'',2000,false)
  if(book.source){
    const from=find(book.source,old?.source_id||b.source_id)
    ensure(from.status===book.required,'Complete the previous document first.',409)
    ensure(!data[table].some(r=>r.id!==old?.id&&r.source_id===from.id&&r.status!=='cancelled'),'Already converted.',409)
    const {lines,subtotal,saving,vat,total,party,contact_id,deal_id,currency,issuer,assigned_to}=from
    return write(table,{...base,source_id:from.id,bill_to:from.bill_to,organization_id:from.organization_id,lines,subtotal,saving,vat,total,party,contact_id,deal_id,currency,issuer,assigned_to,due_date,notes},old)
  }
  const party=find(purchase?'vendors':'contacts',purchase?b.vendor_id:b.contact_id)
  const deal=!purchase&&b.deal_id?find('deals',b.deal_id):null
  ensure(!deal||deal.contact_id===party.id,'Select a deal for this contact.')
  const contact_id=purchase?(b.contact_id?find('contacts',b.contact_id).id:null):party.id
  ensure(Array.isArray(b.lines)&&b.lines.length&&b.lines.length<=50,'Choose 1 to 50 line items.')
  const lines=b.lines.map(item=>{
    ensure(item&&typeof item==='object')
    const p=find('products',item.product_id)
    ensure(p.active,'Select active products.')
    ensure(p.version===item.product_version,'Catalog price changed. Reopen this form.',409)
    const quantity=amount(item.quantity,10000),discount=amount(item.discount,100)
    const price=purchase?amount(item.price,1e8):p.price
    ensure(Number.isInteger(quantity)&&quantity>0&&decimal(discount)&&decimal(price),'Check quantities, prices and discounts.')
    ensure(cents(price)*quantity<=1e11,'Each line must be at most one billion.')
    return {product_id:p.id,sku:p.sku,name:p.name,price,quantity,discount,tax:p.tax,...priceLine(price,quantity,discount,p.tax)}
  })
  ensure(base.currency===org.currency,'Create a new document in the current currency.')
  return write(table,{...base,lines,...totals(lines),bill_to:party.company||party.name,organization_id:party.organization_id||null,contact_id,deal_id:deal?.id||null,
    vendor_id:purchase?party.id:null,party:[party.company,party.name,party.email].filter(Boolean).join(' · '),notes},old)
}
export const formatPrice=(currency,value)=>new Intl.NumberFormat('en-IN',{style:'currency',currency}).format(value/100)
export const names={products:'Product',vendors:'Vendor',campaigns:'Campaign',meetings:'Meeting',solutions:'Solution',...Object.fromEntries(Object.entries(books).map(([k,v])=>[k,v.title]))}
