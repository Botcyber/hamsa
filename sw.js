self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{});
self.addEventListener('push',function(e){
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
  // resolve against the app root, never against this worker's own sw.js url
  var target;
  try { target=new URL(raw, self.location.origin + '/').href; } catch(err){ target=self.location.origin + '/#/notifications'; }
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(list){
    for(var i=0;i<list.length;i++){
      if(list[i].url.indexOf(self.location.origin)===0){ list[i].focus(); if(list[i].navigate){ return list[i].navigate(target).catch(function(){ return self.clients.openWindow(target); }); } return; }
    }
    return self.clients.openWindow(target);
  }));
});

