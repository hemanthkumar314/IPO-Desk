'use client';
import {useState} from 'react';
export default function GmpChart({history,year}:{history:any[];year:number}){
const rows=[...history].reverse();const valid=rows.filter(r=>r.gmp!=null);const [selected,setSelected]=useState<any>(null);
if(!valid.length)return <p className="muted">No reported GMP points to plot.</p>;
const width=Math.max(520,rows.length*67+66),left=49,right=23,top=34,bottom=190,min=Math.min(0,...valid.map(r=>r.gmp)),max=Math.max(...valid.map(r=>r.gmp)),range=max-min||1;
const x=(i:number)=>left+i*(width-left-right)/Math.max(1,rows.length-1),y=(v:number)=>bottom-(v-min)/range*(bottom-top);
let drawing=false;const path=rows.map((r,i)=>{if(r.gmp==null){drawing=false;return '';}const p=(drawing?'L':'M')+x(i)+','+y(r.gmp);drawing=true;return p;}).join(' ');
const chosen=valid.find(r=>r.isoDate===selected?.isoDate)||valid[valid.length-1];
return <figure className="gmp-chart"><div className="chart-scroll"><svg viewBox={'0 0 '+width+' 240'} style={{width}} aria-label="Daily GMP with dated data points" role="group">
{[0,.5,1].map(n=>{const v=min+range*n;return <g key={n}><line x1={left} y1={y(v)} x2={width-right} y2={y(v)} stroke="var(--chart-grid)" strokeDasharray="3 4"/><text x={left-9} y={y(v)+4} textAnchor="end" className="chart-axis">₹{Math.round(v)}</text></g>;})}
<path d={path} fill="none" stroke="var(--positive)" strokeWidth="2.5" strokeLinejoin="round"/>
{rows.map((r,i)=><g key={r.date+'-'+i}><text x={x(i)} y={217} textAnchor="middle" className="chart-axis">{r.date.replace(/([A-Za-z]{3})[A-Za-z]+/,'$1')}</text>{r.gmp!=null&&<><text x={x(i)} y={y(r.gmp)-13} textAnchor="middle" className="chart-value">₹{r.gmp}</text><circle cx={x(i)} cy={y(r.gmp)} r="5" fill={chosen===r?'var(--positive)':'var(--chart-point)'} stroke="var(--positive)" strokeWidth="2" role="button" tabIndex={0} aria-label={r.date+' '+year+': GMP ₹'+r.gmp+', updated '+r.time} onClick={()=>setSelected(r)} onFocus={()=>setSelected(r)} onMouseEnter={()=>setSelected(r)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(r);}}}><title>{r.date+' '+(r.isoDate?.slice(0,4)||year)+' · ₹'+r.gmp+' · '+r.time}</title></circle></>}</g>)}
</svg></div><figcaption><b>{chosen.date} {chosen.isoDate?.slice(0,4)||year} · ₹{chosen.gmp}</b><span>{chosen.source||'InvestorGain'} · {chosen.time}{chosen.archived?' · Last known':''} · tap a point for details</span></figcaption></figure>;
}
