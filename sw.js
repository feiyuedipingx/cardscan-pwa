const key='cardscan-20261230-2'
const files=['./','./cv.js','./scan.js','./heic.js','./app.js','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'].map(p=>new URL(p,self.registration.scope).href)
self.oninstall=e=>e.waitUntil((async()=>{
 const c=await caches.open(key)
 await Promise.all(files.map(async url=>{
 const r=await fetch(url,{cache:'reload',credentials:'same-origin'})
 if(!r.ok||r.redirected||url.endsWith('.js')&&!/javascript/.test(r.headers.get('content-type')))throw Error('Invalid install asset')
 await c.put(url,r)
 }))
 await self.skipWaiting()
})())
self.onactivate=e=>e.waitUntil((async()=>{for(let name of await caches.keys())if(name.startsWith('cardscan-')&&name!==key)await caches.delete(name);await clients.claim()})())
self.onmessage=e=>e.waitUntil((async()=>{let c=await caches.open(key);let list=await c.keys();e.ports[0].postMessage(files.every(f=>list.some(r=>r.url===f)))})())
self.onfetch=e=>{
 let u=new URL(e.request.url)
 if(e.request.method!=='GET'||u.origin!==location.origin)return
 let url=u.origin+u.pathname
 if(url===new URL('index.html',self.registration.scope).href)url=files[0]
 if(files.includes(url))e.respondWith(caches.open(key).then(c=>c.match(url)).then(r=>r||fetch(e.request)))
}
