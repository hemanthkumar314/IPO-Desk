import {MASTER, cached, html, plain, rows, tables} from './legacy-market';

type Issue = {
  name: string;
  openDate: string | null;
  closeDate: string | null;
  price: number | null;
};
type Quote = {isoDate: string; gmp: number; time: string};
type Listing = {name: string; openDate: string; url: string; quote: Quote | null};

function amount(cell: string) {
  const value = plain(cell).split('(')[0].replace(/,/g,'').replace(/−/g,'-').trim();
  const match = value.match(/^([+-]?)\s*(?:₹|Rs\.?)?\s*([+-]?\d+(?:\.\d+)?)$/i);
  if (!match || (match[1] && /^[+-]/.test(match[2]))) return null;
  return Number(match[1]+match[2]);
}

function quoteDate(value: string, year: number) {
  const raw = plain(value).replace(/(\d)(?:st|nd|rd|th)\b/gi,'$1');
  const parts = raw.match(/\b(\d{1,2})[\s-]+([a-z]{3,9})(?:[\s,-]+(\d{4}))?\b/i);
  if (!parts) return null;
  const instant = Date.parse(parts[1]+' '+parts[2]+' '+(parts[3] || year)+' UTC');
  if (!Number.isFinite(instant)) return null;
  return new Date(instant).toISOString().slice(0,10);
}

function quoteColumn(headers: string[]) {
  return headers.findIndex(value=>/^(?:ipo |latest |today's )?gmp(?: today)?$|^grey market premium$/i.test(value));
}

function parseQuote(raw: string, dateCell: string, timeCell: string, year: number): Quote | null {
  const gmp = amount(raw);
  const isoDate = quoteDate(dateCell,year);
  if (gmp == null || !isoDate) return null;
  const time = plain(timeCell||dateCell).match(/\b\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?\b/i)?.[0] || 'Not supplied';
  return {isoDate,gmp,time};
}

export function watchListings(source:string) {
  const listings: Listing[]=[];
  for (const table of tables(source)) {
    const [head,...body]=rows(table);
    const headers=head?.map(cell=>plain(cell).toLowerCase())||[];
    const company=headers.findIndex(label=>/^(?:ipo name|company name|company|ipo)$/.test(label));
    const dates=headers.findIndex(label=>/^(?:ipo )?(?:date|dates|open date|ipo open date)$/.test(label));
    const updated=headers.findIndex(label=>/^(?:last updated|updated on|updated-on)$/.test(label));
    const gmp=quoteColumn(headers);
    if (company<0 || dates<0) continue;
    for (const cells of body) {
      const link=cells[company]?.match(/href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
      if (!link) continue;
      const url=new URL(link[1],MASTER);
      if (url.origin!=='https://ipowatch.in' || !/ipo/i.test(url.pathname)) continue;
      const asOf=plain(cells[updated]||'');
      const year=Number(asOf.match(/\b\d{4}\b/)?.[0] || new Date().getFullYear());
      const openDate=quoteDate(cells[dates]||'',year);
      if (!openDate) continue;
      const quote=parseQuote(cells[gmp]||'',asOf,asOf,year);
      listings.push({name:plain(link[2]),openDate,url:url.href,quote});
    }
  }
  if (!listings.length) throw Error('IPOWatch catalogue unavailable');
  return listings;
}

export function watchHistory(source:string, year:number) {
  const points:Quote[]=[];
  for (const table of tables(source)) {
    const [head,...body]=rows(table);
    const headers=head?.map(cell=>plain(cell).toLowerCase())||[];
    const date=headers.findIndex(label=>/^(?:gmp )?date$/.test(label));
    const gmp=quoteColumn(headers);
    const updated=headers.findIndex(label=>/^(?:last updated|updated on|updated-on|time)$/.test(label));
    if (date<0 || gmp<0) continue;
    for (const cells of body) {
      const point=parseQuote(cells[gmp]||'',cells[date]||'',cells[updated]||'',year);
      if (point) points.push(point);
    }
  }
  return points;
}

const companyKey=(name:string)=>name.toLowerCase().replace(/\b(?:limited|ltd|ipo|sme|nse|bse)\b/g,'').replace(/[^a-z0-9]/g,'');

export async function watchFallback(issue:Issue) {
  if (!issue.openDate) return null;
  const catalogue=await cached('ipowatch:quotes:v2',async()=>({listings:watchListings(await html(MASTER))}),900000);
  if (catalogue.stale) return null;
  const matches=catalogue.listings.filter((entry:Listing)=>
    entry.openDate===issue.openDate && companyKey(entry.name)===companyKey(issue.name));
  if (matches.length!==1) return null;
  const listing:Listing=matches[0];
  const year=Number(issue.openDate.slice(0,4));
  const points=await watchHistoryFromPage(listing.url,year);
  if (listing.quote) points.unshift(listing.quote);
  return {url:listing.url,points};
}

async function watchHistoryFromPage(url:string,year:number) {
  try {
    return watchHistory(await html(url),year);
  } catch {
    return [];
  }
}
