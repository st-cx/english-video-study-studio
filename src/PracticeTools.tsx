import {useEffect,useRef,useState} from 'react';
import {causes,clean,lessonUrl,revision,suggest,uid} from './learning';
import type {Answer,Cause} from './learning';
import type {Difference} from './practice';
import {download,online} from './Progress';
import type {Sentence,EpisodePackage} from './shared';

export function Coach({a,diff,setCause,lesson,line,lines,move,replay}:{a:Answer;diff:Difference[];setCause:(c:Cause)=>void;lesson:string;line:Sentence;lines:Sentence[];move:(i:number,t:string)=>void;replay:(word:string)=>void}){
  const hint=suggest(diff);
  const [examples,setExamples]=useState<{lesson:string;start:number;title:string}[]>([]);
  const [info,setInfo]=useState('');
  const [term,setTerm]=useState(a.miss[0]||'');
  async function search(){
    const local=lines.findIndex(s=>s.id!==line.id&&s.text!==line.text&&clean(s.text).includes(term));
    if(!online()){
      if(local===-1)setInfo('本课没有其他例句。回到工作室可跨课程查找。');
      else move(local,term);
      return;
    }
    try{
      const r=await fetch('/api/practice/examples?'+new URLSearchParams({word:term,lesson,start:String(line.start_ms)}));
      if(!r.ok)throw Error();
      const items=await r.json();
      if(!items.length&&local>=0){move(local,term);return;}
      setExamples(items);setInfo(items.length?'选一段新语境，首次盲听后核对。':'现有学习集没有其他例句。');
    }catch{setInfo('无法读取例句，请检查本机服务。')}
  }
  return <section className="coach">
    <div><b>为什么听错？</b><span>漏写 {a.diff[0]}　多写 {a.diff[1]}　替换 {a.diff[2]}</span></div>
    <p>{hint.why}，可能是「{causes[hint.cause||'sound']}」。{hint.tip}</p>
    <div className="chips">{Object.entries(causes).map(([k,label])=><button key={k} aria-pressed={a.cause===k} onClick={()=>setCause(a.cause===k?'':k as Cause)}>{label}</button>)}</div>
    <small>{a.cause==='caption'?'已从复习排期中排除。请检查字幕或原声。':a.cause?'已记录你的判断，下一次复测前可回听。':'以上是文字线索，不能确定真实发音。选中后才记入错因。'}</small>
    {!!term&&<div className="tactic"><select aria-label="选择错词" value={term} onChange={e=>{setTerm(e.target.value);setExamples([]);setInfo('');}}>{a.miss.map(w=><option key={w}>{w}</option>)}</select>
      <button onClick={()=>replay(term)}>慢听上下文</button>
      <button onClick={()=>void search()}>换一句练</button></div>}
    {info&&<small role="status">{info}</small>}
    {examples.map(e=><a className="new-phrase" key={e.lesson} href={lessonUrl(e.lesson,e.start,term)}>▶ {e.title} · {Math.floor(e.start/1000)} 秒处</a>)}
  </section>
}
export function Recorder({pause}:{pause:()=>void}){
  const ref=useRef<MediaRecorder|null>(null),url=useRef(''),mounted=useRef(true);
  const [active,toggle]=useState(false),[src,setSrc]=useState(''),[error,notice]=useState('');
  const stop=()=>{const r=ref.current;if(r?.state==='recording')r.stop();r?.stream.getTracks().forEach(t=>t.stop());};
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop();if(url.current)URL.revokeObjectURL(url.current)}},[]);
  async function record(){
    if(active){stop();return;}
    pause();notice('');
    let stream:MediaStream|undefined;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!mounted.current||ref.current?.state==='recording'){stream.getTracks().forEach(t=>t.stop());return;}
      const r=new MediaRecorder(stream);ref.current=r;
      const parts:Blob[]=[];
      r.ondataavailable=e=>parts.push(e.data);
      const timer=setTimeout(()=>{if(ref.current===r)stop()},60000);
      r.onstop=()=>{
        clearTimeout(timer);r.stream.getTracks().forEach(t=>t.stop());
        if(!mounted.current)return;
        if(url.current)URL.revokeObjectURL(url.current);
        url.current=URL.createObjectURL(new Blob(parts,{type:r.mimeType}));setSrc(url.current);toggle(false);
      };
      r.start();toggle(true);
    }catch{stream?.getTracks().forEach(t=>t.stop());notice('无法录音，请检查麦克风权限或改用本机浏览器。');}
  }
  return <div className="shadow-track"><button onClick={()=>void record()} aria-pressed={active}>{active?'■ 结束录音':'● 跟读录音'}</button>
    {src&&!active&&<audio controls aria-label="我的跟读" onPlay={pause} src={src}/>}
    <small>{error||(active?'最多 60 秒，切句自动丢弃。':'录音仅供本句回放，不上传。')}</small></div>
}

