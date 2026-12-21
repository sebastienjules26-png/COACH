const VERSION = 'coach-v2';
const CACHE=VERSION+'-'+self.registration.scope;
const SHELL=['./','./index.html','./app.js','./install.js','./firebase-config.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/apple-touch-icon.png'];
const LIBS=[
 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js',
 'https://www.gstatic.com/firebasejs/9.22.0/firebase-auth-compat.js',
 'https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore-compat.js'
];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(SHELL.map(p=>new Request(p,{cache:'reload'})));
 await Promise.allSettled(LIBS.map(async u=>{const r=await fetch(u,{mode:'cors'});if(r.ok)await cache.put(u,r);}));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith('coach-')&&k.endsWith('-'+self.registration.scope)&&k!==CACHE).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET')return;
 const url=new URL(req.url);
 const isShell=url.origin===self.location.origin&&SHELL.some(p=>new URL(p,self.registration.scope).href===url.href);
 const isLib=LIBS.includes(url.href);
 const isFont=url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com';
 if(!isShell&&!isLib&&!isFont)return; // jamais les requêtes de données (Firebase)
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  if(isShell){ // réseau d'abord pour l'interface, cache si hors ligne
   try{const r=await fetch(req);if(r.ok)await cache.put(req,r.clone());return r;}catch(e){const s=await cache.match(req);if(s)return s;throw e;}
  }
  const s=await cache.match(req);if(s)return s;
  const r=await fetch(req);if(r.ok||r.type==='opaque')await cache.put(req,r.clone());return r;
 })());
});
self.addEventListener('message',e=>{if(e.data==='coach-update')self.skipWaiting();});
