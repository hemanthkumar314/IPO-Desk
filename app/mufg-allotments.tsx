'use client';

import {useEffect, useRef, useState} from 'react';
import {ExternalLink} from 'lucide-react';

const portal = 'https://in.mpms.mufg.com/Initial_Offer/public-issues.html';
const normalize = (value: string) => value.toLowerCase().replace(/\b(?:limited|ltd|sme|ipo)\b|[^a-z0-9]/g,'');
type Profile = {id: string; label: string; masked: string};
type Result = {status:string; shares:number|null; panId:string; ipoId:string; error?:string};
type Issue = {clientId:string; name:string};

export default function MufgAllotments({account, accountApi, onAccount, preferredName}: {
  account:{pans:Profile[]; results:Result[]};
  accountApi:(body?:any)=>Promise<any>;
  onAccount:(account:any)=>void;
  preferredName?:string;
}) {
  const [ipos,setIpos]=useState<Issue[]>([]);
  const [selected,setSelected]=useState('');
  const [loading,setLoading]=useState(false);
  const [checking,setChecking]=useState(false);
  const [status,setStatus]=useState('');
  const [results,setResults]=useState<Record<string,Result>>({});
  const checkingRef=useRef(false);

  async function load(signal?:AbortSignal, refresh=false) {
    setLoading(true);
    setStatus('');
    try {
      const response=await fetch('/api/mufg'+(refresh?'?refresh=1':''),{cache:'no-store',signal});
      const data=await response.json() as {ipos?:Issue[]; stale?:boolean};
      if (!response.ok || data.stale || !Array.isArray(data.ipos)) throw Error('MUFG’s live IPO list is unavailable. Try the official portal.');
      const issues=data.ipos;
      setIpos(issues);
      setSelected(value=>issues.some(ipo=>ipo.clientId===value)?value:'');
    } catch (error) {
      if (!signal?.aborted) {
        setIpos([]);
        setStatus(error instanceof Error ? error.message : 'Could not load MUFG IPOs.');
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }
  useEffect(()=>{
    const controller=new AbortController();
    void load(controller.signal);
    return ()=>controller.abort();
  },[]);
  useEffect(()=>{
    if (!preferredName) return;
    const issue=ipos.find(ipo=>normalize(ipo.name)===normalize(preferredName));
    if (issue) setSelected(issue.clientId);
  },[ipos,preferredName]);

  async function check() {
    if (checkingRef.current || !selected || !account.pans.length) return;
    checkingRef.current=true;
    setChecking(true);
    setResults({});
    try {
      for (const [index,profile] of account.pans.entries()) {
        setStatus(`Checking ${index+1} of ${account.pans.length} saved PANs…`);
        let result:Result;
        try {
          const {pan}=await accountApi({action:'copyPan',id:profile.id});
          const response=await fetch('/api/mufg',{
            method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({clientId:selected,panId:profile.id,pan}),
          });
          const data=await response.json() as {result?:Result; error?:string};
          if (!response.ok || !data.result) throw Error(data.error || 'MUFG check failed.');
          result=data.result;
        } catch (error) {
          result={panId:profile.id,ipoId:'mufg:'+selected,shares:null,status:'Could not verify',
            error:error instanceof Error?error.message:'MUFG check failed.'};
        }
        if (result.status !== 'Could not verify') {
          try { await accountApi({action:'registrarResult',result}); }
          catch { result={...result,error:'Result displayed. The browser could not save it.'}; }
        }
        setResults(previous=>({...previous,[profile.id]:result}));
      }
      setStatus('');
      try { onAccount(await accountApi()); }
      catch { setStatus('Could not refresh saved result history.'); }
    } finally {
      checkingRef.current=false;
      setChecking(false);
    }
  }

  return <section className="panel kfin-panel">
    <div className="panelheading" style={{flexWrap:'wrap'}}>
      <div><h2>Check IPO allotment with MUFG Intime</h2><p>Check saved PANs for IPOs MUFG handles.</p></div>
      <a className="secondary" href={portal} target="_blank" rel="noopener noreferrer">Open MUFG portal <ExternalLink size={15}/></a>
    </div>
    <div className="kfin-body">
      <div className="kfin-select-row">
        <label>MUFG IPO<select value={selected} disabled={checking||loading} onChange={event=>{setSelected(event.target.value);setResults({});setStatus('');}}>
          <option value="">Select a company</option>
          {ipos.map(ipo=><option key={ipo.clientId} value={ipo.clientId}>{ipo.name}</option>)}
        </select></label>
        <button className="secondary" disabled={checking||loading} onClick={()=>void load(undefined,true)}>{loading?'Loading…':'Refresh list'}</button>
      </div>
      <p className="kfin-privacy">IPO Desk sends each saved PAN to MUFG when you start a check.</p>
      <button className="primary" disabled={!selected||!account.pans.length||checking||loading} onClick={()=>void check()}>
        Check all {account.pans.length} saved PANs
      </button>
      {status&&<p role="status">{status}</p>}
      {selected&&account.pans.length>0&&<div className="kfin-results tablewrap">
        <table>
          <thead><tr><th>Profile / PAN</th><th>Allotment status</th><th>Shares allotted</th></tr></thead>
          <tbody>{account.pans.map(profile=>{
            const saved=account.results.find(row=>row.panId===profile.id&&row.ipoId==='mufg:'+selected);
            const row=results[profile.id]||saved;
            const label=row?.status||'Not checked';
            return <tr key={profile.id}>
              <td><b>{profile.label}</b><small>{profile.masked}</small></td>
              <td><span className={'badge '+label.toLowerCase().replace(/[^a-z]+/g,'-')}><i/>{label}</span>
                {row?.error&&<small>{row.error}</small>}
              </td>
              <td>{row?.shares==null?'—':row.shares.toLocaleString('en-IN')}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
    </div>
  </section>;
}
