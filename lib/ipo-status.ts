/** Display rule: subscription closes at 18:00 Asia/Kolkata on its closing date. */
export function ipoDisplayStatus(sourceStatus:string,openDate?:string|null,closeDate?:string|null,now=Date.now()){
const valid=(value?:string|null)=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00+05:30'));
if(valid(closeDate)){const close=Date.parse(closeDate+'T18:00:00+05:30');if(now>=close)return 'Closed';if(valid(openDate))return now>=Date.parse(openDate+'T00:00:00+05:30')?'Open':'Upcoming';const startOfClosingDay=Date.parse(closeDate+'T00:00:00+05:30');if(now>=startOfClosingDay)return 'Open';}
if(valid(openDate)&&now<Date.parse(openDate+'T00:00:00+05:30'))return 'Upcoming';
return sourceStatus;
}
