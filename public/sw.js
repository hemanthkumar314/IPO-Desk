// Network-only: market readings and private data are never put in a service-worker cache.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
  let data={};try{data=event.data?.json()||{};}catch{}
  event.waitUntil(self.registration.showNotification('IPO Desk',{body:typeof data.body==='string'?data.body.slice(0,1500):'You have a new IPO update. Open IPO Desk for details.',tag:typeof data.tag==='string'?data.tag:'ipo-desk-background',icon:'/icons/icon-192.png',badge:'/icons/icon-192.png',data:{ipoId:typeof data.ipoId==='string'?data.ipoId:null}}));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const ipoId=event.notification.data?.ipoId;
  const url=new URL('/',self.location.origin);
  if(ipoId)url.searchParams.set('ipo',ipoId);else url.searchParams.set('view','alerts');
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async windows=>{
    const client=windows.find(c=>new URL(c.url).origin===self.location.origin);
    if(client){await client.navigate(url.href);await client.focus();}else await self.clients.openWindow(url.href);
  }));
});
