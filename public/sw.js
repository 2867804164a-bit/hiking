const cacheName='trailpack-shell-compact-v1';
const files=['/','/index.html','/app.js','/center.js','/ui.js','/atlas.js','/globe.js','/routes.json','/earth-texture.png','/world-land.svg','/season-south.jpg','/season-west.jpg','/season-credits.txt','/season-spring.jpg','/season-summer.jpg','/season-autumn.jpg','/season-winter.jpg','/community.js','/packs.js','/style.css','/ridge.jpg','/catalog.json','/mark.svg','/app.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('trailpack-shell-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!(files.includes(u.pathname)||/^\/(?:diagram|photo)-[a-zA-Z0-9_-]+\.webp$/.test(u.pathname)))return;
 e.respondWith(fetch(e.request).then(async r=>{if(r.ok){const c=await caches.open(cacheName);await c.put(e.request,r.clone());}return r;}).catch(()=>caches.match(e.request)));
});