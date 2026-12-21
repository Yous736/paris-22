const C='paris22-v2';
const IMG=['hero','gl','marche','champs','choiseul','tuileries','arc','vendome','faubourg','junk','junkb','popeyes','chik','gumbo','delambre','puffy','disco','cleo','butcher'];
const CORE=['./','index.html','manifest.webmanifest','icon-192.png',...IMG.map(n=>'img/'+n+'.jpg')];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
 // Page : réseau d'abord (toujours la dernière version), cache si hors ligne. Images : cache d'abord.
 if(r.mode==='navigate'){e.respondWith(fetch(r).then(x=>{const y=x.clone();caches.open(C).then(c=>c.put(r,y));return x}).catch(()=>caches.match(r).then(h=>h||caches.match('index.html'))));return}
 e.respondWith(caches.match(r).then(h=>h||fetch(r).then(x=>{if(x.ok){const y=x.clone();caches.open(C).then(c=>c.put(r,y))}return x})))});
