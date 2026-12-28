import {buildPushPayload} from '@block65/webcrypto-web-push';
import {getDb} from '../db';import {market} from '../db/schema';import {eq,like,sql} from 'drizzle-orm';
import {encrypt,decrypt} from './pan';import {getMarket,getDetail} from './market';import {getKfinCatalogue} from './kfintech';
const settings=()=>process.env;
export const pushReady=()=>Boolean(settings().VAPID_PUBLIC_KEY && settings().VAPID_PRIVATE_KEY &&
  settings().VAPID_SUBJECT && settings().PAN_ENCRYPTION_KEY && settings().CRON_SECRET);
export const publicPushKey=()=>settings().VAPID_PUBLIC_KEY;
export async function deviceKey(token:string){if(!/^[a-f0-9]{64}$/.test(token))throw Error('Invalid device token');const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));return 'push-device:'+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');}
export function validSubscription(s:any){try{const u=new URL(s.endpoint);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(u.hostname)&&s.endpoint.length<2048&&/^[A-Za-z0-9_-]{87}$/.test(s.keys?.p256dh)&&/^[A-Za-z0-9_-]{22}$/.test(s.keys?.auth);}catch{return false;}}
async function read(key:string){const row=await getDb().select().from(market).where(eq(market.key,key)).get();return row?JSON.parse(await decrypt(JSON.parse(row.data).encrypted,key)):null;}
async function write(key:string,data:any){const encrypted=await encrypt(JSON.stringify(data),key),fetchedAt=new Date().toISOString();await getDb().insert(market).values({key,data:JSON.stringify({encrypted}),fetchedAt}).onConflictDoUpdate({target:market.key,set:{data:JSON.stringify({encrypted}),fetchedAt}});}
export async function updateDevice(token:string,input:any){const key=await deviceKey(token);if(input.action==='disable'){await getDb().delete(market).where(eq(market.key,key));return {enabled:false};}const old=await read(key);if(input.action==='status')return {enabled:!!old};
 if(!validSubscription(input.subscription))throw Error('Unsupported push subscription');
 const list=await getMarket(),allowed=new Set(list.ipos.map((i:any)=>i.id));
 const watchlist=Array.isArray(input.watchlist)?[...new Set(input.watchlist)].filter(i=>typeof i==='string'&&allowed.has(i)).slice(0,30):[];
 const data={...old,subscription:input.subscription,watchlist,preferences:{gmp:input.preferences?.gmp===true,dates:input.preferences?.dates===true,allotments:input.preferences?.allotments===true},updatedAt:new Date().toISOString(),sent:old?.sent||[],previous:old?.previous||{}};await write(key,data);
 if(input.action==='test'){const sent=await send(data.subscription,{title:'IPO Desk',body:'Background notifications are connected. Watched IPO alerts can now arrive while IPO Desk is closed.',tag:'ipo-desk-push-test'});if(!sent){await getDb().delete(market).where(eq(market.key,key));throw Error('The push service rejected this subscription. Re-enable notifications to reconnect.');}}
 return {enabled:true};
}
async function send(subscription:any,message:any) {
  const {VAPID_PUBLIC_KEY:publicKey,VAPID_PRIVATE_KEY:privateKey,VAPID_SUBJECT:subject}=settings();
  if (!publicKey || !privateKey || !subject) throw Error('Push is not configured');
  const payload=await buildPushPayload({data:message,options:{ttl:3600,urgency:'normal'}},subscription,{publicKey,privateKey,subject});
  const response=await fetch(subscription.endpoint,{...payload,redirect:'manual',signal:AbortSignal.timeout(15000)});
  if(response.status>=300&&response.status<400)throw Error('The push service redirected the request. Re-enable notifications to reconnect.');
  if(response.status===404||response.status===410)return false;
  if(!response.ok)throw Error('Push service returned '+response.status);
  return true;
}
const normalized=(s:string)=>s.toLowerCase().replace(/\blimited\b|\bltd\b|\bipo\b|[^a-z0-9]/g,'');
export function deviceEvents(device:any,ipos:any[],details:Record<string,any>,catalogue:any,now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);const part=(type:string)=>parts.find(p=>p.type===type)!.value;const date=part('year')+'-'+part('month')+'-'+part('day'),hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'}).format(now));const notes:any[]=[];const previous={...device.previous};
 for(const ipo of ipos){if(!device.watchlist.includes(ipo.id))continue;const dt=details[ipo.id];if(!dt||dt.stale||dt.error)continue;const reading=dt.history?.[0];
 if(device.preferences.gmp&&reading?.gmp!=null&&!reading.archived&&previous[ipo.id]!=null&&previous[ipo.id]!==reading.gmp)notes.push({id:ipo.id+':gmp:'+reading.date+':'+reading.time+':'+reading.gmp,ipoId:ipo.id,text:ipo.name+' GMP is now ₹'+reading.gmp});
 if(reading?.gmp!=null&&!reading.archived)previous[ipo.id]=reading.gmp;
 if(hour>=8)for(const [field,title,enabled] of [['openDate','opens today',device.preferences.dates],['closeDate','closes today',device.preferences.dates],['allotmentDate','has its scheduled allotment today',device.preferences.allotments]] as any[])if(enabled&&dt[field]===date)notes.push({id:ipo.id+':'+field+':'+date,ipoId:ipo.id,text:ipo.name+' '+title});
 if(device.preferences.allotments&&catalogue?.catalogueMode==='live'&&!catalogue.stale&&catalogue.ipos.some((i:any)=>normalized(i.name)===normalized(ipo.name)))notes.push({id:ipo.id+':kfin-published',ipoId:ipo.id,text:ipo.name+' is available for allotment checks on KFintech'});
 }return {notes:notes.filter(n=>!device.sent.includes(n.id)),previous};
}
async function runDispatch(){if(!pushReady())throw Error('Push is not configured');const db=getDb(),now=new Date().toISOString(),key='push-dispatch-lock';
 const lock=await db.insert(market).values({key,data:'{}',fetchedAt:now}).onConflictDoUpdate({target:market.key,set:{fetchedAt:now},setWhere:sql`${market.fetchedAt} < ${new Date(Date.now()-300000).toISOString()}`}).returning();if(!lock.length)return {busy:true};
 try{const rows=await db.select().from(market).where(like(market.key,'push-device:%')).limit(100),devices:any[]=[];for(const row of rows){try{devices.push({key:row.key,data:JSON.parse(await decrypt(JSON.parse(row.data).encrypted,row.key))});}catch{}}
 if(!devices.length)return {devices:0,sent:0};const list=await getMarket();if(list.stale)return {devices:devices.length,sent:0,sourceUnavailable:true};const ids=[...new Set<string>(devices.flatMap(d=>d.data.watchlist))].slice(0,30),details:Record<string,any>={};const queue=[...ids];async function next(){while(queue.length){const id=queue.shift()!;try{details[id]=await getDetail(id);}catch{}}}await Promise.all([next(),next(),next()]);let catalogue:any=null;try{catalogue=await getKfinCatalogue();}catch{}let sent=0,failed=0;
 for(const device of devices){try{const {notes,previous}=deviceEvents(device.data,list.ipos,details,catalogue);if(notes.length){const message={title:'IPO Desk',body:notes.slice(0,5).map(n=>n.text).join('\n'),tag:'ipo-desk-background',ipoId:notes[0].ipoId};if(!await send(device.data.subscription,message)){await db.delete(market).where(eq(market.key,device.key));continue;}sent++;}const current=await read(device.key);if(current)await write(device.key,{...current,previous,sent:[...new Set([...current.sent,...notes.map(n=>n.id)])].slice(-500)});}catch{failed++;}}
 return {devices:devices.length,sent,failed,checkedAt:new Date().toISOString()};
 }finally{await db.delete(market).where(eq(market.key,key));}
}

export async function dispatchPush(){const result=await runDispatch();if(!('busy' in result))await getDb().insert(market).values({key:'push-dispatch-status',data:JSON.stringify(result),fetchedAt:new Date().toISOString()}).onConflictDoUpdate({target:market.key,set:{data:JSON.stringify(result),fetchedAt:new Date().toISOString()}});return result;}
