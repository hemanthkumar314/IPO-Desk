// Keep quote timestamps separate from request times. A retry must not redate a quote.
export function retainDetail(previous:any, incoming:any) {
  const old = previous?.history?.filter((p:any)=>Number.isFinite(p.gmp)) || [];
  const fresh = incoming.history?.filter((p:any)=>Number.isFinite(p.gmp)) || [];
  if (!old.length || (previous.url && incoming.url && previous.url!==incoming.url)) return incoming;
  if (!fresh.length) {
    return {...previous,...incoming,history:old,stale:true,fetchedAt:previous.fetchedAt,
      watchSource:previous.watchSource,watchUrl:previous.watchUrl,
      error:'GMP refresh unavailable. Showing the last known reading.'};
  }
  const dates = new Set(fresh.map((p:any)=>p.isoDate));
  const missing = old.filter((p:any)=>p.isoDate && !dates.has(p.isoDate));
  if (!missing.length) return incoming;
  const history = [...fresh,...missing.map((p:any)=>({...p,archived:true}))]
    .sort((a,b)=>b.isoDate.localeCompare(a.isoDate));
  if (!history[0].archived) return {...incoming,history};
  return {...incoming,history,watchSource:previous.watchSource,watchUrl:previous.watchUrl};
}

export function retainListing(previous:any, incoming:any) {
  if (!previous?.ipos) return incoming;
  const prior = new Map<string,any>(previous.ipos.map((i:any)=>[i.id,i]));
  return {...incoming,ipos:incoming.ipos.map((issue:any)=>{
    const saved=prior.get(issue.id);
    if (Number.isFinite(issue.gmp) || !Number.isFinite(saved?.gmp) || issue.url!==saved.url) return issue;
    return {...issue,gmp:saved.gmp,gain:saved.gain,updatedOn:saved.updatedOn,archived:true};
  })};
}
