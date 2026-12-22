import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {MemoryRouter} from 'react-router-dom'
import {templates} from '../lib/reports.js'
import {OperationsDialog} from '../ui/Operations.jsx'
import RecordDialog from '../ui/RecordDialog.jsx'
import {Edit} from '../ui/Sales.jsx'
import {exampleWorkspace} from '../lib/workspaceDemo.js'
import Root from '../App.jsx'
import assert from 'node:assert/strict'
const checks={'/':'AI briefing','/accounts':'Customer directory','/accounts?id=c0':'Timeline','/contacts':'New contact','/leads':'Qualify','/deals':'Negotiation','/forecast':'Win rate','/forecast?id=d0':'Next steps','/tasks':'Review distribution proposal','/cases':'Delivery address correction','/cases?id=s0':'Conversation','/assistant':'Purchase interest','/team':'Team directory','/settings':'Workflow rules'}
Object.assign(checks,{
  '/agent':'Web lead finder',
  '/sync':'Offline editing','/documents':'Attach a document','/queue':'Overdue invoice','/meetings':'Partner rollout review','/meetings?id=mt1':'Check in',
  '/campaigns':'Partner workshop','/products':'Annual support','/vendors':'Eastway Services',
  '/solutions':'Correct a shipping address','/solutions?id=kb1':'Confirm the new address',
  '/quotes':'QT-1001','/quotes?id=qt2':'Accept quote','/orders':'SO-1001','/orders?id=so1':'Open INV-1001',
  '/invoices':'Overdue','/invoices?id=inv1':'Mark paid','/purchases':'PO-1001','/purchases?id=po1':'Mark received',
  '/reports':'36 of 36 reports','/reports?id=custom':'Custom report'
})
for(const t of templates)checks['/reports?id='+encodeURIComponent(t.title)]='source records'
for(const [page,text] of Object.entries(checks)){
  const html=renderToStaticMarkup(createElement(MemoryRouter,{initialEntries:[page]},createElement(Root)))
  assert.ok(html.includes(text),'Render failed '+page)
  if(page==='/')for(const title of ['Revenue outlook','My schedule','Team messages','Take a guided tour'])assert.ok(html.includes(title))
  if(page==='/queue')assert.ok(html.includes('Approve the Northstar pilot discount'))
  if(page==='/cases')assert.ok(html.includes('New case')&&html.includes('Owner'))
}
const m={...exampleWorkspace(),now:Date.now(),owner:()=> 'Owner',contact:()=> 'Contact',company:{currency:'USD'},admin:true,actor:'p0'}
const forms=[
  ...['organizations','products','meetings','vendors','campaigns','solutions','quotes','purchases'].map(type=>[OperationsDialog,{type}]),
  [OperationsDialog,{type:'orders',source:m.quotes[0]}],[OperationsDialog,{type:'invoices',source:m.orders[0]}],
  [OperationsDialog,{type:'transition',row:m.quotes[0],title:'Confirm'}],
  ...['quotes','orders','invoices','purchases'].map(type=>[OperationsDialog,{type,row:m[type][0]}]),
  ...['leads','contacts','tasks','deals'].map(type=>[Edit,{type}]),
  ...['convert','case','activity','task'].map(type=>[RecordDialog,{type,lead:{title:'Test',value:0}}])
]
for(const [Component,dialog] of forms){
  const markup=renderToStaticMarkup(createElement(Component,{dialog,m,close(){}}))
  assert.ok(markup.includes('<form'),dialog.type)
}
console.log('Verified '+forms.length+' forms')
console.log('Verified '+Object.keys(checks).length+' CRM views')
