import {plain,rows,tables} from './legacy-market';

const origin='https://ipomaster.net';
export const directory=origin+'/all-ipos';

function company(name:string){
  return name.toLowerCase().replace(/\([^)]*\)/g,'').replace(/\b(ipo|ltd|limited|sme)\b/g,'').replace(/[^a-z0-9]/g,'');
}

export function backupRows(page:string){
  const issues=[];
  for(const table of tables(page)){
    const [head,...body]=rows(table);
    const columns=head?.map(cell=>plain(cell).toLowerCase())||[];
    const name=columns.indexOf('company'), dates=columns.indexOf('dates'), price=columns.indexOf('price band');
    const sub=columns.indexOf('subs.'), status=columns.indexOf('status');
    if(Math.min(name,dates,price,status)<0) continue;
    for(const cells of body){
      const companyCell=cells[name]||'';
      const link=companyCell.match(/href="(?:https:\/\/ipomaster\.net)?\/ipos\/([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/a>/i);
      const [openDate,closeDate]=[...(cells[dates]||'').matchAll(/datetime="(\d{4}-\d\d-\d\d)"/g)].map(m=>m[1]);
      if(!link || !openDate || !closeDate || openDate>closeDate) continue;
      if([openDate,closeDate].some(d=>!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)) continue;
      const slug=link[1], nameText=plain(link[2]).replace(/\s+IPO$/i,'');
      const band=plain(cells[price]||'').replace(/,/g,'').match(/\d+(?:\.\d+)?/g);
      const subscription=plain(cells[sub]||'').replace(/,/g,'').match(/([\d.]+)x/i);
      const type=/\bSME\b/i.test(plain(companyCell))?'SME':'Mainboard';
      issues.push({slug,name:nameText,type,openDate,closeDate,url:origin+'/ipos/'+slug,
        price:band?Number(band[band.length-1]):null,overallSubscription:subscription?Number(subscription[1]):null,
        status:/listed|closed/i.test(plain(cells[status]))?'Closed':'Upcoming',
        id:'master-'+slug,source:'IPO Master',gmp:null,gain:null,trend:'flat'});
    }
  }
  return issues;
}

export async function loadListings(primary:()=>Promise<any[]>, read:(url:string)=>Promise<string>, previous:any[]=[]){
  try{
    const ipos=await primary();
    if(!ipos.length || !ipos.some(i=>i.openDate && i.closeDate)) throw Error('Missing IPO schedule');
    for(const issue of ipos){
      const saved=previous.find(p=>p.id.startsWith('master-') && p.openDate===issue.openDate && company(p.name)===company(issue.name));
      if(saved) issue.id=saved.id;
    }
    return {ipos,source:'InvestorGain'};
  }catch{
    const [page,upcoming,second]=await Promise.all([read(directory),
      read(directory+'?status=upcoming').catch(()=>''),read(directory+'?page=2').catch(()=>'')]);
    const first=backupRows(page);
    if(!first.length) throw Error('IPO Master list unavailable');
    const unique=new Map<string,any>();
    for(const entry of [...first,...backupRows(upcoming),...backupRows(second)]){
      if(unique.has(entry.slug)) continue;
      const saved=previous.find(p=>p.openDate===entry.openDate &&
        (p.slug===entry.slug || company(p.name)===company(entry.name)));
      // Keep the original identity and chart cache key, but use the backup schedule.
      const item={...saved,...entry,id:saved?.id??entry.id,sourceId:saved?.sourceId??entry.id,
        slug:saved?.slug??entry.slug,masterUrl:entry.url,url:saved?.url??entry.url,
        price:entry.price??saved?.price,overallSubscription:entry.overallSubscription??saved?.overallSubscription,
        updatedOn:null};
      unique.set(entry.slug,item);
    }
    return {ipos:[...unique.values()],source:'IPO Master',sourceUrl:directory};
  }
}

export async function masterPage(url:string){
  if(!/^https:\/\/ipomaster\.net\/(?:all-ipos(?:\?status=upcoming|\?page=2)?|ipos\/[a-z0-9-]+)$/.test(url)) throw Error('Invalid IPO directory URL');
  const response=await fetch(url,{signal:AbortSignal.timeout(8000),redirect:'error',cache:'no-store'});
  if(!response.ok) throw Error('IPO Master unavailable');
  return response.text();
}

export function masterDetails(page:string,issue:any){
  const text=plain(page.split('<h1')[1]||'');
  const shares=text.match(/Lot size ([\d,]+) shares/i);
  const scheduled=(pattern:RegExp)=>{
    const value=text.match(pattern)?.[1];
    const stamp=Date.parse(value+' UTC');
    return Number.isFinite(stamp) && Math.abs(stamp-Date.parse(issue.closeDate))<45*86400000?new Date(stamp).toISOString().slice(0,10):null;
  };
  return {history:[],url:issue.url,detailsUrl:issue.masterUrl,source:'IPO Master',
    subscription:issue.overallSubscription!=null?{overall:issue.overallSubscription,retail:null,period:'IPO Master'}:null,
    subscriptionUrl:issue.masterUrl,year:Number(issue.openDate.slice(0,4)),openDate:issue.openDate,closeDate:issue.closeDate,
    lotSize:shares?Number(shares[1].replace(/,/g,'')):issue.lotSize,
    allotmentDate:scheduled(/allotment is expected on \w+, (\d+ \w+ \d{4})/i)||issue.allotmentDate,
    listingDate:scheduled(/listing on \w+, (\d+ \w+ \d{4})/i)||issue.listingDate};
}