function stamp(ms:number){
  const fmt=(n:number)=>String(Math.floor(n)).padStart(2,'0');
  return fmt(ms/3600000)+':'+fmt(ms/60000%60)+':'+fmt(ms/1000%60)+','+String(Math.round(ms%1000)).padStart(3,'0');
}
export function subtitle(lines:Sentence[]){
  return lines.map((s,i)=>[String(i+1),stamp(s.start_ms)+' --> '+stamp(s.end_ms),s.text,s.translation||''].join('\n').trimEnd()+'\n').join('\n');
}
export function Editor({lines,at,save,reset,preview,source,shared}:{shared:boolean;lines:Sentence[];at:number;save:(lines:Sentence[])=>void;reset:()=>void;preview:(a:number,b:number)=>void;source:()=>number}){
  const line=lines[at],next=lines[at+1],duration=line.end_ms-line.start_ms;
  const [text,setText]=useState(line.text),[zh,setZh]=useState(line.translation||'');
  const [second,setSecond]=useState(''),[zh2,setZh2]=useState('');
  const [split,setSplit]=useState(Math.round(line.start_ms+duration/2));
  const [error,notify]=useState('');
  const field=useRef<HTMLTextAreaElement>(null);
  const modified=(s:Sentence)=>({...s,id:'edit-'+uid()});
  function commit(merge=false){
    if(!text.trim()||!/[a-z]/i.test(text))return notify('请保留英文原句。');
    const copy=[...lines],a={...line,text:text.trim(),translation:zh.trim()};
    if(merge&&next){
      copy.splice(at,2,modified({...a,end_ms:next.end_ms,text:a.text+' '+next.text,translation:[a.translation,next.translation].filter(Boolean).join(' ')}));
    }else if(second.trim()){
      if(!/[a-z]/i.test(second)||split<=line.start_ms||split>=line.end_ms||!Number.isInteger(split))return notify('分句需要两段英文，并在本句范围内选择有效时间。');
      copy.splice(at,1,modified({...a,end_ms:split}),modified({...line,text:second.trim(),translation:zh2.trim(),start_ms:split}));
    }else copy[at]=modified(a);
    save(copy);
  }
  return <details className="cue-edit"><summary>校对字幕 · 拆句与合句</summary>
    <p>{shared?'此工作室的桌面和网页共用练习副本。':'本浏览器保存练习副本。'}原课保持不变。拆句时在英文框点选切分位置，听音后校准时间。译文请分别核对。</p>
    <textarea ref={field} aria-label="原句校对" value={text} onChange={e=>setText(e.target.value)} maxLength={2400}/>
    <input aria-label="原句译文" placeholder="中文译文（可选）" value={zh} onChange={e=>setZh(e.target.value)}/>
    <div className="chips"><button disabled={!!second} onClick={()=>{
      const i=field.current?.selectionStart||0;
      if(!text.slice(0,i).trim()||!text.slice(i).trim())return notify('先在英文框里将光标放在两个词之间。');
      setSecond(text.slice(i).trim());setText(text.slice(0,i).trim());notify('');
    }}>从光标拆开</button>
    <button disabled={!next||!!second||next.end_ms<=line.end_ms} onClick={()=>commit(true)}>合并下一句</button></div>
    {next&&<small>下句　{next.text}</small>}
    {!!second&&<><textarea aria-label="后半句" value={second} onChange={e=>setSecond(e.target.value)}/>
      <input placeholder="后半句译文" aria-label="后半句译文" value={zh2} onChange={e=>setZh2(e.target.value)}/>
      <label>切分时间　{(split/1000).toFixed(3)} s<input aria-label="切分毫秒" type="range" min={line.start_ms+1} max={line.end_ms-1} value={split} onChange={e=>setSplit(+e.target.value)}/></label>
      <div className="chips"><button onClick={()=>setSplit(Math.min(line.end_ms-1,Math.max(line.start_ms+1,source())))}>用当前播放位置</button>
      <button onClick={()=>preview(line.start_ms,split)}>试听前段</button><button onClick={()=>preview(split,line.end_ms)}>试听后段</button>
      <button onClick={()=>{setText(text+' '+second);setSecond('');setZh2('')}}>取消拆分</button></div></>}
    {!!error&&<p role="alert">{error}</p>}
    <p>改动的句子会重新开始排期，保留旧听写历史。已交付的字幕和精读课不会被改写。</p>
    <div className="chips"><button className="listen-primary" onClick={()=>commit()}>保存校对</button>
    <button onClick={()=>download(subtitle(lines),'edited.en.srt')}>导出当前 SRT</button>
    <button onClick={()=>{if(confirm('恢复本课原始分句？本机练习副本会被替换。'))reset()}}>恢复原始分句</button></div>
    <small>制作精读课时请重新导入校对后的字幕与对应片段，避免沿用未校对的原稿。</small>
  </details>
}
export function editKey(episode:EpisodePackage){
  return 'evs-cues:'+episode.episode.id+':'+episode.sentences.length+':'+revision(episode.sentences[0]);
}
