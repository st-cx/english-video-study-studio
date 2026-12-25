import {useEffect,useMemo,useState} from 'react';
import type {Answer} from './learning';
import {causes,isAnswer,lessonUrl,summarize,reviewEvidence} from './learning';
import './progress.css';

export const online=()=>location.protocol==='http:'&&['localhost','127.0.0.1'].includes(location.hostname);
const storeKey='studio-practice-v2';
function local():Answer[]{
  try{return JSON.parse(localStorage.getItem(storeKey)||'[]').filter(isAnswer)}catch{return []}
}
export function download(body:string,name:string,type='text/plain'){
  const url=URL.createObjectURL(new Blob([body],{type:type+';charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function merge(old:Answer[],more:Answer[],edit=false){
  const map=new Map(old.map(a=>[a.id,a]));
  for(const a of more)if(edit||!map.has(a.id))map.set(a.id,a);
  return [...map.values()];
}
export function useLog(){
  const [log,set]=useState<Answer[]>(()=>online()?[]:local());
  const [retired,retire]=useState<Set<string>>(()=>new Set());
  const [error,report]=useState('');
  useEffect(()=>{
    if(!online())return;
    let active=true;
    async function sync(){
      try{
        const res=await fetch('/api/practice');
        if(!res.ok)throw Error();
        const data=await res.json();
        if(active){set(curr=>merge(data.events.filter(isAnswer),curr));retire(new Set(data.retired||[]));}
      }catch{if(active)report('无法读取本机档案，请保持程序运行并刷新。')}
    }
    void sync();window.addEventListener('focus',sync);
    return ()=>{active=false;window.removeEventListener('focus',sync)};
  },[]);
  async function save(events:Answer[],edit=false){
    if(!events.every(isAnswer)){report('记录格式无效，未写入档案。');return false;}
    try{
      if(online()){
        for(let i=0;i<events.length;i+=200){
          const res=await fetch('/api/practice',{method:'POST',keepalive:events.length===1,headers:{'Content-Type':'application/json'},body:JSON.stringify({events:events.slice(i,i+200),edit})});
          if(!res.ok)throw Error();
        }
      }else localStorage.setItem(storeKey,JSON.stringify(merge(local(),events,edit)));
      set(curr=>merge(curr,events,edit));report('');return true;
    }catch{report('档案写入失败，请检查存储空间或本机服务。');return false;}
  }
  return {log,save,error,retired};
}
type Journal=ReturnType<typeof useLog>;
export function Archive({journal}:{journal:Journal}){
  const [status,set]=useState('');
  return <div className="archive-tools">
    <button onClick={()=>download(JSON.stringify({schema:2,events:journal.log}),'listening-progress.json','application/json')}>导出学习记录</button>
    <button onClick={()=>{
      const mistakes=journal.log.filter(a=>a.mode!=='seen'&&a.diff.some(Boolean)).sort((a,b)=>b.at-a.at);
      const lines=mistakes.map(a=>'| '+[new Date(a.at).toLocaleDateString('zh-CN'),a.miss.join(', ')||'多写',a.cause?causes[a.cause]:'未确认',a.score+'%',a.lesson+' @ '+(a.start/1000).toFixed(2)+' s'].join(' | ')+' |');
      download(['# 听写错词复盘','','| 日期 | 错词 | 自评原因 | 匹配度 | 课程与位置 |','|---|---|---|---|---|',...lines].join('\n'),'listening-review.md','text/markdown');
    }}>错词笔记 ↓</button>
    <label>合并记录<input type="file" accept=".json" onChange={async e=>{
      const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;
      try{
        if(file.size>20*1024**2)throw Error();
        const data=JSON.parse(await file.text());
        if(data?.schema!==2||!Array.isArray(data.events)||!data.events.every(isAnswer))throw Error();
        set('合并中…');set(await journal.save(data.events)?'已按记录编号合并，重复项保留本机版本。':'合并未完成，可重试。');
      }catch{set('请选择工作室导出的学习记录 JSON，最大 20 MiB。')}
    }}/></label>
    {status&&<small role="status">{status}</small>}</div>
}
type Course={id:string;title:string;title_zh?:string};
export function ProgressDesk({episodes}:{episodes:Course[]}){
  const journal=useLog(), {log}=journal;
  const [open,setOpen]=useState(false), [now,setNow]=useState(Date.now);
  useEffect(()=>{const id=window.setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(id)},[]);
  const records=useMemo(()=>log.filter(a=>!journal.retired.has(a.id)),[log,journal.retired]);
  const items=useMemo(()=>summarize(records),[records]);
  const evidence=useMemo(()=>reviewEvidence(records,now),[records,now]);
  const due=items.filter(r=>r.due&&r.due<=now);
  const titles=new Map(episodes.map(e=>[e.id,e.title_zh||e.title]));titles.set('demo-small-steps','18 秒示例');
  const active=due.filter(d=>titles.has(d.last.lesson));
  const first=active[0]?.last, trials=log.filter(a=>a.mode!=='seen'&&a.cause!=='caption');
  const counts=Object.entries(causes).map(([k,label])=>({label,n:trials.filter(a=>a.cause===k).length})).filter(c=>c.n).sort((a,b)=>b.n-a.n);
  const words=new Map<string,number>();
  for(const a of trials)for(const w of a.miss)words.set(w,(words.get(w)||0)+1);
  const top=[...words].sort((a,b)=>b[1]-a[1]).slice(0,6);
  const week=Array.from({length:7},(_,i)=>{const d=new Date(now);d.setHours(0,0,0,0);d.setDate(d.getDate()+i-6);const n=new Date(d);n.setDate(n.getDate()+1);
    return {d:d.getDate(),n:trials.filter(a=>a.at>=+d&&a.at<+n).length};});
  const held=items.filter(i=>i.retained).length;
  const last=items.filter(i=>i.tries&&titles.has(i.last.lesson)).sort((a,b)=>b.last.at-a.last.at)[0]?.last;
  const goal=first||last;
  return <section className="progress-desk">
    <div className="progress-top"><div><small>MY PRACTICE</small><h2>我的听力档案</h2></div>
      <div className="progress-facts"><span><b>{active.length}</b> 到期复习</span><span><b>{items.filter(i=>i.independent).length}</b> 独立写对</span><span><b>{held}</b> 7 天后仍会</span></div>
      {goal&&<a className="go-practice" href={lessonUrl(goal.lesson,goal.start,'',goal.rev)}>{first?'开始复习':'继续上次练习'} →</a>}
      <button onClick={()=>setOpen(!open)} aria-expanded={open}>{open?'收起档案':'查看档案'}</button></div>
    {journal.error&&<p role="alert">{journal.error}</p>}
    {open&&<div className="dashboard-body"><div className="practice-columns">
      <div><h3>近七天听写次数</h3><div className="week-history">{week.map((w,i)=><span key={i}>{w.n}<i style={{height:Math.max(3,56*w.n/Math.max(1,...week.map(x=>x.n)))}}/>{w.d}日</span>)}</div>
      <p>接触 {items.length} 句 · 尝试听写 {items.filter(r=>r.tries).length} 句 · 换句独立写对 {items.filter(r=>r.transfer).length} 句</p></div>
      <div><h3>自己确认的错因</h3>{counts.length?counts.slice(0,5).map(c=><p key={c.label} className="cause-row">{c.label}<progress value={c.n} max={counts[0].n}/>{c.n}</p>):<p>核对听写后，选择最符合实际情况的原因。</p>}
        {top.length>0&&<p>高频错词　{top.map(([w,n])=>w+' ×'+n).join('　')}</p>}</div>
      <div><h3>下一次回听</h3>{items.filter(i=>i.due&&titles.has(i.last.lesson)).slice(0,5).map(i=><a className="due-line" key={i.last.id} href={lessonUrl(i.last.lesson,i.last.start,'',i.last.rev)}>
        <span>{titles.get(i.last.lesson)} · {Math.floor(i.last.start/1000)}s</span>
        <small>{i.due<=now?'到期':new Date(i.due).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}</small></a>)}
        {!items.some(i=>i.due)&&<p>先听写一句，完成后自动安排复测。</p>}</div>
    </div>
    <div className="outcomes">
      <div><b>首次延迟复测</b>　{evidence.tested?evidence.passed+' / '+evidence.tested+' 句写对':'还没有复测样本'}
        <p>首次独立通过满 7 天后，只取第一次无提示结果。还有 {evidence.eligible-evidence.tested} 句待测。</p></div>
      <div><b>首次换句盲听</b>　{evidence.newContexts?evidence.transferred+' / '+evidence.newContexts+' 句写对':'还没有换句样本'}
        <p>通过「换一句练」进入不同原句，每句只取第一次无提示作答，后续重练不覆盖。</p></div>
    </div>
    <p>看过提示后答对不算独立通过。答错 10 分钟后重听，独立通过后按 1、3、7、14、30 天间隔排期，首次跨过第 7 天的任务提前到第 7 天。顶部「7 天后仍会」表示当前连续保持的句数，答错会重新计时。</p>
    <p>同一工作室的桌面和网页共用本机档案。离线页、不同安装目录之间可导出合并。备份仅含练习记录，不含课程、录音和完整答卷。{due.length>active.length?'有 '+(due.length-active.length)+' 条到期记录的原课程不在本机。':''}</p>
    <Archive journal={journal}/></div>}
  </section>
}
