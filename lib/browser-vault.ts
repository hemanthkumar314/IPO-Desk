type VaultState={pans:any[];watchlist:string[];results:any[];preferences:Record<string,boolean>};
const empty=():VaultState=>({pans:[],watchlist:[],results:[],preferences:{gmp:true,dates:true,allotments:true}});
let opened:Promise<IDBDatabase>|null=null;
function db(){if(!opened)opened=new Promise((resolve,reject)=>{const r=indexedDB.open('ipo-desk-private-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('vault');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('Browser storage is unavailable. Allow site storage to save PANs.'));});return opened;}
async function readKey(database:IDBDatabase){return new Promise<CryptoKey|undefined>((resolve,reject)=>{const r=database.transaction('vault').objectStore('vault').get('key');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function key(database:IDBDatabase){const old=await readKey(database);if(old)return old;const generated=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);return new Promise<CryptoKey>((resolve,reject)=>{const tx=database.transaction('vault','readwrite'),store=tx.objectStore('vault'),r=store.get('key');let chosen=generated;r.onsuccess=()=>{if(r.result)chosen=r.result;else store.put(generated,'key');};tx.oncomplete=()=>resolve(chosen);tx.onerror=()=>reject(tx.error);});}
async function read(database:IDBDatabase,k:CryptoKey){const blob:any=await new Promise((resolve,reject)=>{const r=database.transaction('vault').objectStore('vault').get('account');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});if(!blob)return empty();try{return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:blob.iv},k,blob.bytes))) as VaultState;}catch{throw Error('This browser’s saved data could not be decrypted. It has been preserved.');}}
async function write(database:IDBDatabase,k:CryptoKey,d:VaultState){const iv=crypto.getRandomValues(new Uint8Array(12)),bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(d)));await new Promise<void>((resolve,reject)=>{const tx=database.transaction('vault','readwrite');tx.objectStore('vault').put({iv,bytes},'account');tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}
async function run(b?:any){const database=await db(),k=await key(database),d=await read(database,k);
if(b){if(b.action==='addPan'){const pan=String(b.pan||'').trim().toUpperCase(),label=String(b.label||'').trim();if(!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)||!label||label.length>60)throw Error('Enter a valid PAN and a name (up to 60 characters).');if(d.pans.some(p=>p.pan===pan))throw Error('This PAN is already saved.');if(d.pans.length>=30)throw Error('Maximum 30 PANs.');d.pans.push({id:crypto.randomUUID(),label,pan,masked:pan.slice(0,2)+'••••••'+pan.slice(-2)});}
else if(b.action==='copyPan'){const p=d.pans.find(p=>p.id===b.id);if(!p)throw Error('PAN not found');return{pan:p.pan};}
else if(b.action==='deletePan'){d.pans=d.pans.filter(p=>p.id!==b.id);d.results=d.results.filter(r=>r.panId!==b.id);}
else if(b.action==='watch')d.watchlist=d.watchlist.includes(b.id)?d.watchlist.filter(id=>id!==b.id):[...d.watchlist,b.id];
else if(b.action==='preferences'){for(const k of ['gmp','dates','allotments'])if(typeof b.preferences?.[k]==='boolean')d.preferences[k]=b.preferences[k];}
else if(b.action==='registrarResult'){
  const r=b.result;
  const validSource=r?.source==='MUFG'?/^mufg:\d+$/.test(r.ipoId):r?.source==='KFintech'&&/^kfin:\d+$/.test(r.ipoId);
  if(!validSource||!d.pans.some(p=>p.id===r.panId)||!['Allotted','Not allotted','No application found'].includes(r.status))throw Error('Invalid registrar result');
  if(r.shares!=null&&(!Number.isSafeInteger(r.shares)||r.shares<0))throw Error('Invalid share count');
  d.results=d.results.filter(x=>!(x.ipoId===r.ipoId&&x.panId===r.panId));
  d.results.push({ipoId:r.ipoId,ipoName:String(r.ipoName).slice(0,160),panId:r.panId,status:r.status,shares:r.shares,appliedShares:r.appliedShares,lotSize:r.lotSize,lotsAllotted:r.lotsAllotted,updatedAt:r.checkedAt,source:r.source});
}
else if(b.action==='result'){if(!d.pans.some(p=>p.id===b.panId)||!['Allotted','Not allotted','Pending','No application found'].includes(b.status))throw Error('Invalid result');const shares=b.shares==null||b.shares===''?null:Number(b.shares);if(shares!==null&&(!Number.isInteger(shares)||shares<0||shares>10000000))throw Error('Invalid share quantity');d.results=d.results.filter(r=>!(r.ipoId===b.ipoId&&r.panId===b.panId));d.results.push({ipoId:b.ipoId,panId:b.panId,status:b.status,shares:b.status==='Allotted'?shares:null,updatedAt:new Date().toISOString(),source:'Manually recorded'});}
else throw Error('Unknown action');await write(database,k,d);}
return{...d,pans:d.pans.map(({pan,...p})=>p)};}
export async function browserAccount(body?:any):Promise<any>{if(typeof navigator==='undefined')return empty();if(navigator.locks)return navigator.locks.request('ipo-desk-vault',()=>run(body));if(body)throw Error('This browser cannot safely save private data. Use a current version of Chrome, Edge, Safari or Firefox.');return run();}
