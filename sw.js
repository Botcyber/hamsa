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
  var link=(e.notification.data&&e.notification.data.link)||'./';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(list){
    for(var i=0;i<list.length;i++){
      if(list[i].url.indexOf(self.location.origin)===0){ list[i].focus(); if(list[i].navigate){ list[i].navigate(link); } return; }
    }
    return self.clients.openWindow(link);
  }));
});

