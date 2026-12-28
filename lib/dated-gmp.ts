import {plain,rows,tables} from './legacy-market';
import {watchFallback} from './ipowatch-gmp';

const key=(s:string)=>s.toLowerCase().replace(/\b(?:ipo|limited|ltd|sme|nse|bse)\b/g,'').replace(/[^a-z0-9]/g,'');

export function dailyQuotes(html:string,issue:{name:string,price:number,openDate:string}) {
  const heading=plain(html.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/i)?.[0]||'');
  if(key(heading.replace(/(?:IPO )?GMP Today$/i,''))!==key(issue.name)) return [];
  const price=plain(html.split('<h1').slice(1).join(' ')).match(/(?:Upper issue price|Issue Price)\s*₹\s*([\d,.]+)/i);
  if(!price || Number(price[1].replace(/,/g,''))!==issue.price) return [];
  const days=new Map<string,{isoDate:string,gmp:number,time:string,stamp:number}>();
  for(const table of tables(html)){
    const [header,...body]=rows(table);
    if(!header || !/^(Recorded at|Date)$/i.test(plain(header[0])) || plain(header[1]||'')!=='GMP') continue;
    for(const row of body){
      const stamp=row[0]?.match(/datetime="([^"]+)"/i)?.[1];
      const value=plain(row[1]||'').replace(/−/g,'-').match(/^([+-]?)₹\s*([\d,]+(?:\.\d+)?)$/);
      if(!stamp || !value || !Number.isFinite(Date.parse(stamp))) continue;
      const instant=new Date(stamp);
      const isoDate=instant.toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'});
      if(Math.abs(Date.parse(isoDate)-Date.parse(issue.openDate))>90*86400000 || instant.getTime()>Date.now()) continue;
      if((days.get(isoDate)?.stamp??0)>=instant.getTime()) continue;
      const time=stamp.includes('T')?instant.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'}):'Not supplied';
      days.set(isoDate,{isoDate,time,gmp:Number(value[1]+value[2].replace(/,/g,'')),stamp:instant.getTime()});
    }
  }
  // A dated, explicit flat indication can exist without a trading history.
  if(!days.size && html.includes('No grey market activity')){
    const summary=plain(html.match(/<h1[^>]*>[\s\S]{0,4000}/i)?.[0]||'');
    const report=summary.match(/GMP is ₹0(?:\.00)? \(0(?:\.0+)?% over the upper price band of ₹([\d,]+)\) as of (\d{1,2} [A-Za-z]{3} \d{4}),/);
    if(report && Number(report[1].replace(/,/g,''))===issue.price){
      const stamp=Date.parse(report[2]+' UTC');
      if(stamp<=Date.now() && Math.abs(stamp-Date.parse(issue.openDate))<=90*86400000){
        const isoDate=new Date(stamp).toISOString().slice(0,10);
        days.set(isoDate,{isoDate,time:'No activity reported',gmp:0,stamp});
      }
    }
  }
  // Only attach a summary clock to the matching daily quote, never to older rows.
  const summary=plain(html.match(/<h1[^>]*>[\s\S]{0,5000}/i)?.[0]||'');
  const update=summary.match(/Last updated (\d{1,2} [A-Za-z]{3} \d{4}), (\d{1,2}:\d{2} [AP]M) IST/i);
  const premium=summary.match(/GMP is ([+-]?)₹([\d,.]+).*?as of (\d{1,2} [A-Za-z]{3} \d{4}),/i);
  if(update && premium && update[1]===premium[3]){
    const instant=new Date(update[1]+' '+update[2]+' GMT+0530');
    const point=days.get(instant.toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'}));
    if(point && point.time==='Not supplied' && instant.getTime()<=Date.now() && point.gmp===Number(premium[1]+premium[2].replace(/,/g,''))){
      point.time=instant.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'});
      point.stamp=instant.getTime();
    }
  }
  return [...days.values()];
}

// Verified publisher names for issues with different legal or trading names.
const publishers:Record<string,{slug:string,name:string}>={
  'ipogyani.com/maharaja-polyfab-ipo':{slug:'maharaja-polyfab',name:'Maharaja Polyfab'},
  'ipogyani.com/oswal-cables-ipo':{slug:'oswal-cables',name:'Oswal Cables'},
  'ipogyani.com/shriram-food-industry-ipo':{slug:'shriram-food-industry',name:'Shriram Food Industry'},
  'ipogyani.com/neptune-holidays-ipo':{slug:'neptune-holidays',name:'Neptune Holidays'},
  'ipogyani.com/ndr-invit-trust-invit':{slug:'ndr-invit-trust-not-for-retails-ipo',name:'NDR InvIT Trust (Not for Retails)'},
  'ipomaster.net/oyo-ipo':{slug:'oyo-ipo',name:'Oravel Stays (OYO IPO)'},
  'ipomaster.net/social-worth-technologies-ipo':{slug:'social-worth-technologies-ipo',name:'Social Worth Technologies (Fibe)'},
  'ipomaster.net/mehta-hitech-ipo':{slug:'mehta-hitech-industries-ipo',name:'Mehta Hitech Industries'},
};

async function publisher(issue:any,source:string,host:string){
  if(!issue.openDate || !issue.price || !/^[a-z0-9-]+$/.test(issue.slug)) return null;
  const alias=publishers[host+'/'+issue.slug];
  const slug=alias?.slug??issue.slug;
  const url='https://'+host+'/ipo/'+slug+'/gmp';
  const response=await fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5500),headers:{'User-Agent':'Mozilla/5.0'}});
  if(!response.ok) return null;
  const points=dailyQuotes(await response.text(),{...issue,name:alias?.name??issue.name});
  return points.length ? {url,source,points} : null;
}

export async function quoteSources(issue:any){
  const results=await Promise.all([
    watchFallback(issue).then(result=>result && {...result,source:'IPOWatch'}).catch(()=>null),
    publisher(issue,'IPOGyani','ipogyani.com').catch(()=>null),
    publisher(issue,'IPO Master','ipomaster.net').catch(()=>null),
  ]);
  return results.filter(result=>result!==null);
}
