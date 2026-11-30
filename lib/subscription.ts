const plain=(s:string)=>s.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
const rate=(s:string)=>{const m=s?.trim().replace(/,/g,'').match(/^(\d+(?:\.\d+)?)\s*(?:x|times)?$/i);return m?Number(m[1]):null;};
const retail=(s:string)=>/^(?:RII|Retail(?:\s+Individual\s+Investors?)?|Individual\s+Investors?)$/i.test(s);
export function parseSubscription(html:string){
 const announced=plain(html).match(/Subscription Status\s*(?:[–—-]|&#8211;)?\s*Day\s*(\d+)/i)?.[1];
 for(const t of html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)){
  const rows=[...t[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(r=>[...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c=>plain(c[1])));const header=rows[0]||[];
  if(/^Category$/i.test(header[0]||'')){
   const total=rows.find(r=>/^(?:Total|Overall)$/i.test(r[0])),rii=rows.find(r=>retail(r[0]));if(!total&&!rii)continue;
   let col=announced?header.findIndex(h=>new RegExp('^Day\\s*'+announced+'$','i').test(h)):-1;
   if(col<1)for(let i=1;i<header.length;i++)if((rate(total?.[i]||'')||0)>0||(rate(rii?.[i]||'')||0)>0)col=i;
   if(col<1)return null;return {overall:rate(total?.[col]||''),retail:rate(rii?.[col]||''),period:header[col]};
  }
  const totalCol=header.findIndex(h=>/^(?:Total|Overall)$/i.test(h)),retailCol=header.findIndex(retail);
  if(totalCol>=0||retailCol>=0){const valid=rows.slice(1).filter(r=>/^Day\s*\d+/i.test(r[0]||''));const row=announced?valid.find(r=>new RegExp('^Day\\s*'+announced+'\\b','i').test(r[0])):valid.filter(r=>(rate(r[totalCol]||'')||0)>0||(rate(r[retailCol]||'')||0)>0).at(-1);if(row)return {overall:rate(row[totalCol]||''),retail:rate(row[retailCol]||''),period:row[0]};}
 }return null;
}
export function lotGain(gmp:number|null|undefined,lotSize:number|null|undefined){return typeof gmp==='number'&&Number.isFinite(gmp)&&typeof lotSize==='number'&&lotSize>0?gmp*lotSize:null;}
