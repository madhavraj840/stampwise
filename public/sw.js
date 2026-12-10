// Push only: no offline caching.
// Shops: a push says "a stamp request arrived"; open dashboards sync, otherwise show a notification.
// Customers: a push {t:'msg'} is a message from a shop they joined; it opens their card.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>e.waitUntil((async()=>{
  let d={};try{d=e.data?e.data.json():{}}catch{}
  if(d.t==='msg')return self.registration.showNotification(String(d.title||'').slice(0,80),{body:String(d.body||'').slice(0,200),data:{url:d.url||'/card'}});
  const wins=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  wins.forEach(w=>w.postMessage({t:'sync'}));
  if(!wins.some(w=>w.visibilityState==='visible'))await self.registration.showNotification('New stamp request',{body:'A customer is waiting for a stamp.',tag:'stamp-req',renotify:true,data:{url:'/shop'}});
})()));
self.addEventListener('notificationclick',e=>{e.notification.close();const url=e.notification.data?.url||'/shop';e.waitUntil((async()=>{
  const path=new URL(url,self.location.origin).pathname,w=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).find(c=>new URL(c.url).pathname===path);
  if(w){await w.focus();if(url.includes('#'))w.navigate?.(url).catch(()=>{});return}
  return self.clients.openWindow(url);
})())});
