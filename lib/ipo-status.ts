const dayMs = 86400000;
const istOffset = 330 * 60000;

function midnightIST(date?: string | null) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const utc = Date.parse(date+'T00:00:00Z');
  return Number.isFinite(utc) && new Date(utc).toISOString().startsWith(date) ? utc-istOffset : NaN;
}

export function ipoDisplayStatus(sourceStatus:string, openDate?:string|null, closeDate?:string|null, now=Date.now()){
  const opens = midnightIST(openDate) + 10*3600000;
  const closingDay = midnightIST(closeDate);
  if (now >= closingDay + 17*3600000) return 'Closed';
  if (now < opens) return 'Upcoming';
  if (now >= closingDay || (now >= opens && Number.isFinite(closingDay))) return 'Open';
  return sourceStatus;
}

// Include today and the preceding nine calendar dates in India.
export function recentAllotment(date?:string|null, now=Date.now()){
  const today = Math.floor((now+istOffset)/dayMs)*dayMs-istOffset;
  const allotted = midnightIST(date);
  return allotted >= today-9*dayMs && allotted <= today;
}
