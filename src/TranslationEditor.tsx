import {useMemo,useState} from 'react';
import type {EpisodePackage,Sentence} from './shared';
import {formatClock} from './shared';

type Report={revision:string;pages:number;words:number;cards:string[];keep:string[];rebuild:string[];unknown:string[]};
export function TranslationEditor({episode,current,pause,replay}:{episode:EpisodePackage;current:Sentence;pause:()=>void;replay:(s:Sentence)=>void}){
  const [line,setLine]=useState<Sentence>();
  const [translations,edit]=useState<string[]>([]),[error,notify]=useState(''),[busy,wait]=useState(false);
  const [report,set]=useState<Report>(),[saved,done]=useState(false);
  const wordMap=useMemo(()=>new Map(episode.words.map(w=>[w.id,w.text])),[episode]);
  const pages=(s:Sentence)=>episode.layout?.pages.filter(p=>p.sentence_id===s.id).sort((a,b)=>a.start_ms-b.start_ms)||[];
  function initial(s:Sentence){
    const items=pages(s);
    return items.length?items.map(p=>p.translation||s.translation):[s.translation];
  }
  async function run(save=false){
    if(!line)return;
    wait(true);notify('');
    try{
      const payload={episode_id:episode.episode.id,line:line.id,text:line.text,before:line.translation,old_pages:initial(line),translations,revision:report?.revision};
      const res=await fetch('/api/translation/'+(save?'save':'preview'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'修订失败，请刷新并重试。');
      set(data);if(save)done(true);
    }catch(e){notify((e as Error).message)}finally{wait(false)}
  }
  if(!line)return <div className="revision-tools"><button onClick={()=>{pause();setLine(current);edit(initial(current));set(undefined);notify('')}}>校对当前句译文 · 查看影响</button></div>;
  return <section className="revision-tools">
    <b>校对译文　{formatClock(line.start_ms/1000)}</b><p lang="en">{line.text}</p>
    <button onClick={()=>replay(line)}>回听原句</button>
    {translations.map((v,i)=><label key={i}>第 {i+1} 页 · 原译文　{initial(line)[i]}
      {translations.length>1&&<small lang="en">{pages(line)[i]?.lines.flat().map(id=>wordMap.get(id)).join(' ')}</small>}
      <input disabled={busy||saved} value={v} maxLength={100} onChange={e=>{edit(translations.map((s,j)=>j===i?e.target.value:s));set(undefined)}}/></label>)}
    {report&&<div role="status">
      <p>{saved?'已更新':'将更新'} {report.pages} 页中文字幕、ASS、精读笔记与离线页。下次生成的教师讲义使用新译文。已另存的讲义需重新下载。</p>
      <p>保留 {report.words} 个词的时间与释义。{report.cards.length?'需自行核对关联讲解　'+report.cards.join('、'):'没有关联讲解。'}</p>
      {report.rebuild.length>0&&<p>需重导　{report.rebuild.join('、')}</p>}
      {report.unknown.length>0&&<p>原成片已失效或缺凭据　{report.unknown.join('、')}</p>}
      {report.keep.length>0&&<p>可继续使用　{report.keep.join('、')}</p>}
      <p>保留已有 MP4。回到首页「成片检查与分段导出」可核对并重导。</p>
    </div>}
    {error&&<p role="alert">{error}</p>}
    {saved?<button onClick={()=>location.reload()}>刷新课程并继续学习</button>:<>
      <button disabled={busy} onClick={()=>void run(!!report)}>{busy?'正在核验…':report?'确认保存修订':'预览修订影响'}</button>
      <button disabled={busy} onClick={()=>setLine(undefined)}>取消</button></>}
  </section>
}
