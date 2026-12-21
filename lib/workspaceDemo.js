import {empty} from './business.js'
import {priceLine} from './commerce.js'
import { nextDay } from './workspace.js'

export function exampleWorkspace(){
  const base=new Date()
  const time=hours=>new Date(base.getTime()+hours*3600000).toISOString()
  const profiles=['Avery Chen','Sam Reyes','Priya Kapoor'].map((full_name,i)=>({id:'p'+i,full_name,active:true,department:['Management','Sales','Support'][i],email:'staff'+i+'@example.invalid',role:i?'employee':'admin'}))
  const contacts=['Northstar Foods','Meridian Labs','Alpine Supply','Cedar Studio','Forma Health','Beacon Systems'].map((company,i)=>({
    id:'c'+i,name:['Maya Shah','Theo Lewis','Sofia Patel','Diego Cruz','Ava Morgan','Noah Kim'][i],
    company,email:'contact'+i+'@example.invalid',assigned_to:'p'+i%3,status:i===3?'prospect':'active',created_at:time(-500-i*70)
  }))
  const deals=['Annual distribution','Enterprise rollout','Warehouse upgrade','Design retainer','Clinic expansion','Support renewal','Regional pilot','New location'].map((title,i)=>({
    id:'d'+i,title,value:[84000,64000,39000,24000,47500,32000,18000,16000][i],
    probability:[80,60,40,25,90,100,100,0][i],status:i<5?'open':i===7?'lost':'won',
    contact_id:'c'+i%6,assigned_to:'p'+i%3,close_date:nextDay([3,14,-2,42,9,-4,-8,-10][i]),created_at:time(-300-i*25)
  }))
  const tasks=['Review distribution proposal','Book a technical walkthrough','Share revised implementation plan','Confirm pilot requirements'].map((title,i)=>({
    id:'t'+i,title,priority:i===0?'high':'medium',due_date:nextDay(i-1)+'T00:00:00Z',status:i===1?'in_progress':'todo',
    linked_deal_id:'d'+i,linked_contact_id:'c'+i,assigned_to:'p0',created_at:time(-40)
  }))
  const leads=['New product line','Platform migration','Additional warehouse'].map((title,i)=>({
    id:'l'+i,title,stage:['qualified','proposal','prospect'][i],priority:'medium',value:[45000,60000,9800][i],
    contact_id:'c'+i,assigned_to:'p'+i,expected_close_date:nextDay(21+i*12),created_at:time(-60)
  }))
  const crm_cases=['Delivery address correction','Export missing a column','Update billing contact'].map((title,i)=>({
    id:'s'+i,title,case_no:1001+i,contact_id:'c'+i,assigned_to:'p'+i,created_by:'p0',
    priority:['critical','high','medium'][i],status:['open','in_progress','waiting'][i],
    description:['Please correct the shipping address before dispatch.','The region is missing from the latest file.','Please confirm which contact will receive invoices.'][i],
    created_at:time(-[5,11,8][i]),due_at:time([-1,1,16][i]),updated_at:time(-2)
  }))
  const crm_touchpoints=[{id:'a2',contact_id:'c1',kind:'call',body:'The buyer approved the budget and wants a pricing proposal and product demo.',created_at:time(-3),created_by:'p1'},
    {id:'a1',contact_id:'c0',kind:'meeting',body:'The procurement team requested a phased rollout.',created_at:time(-20),created_by:'p0'}]
  const meta={version:1,created_at:time(-84),updated_at:time(-72),created_by:'p0'}
  const products=[{...meta,id:'sku1',sku:'SUP-12',name:'Annual support',category:'Services',price:1200,tax:10,active:true,support_end:nextDay(90)},
    {...meta,id:'sku2',sku:'ONB-01',name:'Team onboarding',category:'Services',price:750,tax:5,active:true}]
  const campaigns=[{...meta,id:'cmp1',name:'Partner workshop',channel:'event',start:nextDay(-45),end:nextDay(-25),cost:4500}]
  leads[0]={...leads[0],industry:'Food',source:'Event',campaign_id:'cmp1'}
  leads.push({...meta,id:'l3',title:'Regional pilot',contact_id:'c0',assigned_to:'p0',stage:'qualified',value:18000,priority:'medium',
    created_at:time(-850),converted_at:deals[6].created_at,industry:'Food',source:'Event',campaign_id:'cmp1'})
  deals[6].lead_id='l3'
  deals[5].deal_type='existing_business'
  const meetings=[{...meta,id:'mt1',title:'Partner rollout review',locality:'Pune',territory:'West',start:time(3),status:'planned',assigned_to:'p0',contact_id:'c0'},
    {...meta,id:'mt2',title:'Site assessment',locality:'Mumbai',territory:'West',start:time(-28),status:'completed',checked_at:time(-28),assigned_to:'p1',contact_id:'c1',lead_id:'l1'}]
  const solutions=[{...meta,id:'kb1',title:'Correct a shipping address',product_id:'sku1',body:'Confirm the new address with the account owner. Check whether dispatch has started before updating the shipping request.'}]
  Object.assign(crm_cases[0],{solution_id:'kb1',product_id:'sku1',origin:'phone'})
  const vendors=[{...meta,id:'v1',name:'Eastway Services',email:'team@example.invalid'}]
  const line={...priceLine(1200,2,10,10),product_id:'sku1',name:products[0].name,sku:'SUP-12',quantity:2,discount:10,tax:10,price:1200}
  const baseDoc={...meta,...priceLine(1200,2,10,10),lines:[line],assigned_to:'p0',currency:'USD',issuer:'Summit Works',
    party:'Northstar Foods · Maya Shah',contact_id:'c0',deal_id:'d0'}
  const quotes=[{...baseDoc,id:'qt1',title:'QT-1001',status:'accepted'},{...baseDoc,id:'qt2',title:'QT-1002',status:'sent'}]
  const orders=[{...baseDoc,id:'so1',source_id:'qt1',title:'SO-1001',status:'confirmed'}]
  const invoices=[{...baseDoc,id:'inv1',source_id:'so1',title:'INV-1001',status:'sent',due_date:nextDay(-2)}]
  const purchases=[{...baseDoc,id:'po1',title:'PO-1001',status:'ordered',vendor_id:'v1',deal_id:null,party:vendors[0].name}]
  for(const [i,result] of ['clicked','opened','bounced','replied'].entries()){
    crm_touchpoints.push({...meta,id:'e'+i,kind:'email',template:i%2?'Welcome':'Pilot follow-up',result,module:'leads',body:'Follow-up on the partner event.',contact_id:'c'+i})
  }
  const approvals=[{...meta,id:'demo-request',created_by:'p1',reviewer:'p0',title:'Approve the Northstar pilot discount',details:'Review the proposed 10% discount before the next call.',status:'pending'}]
  const messages=[{...meta,id:'demo-message',recipient:'p0',created_by:'p1',body:'Can you review the pilot proposal in Workqueue before the call?'}]
  return {...empty(),approvals,messages,products,quotes,orders,invoices,vendors,purchases,solutions,meetings,campaigns,contacts,profiles,deals,tasks,leads,crm_cases,crm_touchpoints,crm_case_messages:[]}
}
