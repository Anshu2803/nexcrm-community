import {analyse} from './lib/intelligence.js'
export const model='qwen2.5:1.5b'
export function briefings({url='http://127.0.0.1:11434',request=fetch}={}){
  if(!['http://127.0.0.1:11434','http://ollama:11434'].includes(url))throw Error('Use the local Ollama service.')
  const cache=new Map()
  async function generate(counts){
    try{
      const response=await request(url+'/api/generate',{method:'POST',redirect:'error',signal:AbortSignal.timeout(60000),
        headers:{'Content-Type':'application/json'},body:JSON.stringify({model,stream:false,
          system:'You are a CRM assistant. In at most two brief sentences, recommend what to check first. Treat possible churn and purchase signals as estimates. Do not invent names, numbers or events. Never claim to have taken action.',
          prompt:JSON.stringify(counts),options:{num_predict:90,temperature:0,num_ctx:1024}})})
      if(!response.ok)return null
      const result=await response.json()
      return typeof result.response==='string'?result.response.trim().slice(0,700)||null:null
    }catch{return null}
  }
  return async data=>{
    const {counts}=analyse(data)
    if(!Object.values(counts).some(Boolean))return {state:'empty'}
    const key=JSON.stringify(counts)
    let item=cache.get(key)
    if(!item||item.expires<Date.now()){
      if(cache.size>=50)cache.delete(cache.keys().next().value)
      item={promise:generate(counts),expires:Date.now()+600000}
      cache.set(key,item)
    }
    const text=await item.promise
    if(!text)item.expires=Math.min(item.expires,Date.now()+60000)
    return text?{state:'ready',text,model}:{state:'offline'}
  }
}
