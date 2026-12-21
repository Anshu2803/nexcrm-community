// Cache only the public app shell. Authenticated data belongs in the encrypted IndexedDB vault.
const version='nexcrm-shell-1.3-__BUILD__'
const files=['/offline.html','/app-192.png','/app-512.png','/','/manifest.webmanifest','/app-180.png','/app-maskable.png',/* ASSETS */]
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(version).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting()))
})
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('nexcrm-reconnect-')||k.startsWith('nexcrm-shell-'))&&k!==version)
    .map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
})
self.addEventListener('fetch',event=>{
  const {request}=event
  const url=new URL(request.url)
  if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).then(r=>{if(!r.ok)throw Error('Unavailable');return r})
      .catch(()=>caches.match('/',{cacheName:version})))
  }else if(files.includes(url.pathname)&&!url.search){
    event.respondWith(caches.match(url.pathname,{cacheName:version}).then(hit=>hit||fetch(request)))
  }
})
