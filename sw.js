const C='cal-v37',FBC='firebase-13.4.0',F=['./','./index.html','./style.css','./app.js','./recipes.js','./shop.js','./nav.js','./markt.js','./bonparse.js','./bonscan.js','./pdfbon.js','./bon.js','./aanbodparse.js','./aanbodnet.js','./lijstprijs.js','./aanbodscan.js','./aanbod.js','./prijsvergelijk.js','./fotos.js','./samen.js','./foods.js','./foods2.js','./macros.js','./manifest.webmanifest','./icon-180.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==FBC&&x!=='cal-prijzen'&&x!=='cal-aanbodnet').map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  // Firebase-bibliotheek voor Samen delen: een vaste versie, dus eenmaal binnen bewaren, ook voor zonder bereik
  if(e.request.url.startsWith('https://www.gstatic.com/firebasejs/13.4.0/')){
    e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(res.ok){const c=res.clone();caches.open(FBC).then(x=>x.put(e.request,c))}return res})));return}
  if(!e.request.url.startsWith(self.location.origin))return;
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(C).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)))});
