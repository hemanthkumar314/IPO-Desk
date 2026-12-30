import {loadListings,masterPage,masterDetails} from './list-backup';
import {quoteSources} from './dated-gmp';
import {cached,previousReadings} from './legacy-market';
export {cached} from './legacy-market';
export const MASTER='https://www.investorgain.com/report/ipo-gmp-live/331/';
const ORIGIN='https://www.investorgain.com';
// Preserve existing record/watchlist IDs for IPOs verified in both providers.
const aliases:Record<string,string>={'2297':'vedant-poly-fabs-ipo-gmp-today','2241':'hgs-india-ipo-gmp-today','2371':'johnsoncab-electricals-ipo-gmp-today','1998':'vectras-enprocon-ipo-gmp-today','1965':'maxwell-engineering-solutions-ipo-gmp-today','2375':'antala-industries-ipo-gmp-today','1936':'bombay-coated-special-steels-ipo-gmp-grey-market-premium','2288':'mksons-fine-jewels-ipo-gmp-today','2017':'ajwa-projects-ipo-gmp-today','2393':'carver-roboweld-ipo-gmp-today','2356':'wiscon-industries-ipo-gmp-today','1642':'sfc-environmental-technologies-ipo-gmp-grey-market-premium','1849':'bls-polymers-ipo-gmp-grey-market-premium','1635':'eaaa-india-alternatives-ipo-gmp-today','2229':'core4-engineers-ipo-gmp-grey-market-premium'};
export const plain=(s:string)=>s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/&ndash;/g,'–').replace(/&minus;/g,'−').replace(/\s+/g,' ').trim();
const num=(v:any)=>{if(v==null||String(v).trim()==='')return null;const m=plain(String(v)).replace(/,/g,'').match(/[-−]?\d+(?:\.\d+)?/);return m?Number(m[0].replace('−','-')):null;};
function date(v:any,year=new Date().getFullYear()):string|null{if(!v)return null;let s=plain(String(v)).replace(/(\d)(st|nd|rd|th)\b/gi,'$1');if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.slice(0,10);if(/^\d{2}-\d{2}-\d{4}$/.test(s)){const [d,m,y]=s.split('-');return y+'-'+m+'-'+d;}if(!/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b/i.test(s))return null;if(!/\b\d{4}\b/.test(s))s+=' '+year;const d=new Date(s+' UTC');return Number.isFinite(d.valueOf())?d.toISOString().slice(0,10):null;}
function safeUrl(value:string){const u=new URL(value,ORIGIN);if(u.origin!==ORIGIN)throw Error('Invalid InvestorGain source');return u.href;}
async function html(url:string){const r=await fetch(safeUrl(url),{headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('InvestorGain returned '+r.status);const s=await r.text();if(s.length>6000000)throw Error('InvestorGain response too large');return s;}
function columnNames(row:string) {
  return [...row.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(cell =>
    plain(cell[1]).toLowerCase().replace(/[^a-z0-9]/g,'')
  );
}

function reportDate(value:string, after?:string|null) {
  const raw=plain(value).split('GMP:')[0].trim();
  const year=after ? Number(after.slice(0,4)) : new Date().getFullYear();
  const iso=date(raw,year);
  // A January refresh can still include December issues from the prior year.
  if (!after && iso && !/\b\d{4}\b/.test(raw)) {
    const delta=Date.parse(iso)-Date.now();
    if(delta>183*86400000) return date(raw,year-1);
    if(delta< -183*86400000) return date(raw,year+1);
  }
  if (after && iso && iso<after && !/\b\d{4}\b/.test(raw)) return date(raw,year+1);
  return iso;
}

export function parseList(source:string) {
  const result:any[]=[];
  for(const table of source.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    const rows=[...table[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
    const columns=rows.map(row=>columnNames(row[1])).find(names=>names.includes('updatedon')&&names.includes('boadt'));
    if(!columns) continue;
    const index=(...labels:string[])=>columns.findIndex(name=>labels.includes(name));
    const nameColumn=index('name','iponame');
    const priceColumn=index('price','ipoprice','issueprice');
    const gmpColumn=index('gmp','gmptoday','latestgmp');
    if(nameColumn<0 || priceColumn<0) continue;
    for(const row of rows) {
      const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(match=>match[1]);
      const read=(name:string)=>cells[index(name)]||'';
      const company=cells[nameColumn]||'';
      const link=company.match(/href=["']([^"']*\/(?:gmp|ipo)\/([^/]+)\/(\d+)\/)["'][^>]*>([\s\S]*?)<\/a>/i);
      if(!link) continue;
      safeUrl(link[1]);
      const sourceId=link[3];
      const price=num(cells[priceColumn]);
      const premium=plain(cells[gmpColumn]||'').split('(')[0];
      const gmp=/--/.test(premium)?null:num(premium);
      const flags=[...company.matchAll(/<span\b[^>]*>([\s\S]*?)<\/span>/gi)].map(m=>plain(m[1]));
      const openDate=reportDate(read('open'));
      const closeDate=reportDate(read('close'),openDate);
      const allotmentDate=reportDate(read('boadt'),closeDate||openDate);
      result.push({
        id:aliases[sourceId]||'ig-'+sourceId,sourceId,slug:link[2],name:plain(link[4]),
        type:/SME/i.test(plain(company))?'SME':'Mainboard',
        status:flags.some(f=>f==='O'||f==='CT')?'Open':flags.some(f=>f==='C'||f==='L')?'Closed':'Upcoming',
        price,gmp,gain:price&&gmp!=null?gmp/price*100:null,lotSize:num(read('lot')),
        openDate,closeDate,allotmentDate,listingDate:reportDate(read('listing'),allotmentDate||closeDate||openDate),
        updatedOn:plain(read('updatedon')),overallSubscription:num(read('sub')),
        url:safeUrl('/gmp/'+link[2]+'/'+sourceId+'/'),trend:'flat',source:'InvestorGain'
      });
    }
  }
  if(!result.length) throw Error('InvestorGain format changed: no IPO rows found');
  return result;
}
// Decode only JSON data carried by Next.js. Never execute source scripts.
export function parseResponse(source:string){const chunks:string[]=[];for(const m of source.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g)){try{const a=JSON.parse(m[1]);if(a[0]===1&&typeof a[1]==='string')chunks.push(a[1]);}catch{}}const s=chunks.join(''),marker=s.indexOf('"response":');if(marker<0)throw Error('InvestorGain IPO data not found');const start=marker+11;let depth=0,quoted=false,escaped=false;for(let i=start;i<s.length;i++){const c=s[i];if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;}else if(c==='"')quoted=true;else if(c==='{')depth++;else if(c==='}'&&--depth===0){const r=JSON.parse(s.slice(start,i+1));if(!r.ipoData?.length)throw Error('InvestorGain IPO data incomplete');return r;}}throw Error('InvestorGain IPO data incomplete');}
export function parseDetail(source:string,ipo:any){const r=parseResponse(source),d=r.ipoData[0];if(String(d.id)!==String(ipo.sourceId))throw Error('InvestorGain IPO identifier mismatch');const year=Number(String(d.issue_close_date||d.issue_open_date||new Date().getFullYear()).slice(0,4));const history=(r.gmpData||[]).map((g:any)=>{const iso=date(g.gmp_date,year);return {date:iso?new Date(iso+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',timeZone:'UTC'}):g.gmp_date,isoDate:iso,gmp:num(g.gmp),gain:num(g.gmp_percent_calc),time:quoteTime(g.last_updated||g.last_updated_gmp),trend:'flat'};}).sort((a:any,b:any)=>(b.isoDate||'').localeCompare(a.isoDate||''));for(let i=0;i<history.length-1;i++)history[i].trend=history[i].gmp>history[i+1].gmp?'up':history[i].gmp<history[i+1].gmp?'down':'flat';
 const bids=(r.biddingData?.ipoBiddingData||[]).filter((b:any)=>b.bid_date).sort((a:any,b:any)=>{const stamp=(v:any)=>Date.parse(String(v).replace(/(\d)(st|nd|rd|th)\b/gi,'$1')+' UTC')||0;return stamp(b.bid_date)-stamp(a.bid_date);});const latest=bids[0];const lotSize=num(d.market_lot_size),minimum=num(d.minimum_order_quantity);const base=ORIGIN+'/ipo/'+ipo.slug+'/'+ipo.sourceId+'/';
 return {source:'InvestorGain',lotSize,minLots:lotSize&&minimum?Math.max(1,minimum/lotSize):1,history,year,openDate:date(d.issue_open_date),closeDate:date(d.issue_extend_close_date)||date(d.issue_close_date),allotmentDate:date(d.timetable_boa_dt)||date(d.basic_of_allotment_dt),listingDate:date(d.timetable_listing_dt),priceBand:(num(d.issue_price_upper)||0)>0&&(num(d.issue_price_lower)||0)>0?'₹'+Number(d.issue_price_lower)+' to ₹'+Number(d.issue_price_upper)+' Per Share':d.issue_price?plain(d.issue_price)+' Per Share':null,price:num(d.issue_price_upper)||ipo.price,registrar:r.registrarInfo?.[0]?.registrar_name||null,registrarUrl:null,subscription:latest?{overall:num(latest.total),retail:num(latest.rii),period:'As of '+latest.bid_date}:null,subscriptionUrl:ORIGIN+'/subscription/'+ipo.slug+'/'+ipo.sourceId+'/',subscriptionFetchedAt:new Date().toISOString(),url:ipo.url,detailsUrl:base};}
type PremiumRow = {
  isoDate:string | null;
  date:string;
  gmp:number | null;
  gain:number | null;
  time:string;
  trend:string;
  source?:string;
  sourceUrl?:string;
  archived?:boolean;
  observedAt?:string;
};

function quoteTime(value:string) {
  const match=String(value||'').match(/(?:^|[T\s])(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AP]M)?\b/i);
  if(!match) return 'Not supplied';
  let hour=Number(match[1]);
  if(hour>23 || Number(match[2])>59 || Number(match[3]||0)>59 || (match[4] && (hour<1||hour>12))) return 'Not supplied';
  if(match[4]) hour=hour%12+(match[4].toUpperCase()==='PM'?12:0);
  return String(hour).padStart(2,'0')+':'+match[2]+(match[3]?':'+match[3]:'');
}

export function mergeGmp(ipo:any, detail:any, reports:Awaited<ReturnType<typeof quoteSources>>, prior:any[] = []) {
  const price=detail.price??ipo.price;
  const readings=new Map<string,PremiumRow>();
  const listing=detail.listingDate||ipo.listingDate;
  const opening=detail.openDate||ipo.openDate;
  const now=Date.now();
  const rank=(t:string)=>t==='Not supplied'?'':t.length===5?t+':00':t;
  const add=(point:Pick<PremiumRow,"isoDate"|"time"|"gmp"> & {gain?:number|null},source:string,sourceUrl:string,archived=false,observedAt?:string)=>{
    const {isoDate,gmp}=point;
    if(!isoDate || gmp==null || !Number.isFinite(gmp) || (listing && isoDate>listing)) return;
    const day=Date.parse(isoDate+'T00:00:00Z');
    if(!Number.isFinite(day) || new Date(day).toISOString().slice(0,10)!==isoDate || (opening && day<Date.parse(opening)-90*86400000)) return;
    const time=quoteTime(point.time);
    const clock=time==='Not supplied'?'00:00':time;
    if(Date.parse(isoDate+'T'+clock+'+05:30')>now) return;
    const existing=readings.get(isoDate);
    if(existing){
      // A date-only report cannot displace a timed quote. Prefer live data on exact ties.
      const order=rank(time).localeCompare(rank(existing.time));
      if(order<0 || (order===0 && (!existing.archived || archived))) return;
    }
    readings.set(isoDate,{
      isoDate,date:new Date(day).toLocaleDateString('en-GB',{day:'numeric',month:'long',timeZone:'UTC'}),
      gmp,gain:price>0?gmp/price*100:point.gain??null,time,source,sourceUrl,trend:'flat',
      ...(archived?{archived:true,observedAt}:{}),
    });
  };
  for(const point of detail.history) add(point,'InvestorGain',detail.detailsUrl||ipo.url);
  const reportDate=date(ipo.updatedOn?.split(/\s+\d{1,2}:/)[0],detail.year);
  if(ipo.gmp!=null && reportDate){
    add({isoDate:reportDate,gmp:ipo.gmp,time:ipo.updatedOn},'InvestorGain',ipo.url);
  }
  for(const report of reports){
    for(const point of report.points) add(point,report.source,report.url);
  }
  for(const saved of prior){
    if(saved.url!==ipo.url) continue;
    for(const point of saved.history||[]){
      const link=point.sourceUrl||(point.source===saved.watchSource?saved.watchUrl:null);
      add(point,point.source||'InvestorGain',link,true,point.observedAt||saved.fetchedAt);
    }
  }
  const history=[...readings.values()].sort((a,b)=>String(b.isoDate).localeCompare(String(a.isoDate)));
  for(let i=0;i<history.length-1;i++) {
    const current=history[i].gmp!, previous=history[i+1].gmp!;
    history[i].trend=current>previous?'up':current<previous?'down':'flat';
  }
  const latest=history[0];
  const watchUrl=latest?.source!=='InvestorGain'?latest?.sourceUrl:null;
  return {...detail,history,watchUrl,watchSource:latest?.source,price,lotSize:detail.lotSize??ipo.lotSize};
}

export const getMarket=()=>cached('investorgain:list:v3',async previous=>{
  const list=await loadListings(async()=>parseList(await html(MASTER)),masterPage,previous?.ipos);
  return {sourceUrl:MASTER,...list};
});
export async function getDetail(id:string) {
  const list=await getMarket();
  const ipo=list.ipos.find((entry:any)=>entry.id===id);
  if(!ipo) throw Error('IPO not found');
  const backupOnly=!ipo.sourceId || ipo.sourceId.startsWith('master-');
  const detailsUrl=backupOnly?ipo.masterUrl:safeUrl('/ipo/'+ipo.slug+'/'+ipo.sourceId+'/');
  const key='investorgain:detail:v8:'+ipo.sourceId;
  return cached(key,async()=>{
    const [detail,reports,prior]=await Promise.all([
      (async()=>{
        if(!backupOnly){
          const primary=await html(detailsUrl).then(page=>parseDetail(page,ipo)).catch(()=>null);
          if(primary) return primary;
        }
        if(ipo.masterUrl) return masterPage(ipo.masterUrl).then(page=>masterDetails(page,ipo)).catch(()=>null);
        return null;
      })(),
      quoteSources(ipo),
      previousReadings(['v8','v7','v6','v5','v4','v3','v2'].map(version=>'investorgain:detail:'+version+':'+ipo.sourceId)),
    ]);
    const base=detail??{history:[],url:ipo.url,detailsUrl,year:Number(ipo.openDate?.slice(0,4))||undefined};
    const result=mergeGmp(ipo,base,reports,prior);
    if(detail) return result;
    if(result.history[0]?.archived) return {...prior.find(p=>p.url===ipo.url),...result,error:'Showing the last known GMP.'};
    if(backupOnly) return {...result,error:'Some issue details are unavailable.'};
    if(!result.history.length) throw Error('No current company data');
    return {...result,source:result.history[0].source,error:'InvestorGain company details unavailable. Showing dated GMP quotes.'};
  });
}
