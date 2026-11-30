import {getDb} from '../db';
import {market} from '../db/schema';
import {eq} from 'drizzle-orm';
export const KFIN_SITE='https://ipostatus.kfintech.com/';
const ENDPOINT='https://0uz601ms56.execute-api.ap-south-1.amazonaws.com/prod/api/query?type=pan';
// Official rendered selector verified 30 Oct 2026; used only if its script asset is unavailable.
// Personal allotment results are always queried live.
const LOTS:Record<string,{lotSize:number;lotSourceUrl:string}>={
'72794313091':{lotSize:100,lotSourceUrl:'https://ipowatch.in/bls-polymers-ipo/'},
'78061126051':{lotSize:12,lotSourceUrl:'https://ipowatch.in/jio-platforms-ipo/'},
'15211216040':{lotSize:21,lotSourceUrl:'https://zerodha.com/ipo/415797/tonbo-imaging/'},
'47651989560':{lotSize:2000,lotSourceUrl:'https://ipowatch.in/sollfege-smart-electronics-ipo/'},
'32261845640':{lotSize:51,lotSourceUrl:'https://ipowatch.in/fusion-cx-ipo/'},
'75524247020':{lotSize:2000,lotSourceUrl:'https://ipowatch.in/vaibhav-vyapaar-ipo/'},
'29931891190':{lotSize:99,lotSourceUrl:'https://ipowatch.in/zetwerk-ipo/'}};
const withLots=(ipos:any[])=>ipos.map(i=>({...i,...LOTS[i.clientId]}));
const VERIFIED={verifiedAt:'2026-10-30T16:53:00Z',ipos:[
{name:'BLS POLYMERS LIMITED',clientId:'72794313091'},
{name:'LIGHTHOUSE COMMUNITIES FOUNDATION ZCZP OCTOBER 2026',clientId:'78094207710'},
{name:'JIO PLATFORMS LIMITED',clientId:'78061126051'},
{name:'SOLLFEGE SMART ELECTRONICS LIMITED',clientId:'47651989560'},
{name:'TONBO IMAGING INDIA LIMITED',clientId:'15211216040'},
{name:'FUSION CX LIMITED',clientId:'32261845640'},
{name:'VAIBHAV VYAPAAR LIMITED',clientId:'75524247020'},
{name:'ZETWERK MANUFACTURING BUSINESSES LIMITED',clientId:'29931891190'}]};
export type KfinResult={status:'Allotted'|'Not allotted'|'No application found'|'Could not verify';shares:number|null;appliedShares:number|null;message:string;checkedAt:string;source:'KFintech';clientId:string;ipoId:string;ipoName:string;panId:string;lotSize:number|null;lotsAllotted:number|null};
export function parseCatalogue(source:string){const markers=[...source.matchAll(/(?:"|\\")clientId(?:"|\\")/g)];for(const marker of markers){const index=marker.index!,start=source.lastIndexOf('[',index);if(start<0||index-start>50000)continue;let depth=0,quoted=false,escaped=false;for(let i=start;i<Math.min(source.length,start+200000);i++){const c=source[i];if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;}else if(c==='"')quoted=true;else if(c==='[')depth++;else if(c===']'&&--depth===0){try{const data=JSON.parse(source.slice(start,i+1));if(Array.isArray(data)){const ipos=data.filter(x=>x&&/^\d{3,20}$/.test(String(x.clientId))&&typeof x.name==='string').map(x=>({clientId:String(x.clientId),name:x.name.trim().slice(0,160)}));if(ipos.length)return ipos;}}catch{}break;}}}throw Error('KFintech IPO list unavailable');}
async function discover(){const r=await fetch(KFIN_SITE,{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('Portal unavailable');const h=await r.text(),asset=h.match(/(?:\.\/)?(static\/js\/main\.[A-Za-z0-9]+\.js)/)?.[1];if(!asset)throw Error('Portal format changed');const js=await fetch(new URL(asset,KFIN_SITE).href,{headers:{Accept:'*/*',Referer:KFIN_SITE,'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'},signal:AbortSignal.timeout(10000)});if(!js.ok)throw Error('Portal script unavailable');const body=await js.text();if(body.length>6000000||body.trimStart().startsWith('<'))throw Error('Portal script unavailable: '+js.status+' '+js.headers.get('content-type')+' '+body.length);return parseCatalogue(body);}
export const KFIN_REFRESH_MS=60*60*1000;
export function catalogueFallback(previous:any){return previous?.ipos?.length&&Date.parse(previous.verifiedAt)>=Date.parse(VERIFIED.verifiedAt)?previous:{...VERIFIED,ipos:withLots(VERIFIED.ipos),catalogueMode:'verified-snapshot',sourceUrl:KFIN_SITE};}
export async function refreshCatalogue(previous:any,discoverList:()=>Promise<any[]>,now=new Date().toISOString()){
  try{return{ipos:withLots(await discoverList()),verifiedAt:now,lastAttemptedAt:now,catalogueMode:'live',sourceUrl:KFIN_SITE,stale:false,error:null};}
  catch(e){console.warn('KFintech catalogue discovery:',e instanceof Error?e.message:'Unknown error');return{...catalogueFallback(previous),lastAttemptedAt:now,stale:true,error:'KFintech’s current IPO list could not be verified. Showing the last verified list; new IPOs may be missing.'};}
}
export async function getKfinCatalogue(fresh=false){
  const db=getDb(),key='kfin-catalogue-v4';
  const row=await db.select().from(market).where(eq(market.key,key)).get();
  const legacy=row?null:await db.select().from(market).where(eq(market.key,'kfin-catalogue-v3')).get();
  const previous=row?JSON.parse(row.data):legacy?JSON.parse(legacy.data):null;
  if(!fresh&&previous&&Date.parse(previous.verifiedAt)>=Date.parse(VERIFIED.verifiedAt)&&Date.now()-Date.parse(previous.lastAttemptedAt)<KFIN_REFRESH_MS)return previous;
  const result=await refreshCatalogue(previous,discover),fetchedAt=result.lastAttemptedAt;
  await db.insert(market).values({key,data:JSON.stringify(result),fetchedAt}).onConflictDoUpdate({target:market.key,set:{data:JSON.stringify(result),fetchedAt}});
  return result;
}
function integer(value:any){if(typeof value==='number')return Number.isSafeInteger(value)&&value>=0?value:null;if(typeof value!=='string'||!value.trim())return null;const v=value.trim().replace(/,/g,'');if(!/^\d+(?:\.0+)?$/.test(v))return null;const n=Number(v);return Number.isSafeInteger(n)?n:null;}
type Parsed=Pick<KfinResult,'status'|'shares'|'appliedShares'|'message'>;
const unknown=(message='KFintech could not confirm a result. Please retry.'):Parsed=>({status:'Could not verify',shares:null,appliedShares:null,message});
const missing=():Parsed=>({status:'No application found',shares:null,appliedShares:null,message:'KFintech returned no application record for this PAN and IPO. This is not an unsuccessful allotment.'});
export function parseKfinResponse(httpStatus:number,body:any,expectedPan?:string):Parsed{
if(httpStatus===429)return unknown('KFintech is busy. Wait a minute before retrying.');
if(httpStatus===404&&body&&typeof body==='object'&&/^record\s+not\s+found$/i.test(String(body.error||'').trim()))return missing();
if(httpStatus<200||httpStatus>=300)return unknown('KFintech is temporarily unavailable. Please retry.');
if(!body||typeof body!=='object'||!Array.isArray(body.data))return unknown('KFintech returned an unfamiliar response. No allotment outcome was inferred.');
if(body.error&&String(body.error).trim()){if(/^record\s+not\s+found$/i.test(String(body.error).trim()))return missing();return unknown('KFintech returned an error. Please retry.');}if(body.success===false)return unknown('KFintech did not confirm this request. Please retry.');const records=body.data;if(!records.length)return missing();let total=0,applied=0,appliedKnown=true;
for(const row of records){if(!row||typeof row!=='object'||Array.isArray(row))return unknown();const rawPan=String(row.Pan_No||'').trim().toUpperCase();if(expectedPan&&/^[A-Z]{5}\d{4}[A-Z]$/.test(rawPan)&&rawPan!==expectedPan)return unknown('KFintech returned a record that did not match the requested PAN.');
const sentinel=[row.Name,row.Pan_No,row.Message].filter(v=>typeof v==='string').join(' ');if(records.length===1&&/no\s*record|not\s*found|not\s*applied|no\s*data/i.test(sentinel)&&integer(row.All_Shares)===null&&integer(row.App_Shares)===null)return missing();
const n=integer(row.All_Shares),a=integer(row.App_Shares);if(n===null)return unknown('KFintech has not supplied a usable allotted-share count. Please retry later.');if(a===null)appliedKnown=false;else applied+=a;total+=n;if(!Number.isSafeInteger(total)||!Number.isSafeInteger(applied))return unknown();}
if(total>0)return{status:'Allotted',shares:total,appliedShares:appliedKnown?applied:null,message:'KFintech confirmed allotted shares.'};
if(appliedKnown&&applied>0)return{status:'Not allotted',shares:0,appliedShares:applied,message:'Application found; KFintech reported zero allotted shares.'};
return unknown('KFintech has not supplied enough information to confirm the allotment.');}
export async function lookupKfin(pan:string,ipo:{clientId:string;name:string;lotSize?:number},panId:string):Promise<KfinResult>{let parsed:Parsed;try{let response=await fetch(ENDPOINT,{headers:{accept:'application/json',reqparam:pan,client_id:ipo.clientId},signal:AbortSignal.timeout(16000)});if(response.status===502||response.status===503)response=await fetch(ENDPOINT,{headers:{accept:'application/json',reqparam:pan,client_id:ipo.clientId},signal:AbortSignal.timeout(12000)});const raw=await response.text();let body:any;try{body=raw.length<500000?JSON.parse(raw):null;}catch{body=null;}parsed=parseKfinResponse(response.status,body,pan);}catch{parsed=unknown('KFintech did not respond in time. Please retry.');}const lotSize=ipo.lotSize||null,lotsAllotted=lotSize&&parsed.shares!=null&&parsed.shares%lotSize===0?parsed.shares/lotSize:null;return{...parsed,lotSize,lotsAllotted,source:'KFintech',checkedAt:new Date().toISOString(),clientId:ipo.clientId,ipoId:'kfin:'+ipo.clientId,ipoName:ipo.name,panId};}
