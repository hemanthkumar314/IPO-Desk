'use client';
import {useEffect,useRef,useState} from 'react';
import {MessageCircle,X} from 'lucide-react';

type Issue = {name:string; gmp:number|null; status:string; updatedOn?:string; url?:string};
type Reply = {text:string; url?:string};
const topics: [RegExp,string][] = [
  [/\bgmp\b|gr[ae]y market/, 'GMP stands for grey market premium. It is the unofficial amount per share that buyers are willing to pay above the IPO issue price before listing. Informal trades and dealer quotes shape it. At an issue price of ₹100, a ₹15 GMP implies an estimated ₹115 listing price. The actual listing price can differ.'],
  [/subscription|subscribed/, 'Subscription measures demand. Divide the shares bid for by the shares offered. For example, 3× retail subscription means retail investors bid for three shares for every one available to their category.'],
  [/\blot\b/, 'A lot is the trading unit used to bid in an IPO. Multiply shares per lot by your bid price to get the cost of one lot. For example, 100 shares at ₹80 cost ₹8,000.'],
  [/price band|upper band|cut.?off/, 'The price band sets the lowest and highest bid prices for a book-built IPO. A cut-off bid means you agree to pay the final issue price within that band.'],
  [/allot/, 'Allotment is the allocation of shares to applicants after bidding closes. To check your application, open Allotments, select the IPO and run the registrar check.'],
  [/\bipo(s)?\b|initial public offering/, 'An IPO, or initial public offering, is the first time a company offers its shares to the public. Investors apply during the bidding period. After allotment, the shares list on a stock exchange, where their price can rise or fall.']
];
export function answer(question:string, issues:Issue[]):Reply {
  const q=question.toLowerCase().trim();
  const issue=issues.find(i=>q.includes(i.name.toLowerCase()));
  if(issue && /gmp|premium/.test(q)) return {text:issue.gmp==null?`InvestorGain has no GMP quote for ${issue.name}.`:`${issue.name} has a quoted GMP of ₹${issue.gmp} per share.${issue.updatedOn?' Source update: '+issue.updatedOn+'.':''}`,url:issue.url};
  const status=/\bopen\b/.test(q)?'Open':/upcoming/.test(q)?'Upcoming':'';
  if(status) {
    const names=issues.filter(i=>i.status===status).map(i=>i.name);
    return {text:!issues.length?'The IPO list is unavailable right now.':names.length?names.join(', '):`The dashboard currently shows no ${status.toLowerCase()} IPOs.`};
  }
  if(/gmp|premium/.test(q)&&/\b(of|for|latest|today|current)\b/.test(q)&&!/definition|defined|meaning|what does/.test(q)) return {text:'For a company quote, include its full dashboard name and the word GMP.'};
  const topic=topics.find(([pattern])=>pattern.test(q));
  return {text:topic?.[1]??'I can explain IPOs, GMP, subscriptions, lots, price bands and allotment, or show open IPOs and company GMP quotes.'};
}
export default function IpoAssistant({issues}:{issues:Issue[]}) {
  const [open,setOpen]=useState(false);
  const [input,setInput]=useState('');
  const [history,setHistory]=useState<{question:string;reply:Reply}[]>([]);
  const end=useRef<HTMLDivElement>(null);
  const launcher=useRef<HTMLButtonElement>(null);
  useEffect(()=>{if(open&&history.length)end.current?.scrollIntoView({block:'nearest'});},[open,history]);
  function close(){setOpen(false);requestAnimationFrame(()=>launcher.current?.focus());}
  function ask(value:string){const question=value.trim();if(question){setHistory(h=>[...h,{question,reply:answer(question,issues)}]);setInput('');}}
  return <aside className="ipo-assistant">{open?<section aria-label="Ask IPO Desk" onKeyDown={e=>{if(e.key==='Escape')close();}}>
    <header><strong>Ask IPO Desk</strong><button aria-label="Close chat" onClick={close}><X size={18}/></button></header>
    <div className="assistant-history" role="log">{!history.length&&['What’s an IPO?','What’s GMP and how is it defined?','Which IPOs are open?'].map(q=><button key={q} onClick={()=>ask(q)}>{q}</button>)}{history.map(({question,reply},i)=><div key={i}><b>{question}</b><p>{reply.text} {reply.url&&<a href={reply.url} target="_blank" rel="noreferrer">InvestorGain</a>}</p></div>)}<div ref={end}/></div>
    <form onSubmit={e=>{e.preventDefault();ask(input);}}><input autoFocus aria-label="IPO question" placeholder="Ask about IPOs or GMP…" maxLength={500} value={input} onChange={e=>setInput(e.target.value)}/><button disabled={!input.trim()}>Send</button></form>
  </section>:<button ref={launcher} aria-label="Ask IPO Desk" title="Ask IPO Desk" onClick={()=>setOpen(true)}><MessageCircle size={22}/></button>}</aside>;
}
