const CACHE = 'hamsa-shell-my5az4u0';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './icon-512-maskable.png'];
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    try { const c = await caches.open(CACHE); await c.addAll(SHELL); } catch(err) {}
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.indexOf('hamsa-shell-') === 0 && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url; try { url = new URL(req.url); } catch(err) { return; }
  if (url.origin !== self.location.origin) return;                 // supabase وغيرها: شبكة بس
  const p = url.pathname;
  if (p.indexOf('/rest/') === 0 || p.indexOf('/auth/') === 0 || p.indexOf('/storage/') === 0 || p.indexOf('/functions/') === 0) return; // بيانات المستخدم: شبكة بس
  if (p.indexOf('/dorak') === 0 || p.indexOf('/admin') === 0 || p.indexOf('/app') === 0 || p.indexOf('/frames') === 0) return; // مسارات مش بتاعت همسة: شبكة بس
  const isDoc = req.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html';
  if (isDoc) {
    // الصفحة: الشبكة الأول (عشان التحديث يوصل) والكاش بديل لو النت وقع
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req, { cache: 'no-store' });
        if (p === '/' || p === '/index.html') { const c = await caches.open(CACHE); try { c.put('./index.html', fresh.clone()); } catch(err) {} }
        return fresh;
      } catch(err) {
        const c = await caches.open(CACHE);
        return (await c.match('./index.html')) || (await c.match('./')) || Response.error();
      }
    })());
    return;
  }
  const ASSET_EXT = ['.png','.webp','.jpg','.jpeg','.svg','.ico','.webmanifest'];
  if (ASSET_EXT.some(function(x){ return p.slice(-x.length) === x; }) || p === '/manifest.webmanifest') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req);
      if (hit) return hit;
      const fresh = await fetch(req);
      try { c.put(req, fresh.clone()); } catch(err) {}
      return fresh;
    })());
  }
});
self.addEventListener('push', function(e){
  var d={};
  try{ d=e.data.json(); }catch(err){ try{ d={title:'همسة',body:e.data.text()}; }catch(e2){ d={title:'همسة',body:'وصلتك حاجة جديدة'}; } }
  e.waitUntil(self.registration.showNotification(d.title||'همسة',{
    body:d.body||'', icon:'icon-192.png', badge:'icon-192.png', dir:'rtl', lang:'ar',
    tag:'hamsa', renotify:true, data:{link:d.link||'./'}
  }));
});
self.addEventListener('notificationclick',function(e){
  e.notification.close();
  var raw=(e.notification.data&&e.notification.data.link)||'/#/notifications';
  var target;
  try { target=new URL(raw, self.location.origin + '/').href; } catch(err){ target=self.location.origin + '/#/notifications'; }
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(list){
    for(var i=0;i<list.length;i++){
      if(list[i].url.indexOf(self.location.origin)===0){ list[i].focus(); if(list[i].navigate){ return list[i].navigate(target).catch(function(){ return self.clients.openWindow(target); }); } return; }
    }
    return self.clients.openWindow(target);
  }));
});
