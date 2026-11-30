export async function phoneNotification(body:string,tag:string,ipoId?:string){
  if(!('Notification' in window)||Notification.permission!=='granted')throw Error('Allow notifications for IPO Desk in your browser settings.');
  if(!('serviceWorker' in navigator))throw Error('Open IPO Desk in Android Chrome to enable phone notifications.');
  await navigator.serviceWorker.register('/sw.js');
  const registration=await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>setTimeout(()=>reject(Error('Notification service is starting. Please try again.')),10000))]);
  await registration.showNotification('IPO Desk',{body,tag,icon:'/icons/icon-192.png',badge:'/icons/icon-192.png',data:{ipoId:ipoId||null},requireInteraction:false});
}
