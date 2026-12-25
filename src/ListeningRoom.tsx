import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {formatClock, mediaFiles, timeIndex} from './shared';
import type {EpisodePackage,Sentence} from './shared';
import {Archive,online,useLog} from './Progress';
import {Coach,Recorder,Editor,editKey} from './PracticeTools';
import {Handouts} from './Handouts';
import {clean,differences,revision,summarize,uid} from './learning';
import type {Answer} from './learning';
import {compareLine} from './practice';
import './listening.css';

type Marks = Record<string,'miss'|'pass'>;
type Saved = {at?:number; marks?:Marks; speed?:number; blind?:boolean};

function recalled(key:string):Saved {
  try {return JSON.parse(localStorage.getItem(key)||'{}') || {};} catch {return {};}
}

export function ListeningRoom({episode,assetBase,onExit,startMs}:{
  episode:EpisodePackage;assetBase:string;onExit?:(ms:number)=>void;startMs?:number;
}) {
  const key = 'english-listening:v1:'+episode.episode.id;
  const quick='mode' in episode && episode.mode==='listening';
  const files=mediaFiles(episode),lesson=episode.episode.id, journal=useLog();
  const cueKey=editKey(episode);
  const localCourse=episode as EpisodePackage&{practice_copy?:{version:string;lines:Sentence[]|null};timing_method?:string};
  const copy=useRef(localCourse.practice_copy?.version);
  const saving=useRef(false);
  const [lines,update]=useState<Sentence[]>(()=>{
    try{
      if(localCourse.practice_copy)return localCourse.practice_copy.lines||episode.sentences;
      const edited=quick&&JSON.parse(localStorage.getItem(cueKey)||'null');
      if(Array.isArray(edited)&&edited.length&&edited.every(s=>typeof s?.text==='string'&&typeof s.id==='string'&&s.start_ms<s.end_ms))return edited;
    }catch{/* Use original segments. */}
    return episode.sentences;
  });
  const params=new URLSearchParams(location.search);
  const [target,setTarget]=useState(params.get('target')||'');
  const [last,setLast]=useState<Answer>();
  const played=useRef(false),assisted=useRef(false),until=useRef(0),visited=useRef(new Set<string>());
  const [saved] = useState(() => recalled(key));
  const [at,setAt] = useState(() => Math.max(0,Math.min(lines.length-1,
    startMs!==undefined ? timeIndex(lines,startMs) : Number.isInteger(saved.at) ? saved.at! : 0)));
  const [localMarks,setMarks] = useState<Marks>(saved.marks || {});
  const [speed,setSpeed] = useState([.5,.75,1,1.25,1.5].includes(saved.speed || 0)?saved.speed!:1);
  const [blind,setBlind] = useState(params.has('at')?true:(saved.blind??true));
  const [loop,setLoop] = useState(false), [playing,setPlaying] = useState(false);
  const [attempt,setAttempt] = useState(''), [submitted,setSubmitted] = useState('');
  const [revealed,setRevealed] = useState(false), [error,setError] = useState('');
  const [search,setSearch] = useState(''), [wrongOnly,setWrongOnly] = useState(false);
  const [page,setPage] = useState(Math.floor(at/40));
  const media = useRef<HTMLMediaElement|null>(null), field = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const bind = useCallback((node:HTMLMediaElement|null)=>{media.current=node;},[]);
  const line = lines[at], shown = !blind || revealed || !!submitted;
  const summary=useMemo(()=>summarize(journal.log.filter(a=>a.lesson===lesson)),[journal.log,lesson]);
  const marks=useMemo(()=>{
    const result={...localMarks};
    const revs=new Map(lines.map(s=>[s.id,revision(s)]));
    for(const s of summary){
      const a=s.last;
      if(!s.tries||revs.get(a.line)!==a.rev)continue;
      if(a.cause==='caption')delete result[a.line];
      else result[a.line]=a.diff.some(Boolean)?'miss':'pass';
    }
    return result;
  },[summary,lines,localMarks]);
  const current=summary.find(s=>s.last.line===line.id&&s.last.rev===revision(line));
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(timer)},[]);
  const due=useMemo(()=>{
    const indexes=new Map(lines.map((l,i)=>[l.id+'@'+revision(l),i]));
    return summary.filter(s=>s.due&&s.due<=now).map(s=>indexes.get(s.last.line+'@'+s.last.rev)??-1).filter(i=>i>=0);
  },[summary,now,lines]);
  const inspect=useMemo(()=>quick?lines.flatMap((s,i)=>!s.id.startsWith('edit-')&&(
    /[.!?]\s+[A-Z]/.test(s.text)||s.end_ms-s.start_ms<600||s.end_ms-s.start_ms>10000||
    clean(s.text).length>28||i>0&&s.start_ms<lines[i-1].end_ms)?[i]:[]):[],[lines,quick]);
  const [stale,dismiss]=useState(()=>params.has('rev')&&params.get('rev')!==revision(line));
  function record(mode:Answer['mode'],score=0,d:Pick<Answer,'miss'|'diff'>={miss:[],diff:[0,0,0]}){
    const answer:Answer={lesson,line:line.id,rev:revision(line),start:line.start_ms,id:uid(),at:Date.now(),score,mode,cause:'',target:mode==='transfer'?target:'',...d};
    void journal.save([answer]);return answer;
  }
  async function edit(next:Sentence[]){
    if(saving.current)return;
    saving.current=true;media.current?.pause();setError('');
    try{
      if(copy.current){
        const payload={lesson,version:copy.current,lines:next.map(s=>s.id.startsWith('edit-')?s:s.id)};
        const res=await fetch('/api/practice/cues',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
        const result=await res.json();
        if(!res.ok){setError(result.error||'保存失败，请刷新后重试。');return}
        copy.current=result.version;
      }else localStorage.setItem(cueKey,JSON.stringify(next));
    }catch{setError('分句保存失败，请检查本机服务或浏览器存储空间。');return;}
    finally{saving.current=false}
    update(next);setAt(Math.min(at,next.length-1));setSubmitted('');setAttempt('');setRevealed(false);setLast(undefined);
    setTarget('');played.current=false;assisted.current=true;setWrongOnly(false);
  }
  function preview(a:number,b:number){
    const p=media.current;if(!p)return;
    until.current=b;p.currentTime=a/1000;p.playbackRate=.75;void p.play().catch(()=>setError('请加载原声后重试。'));
  }
  const score = useMemo(()=>submitted?compareLine(line.text,submitted):null,[submitted,line]);
  const passed = useMemo(()=>lines.filter(s=>marks[s.id]==='pass').length,[marks,lines]);
  const wrong = useMemo(()=>lines.filter(s=>marks[s.id]==='miss').length,[marks,lines]);
  const filtered = useMemo(()=>lines.map((_,i)=>i).filter(i=>
    (!wrongOnly || marks[lines[i].id]==='miss') &&
    (!search.trim() || (lines[i].text+' '+lines[i].translation).toLowerCase().includes(search.trim().toLowerCase()))
  ),[wrongOnly,search,lines,marks]);
  const pages = Math.max(1,Math.ceil(filtered.length/40)), visiblePage=Math.min(page,pages-1);
  const visible = filtered.slice(visiblePage*40,visiblePage*40+40);

  useEffect(()=>{
    try {localStorage.setItem(key,JSON.stringify({at,marks,speed,blind}));}
    catch {setError('浏览器暂时无法保存练习进度，可在当前页面继续。');}
  },[at,marks,speed,key,blind]);
  useEffect(()=>{if(media.current)media.current.playbackRate=speed;},[speed]);
  const hintKey=key+':hint:'+line.id;
  function hint(){
    assisted.current=true;
    try{sessionStorage.setItem(hintKey,String(Date.now()))}catch{/* Memory-only protection. */}
  }
  useEffect(()=>{if(!blind||revealed)hint()},[blind,revealed,line.id]);
  useEffect(()=>{
    const box=list.current, item=box?.querySelector<HTMLElement>('[aria-current=true]');
    if (item && box) {
      const top=item.offsetTop-box.scrollTop;
      if (top<0 || top+item.offsetHeight>box.clientHeight) box.scrollTop=item.offsetTop-40;
    }
  },[at,visiblePage,blind]);

  function play(index=at) {
    const p=media.current;
    if (!p || !lines[index]) return;
    setError('');
    until.current=0;
    if(index===at)played.current=false;
    p.currentTime=lines[index].start_ms/1000;
    p.playbackRate=speed;
    void p.play().then(()=>{played.current=true;}).catch(e=>{if(e.name!=='AbortError')setError('未能播放，请检查原声文件是否与学习页保存在一起。');});
  }
  function choose(index:number,autoplay=true) {
    if (!lines[index]) return;
    media.current?.pause();
    if (index!==at||current?.due&&current.due<=Date.now()) {setAttempt('');setSubmitted('');setRevealed(false);setLast(undefined);setTarget('');played.current=false;assisted.current=!blind;dismiss(false);}
    setAt(index);
    const position=filtered.indexOf(index);
    if (position>=0) setPage(Math.floor(position/40));
    if (autoplay) play(index);
  }
  function neighbor(direction:number) {
    if (direction===1) return filtered.find(i=>i>at);
    for (let i=filtered.length-1;i>=0;i--) if(filtered[i]<at) return filtered[i];
    return undefined;
  }
  const prev=neighbor(-1), next=neighbor(1);
  function submit() {
    if (!attempt.trim()||submitted) return;
    const result=compareLine(line.text,attempt);
    if (!result) {setError('单次核对支持 1 至 400 个词，请缩短输入或查看原句。');return;}
    media.current?.pause();
    setSubmitted(attempt);
    const recent=current?.tries&&Date.now()-current.last.at<600000;
    const transferable=target&&!current?.tries&&clean(line.text).includes(target)&&journal.log.some(a=>a.miss.includes(target)&&(a.lesson!==lesson||a.line!==line.id));
    let recentHint=false;
    try{recentHint=Date.now()-Number(sessionStorage.getItem(hintKey))<600000}catch{/* unavailable */}
    const aided=!played.current||assisted.current||!blind||revealed||recent||recentHint;
    setLast(record(aided?'aided':transferable?'transfer':'blind',result.score,differences(result.diff)));
    assisted.current=true;
    setMarks(old=>({...old,[line.id]:result.edits?'miss':'pass'}));
  }
  // Use only the media clock. Avoid a second audio element for dictation.
  useEffect(()=>{
    const p=media.current;
    if (!playing || !p) return;
    let frame=0;
    const tick=()=>{
      if (!p.seeking && p.currentTime*1000>=(until.current||line.end_ms)) {
        if (loop&&!until.current) p.currentTime=line.start_ms/1000;
        else {p.pause();until.current=0;return;}
      }
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[playing,line,loop]);
  const events={
    onPlay:()=>{setPlaying(true);
      if(!visited.current.has(line.id)&&!current){visited.current.add(line.id);record('seen');}
    }, onPause:()=>setPlaying(false),
    onEnded:()=>{if(loop)play();},
    onLoadedMetadata:()=>{if(media.current)media.current.currentTime=line.start_ms/1000;},
    onError:()=>setError('原声文件无法读取，请保留完整学习包。'),
  };
  return <main className="listen-room">
    <header><div>{onExit?<button onClick={()=>onExit(line.start_ms)}>← {quick?'学习集':'精读页'}</button>:
      <span>离线学习包</span>}<b>逐句精听</b></div>
      {quick&&<a href={assetBase+'subtitles.en.srt'} download>英文字幕 ↓</a>}
    </header>
    <div className="listen-title"><div><small>{quick?episode.source?.name:'英语精听工作室'}　/　{formatClock(episode.episode.duration_s)}</small>
      <h1>{episode.episode.title_zh||episode.episode.title}</h1></div>
      <div className="listen-progress"><span>听写全对 <b>{passed} / {lines.length}</b></span>
        <progress aria-label="听写全对进度" value={passed} max={lines.length}/></div></div>
    <div className="listen-grid">
      <section className="listen-focus">
        {files.video?<video ref={bind} src={assetBase+files.video} playsInline preload="metadata" aria-label="本句原视频" {...events}/>:
          <audio ref={bind} src={assetBase+files.audio} preload="metadata" {...events}/>}
        <div className="listen-panel">
          {stale&&<p role="alert">旧记录对应的分句已改变。已定位到附近时间，请核对后重新练习。</p>}
          {!!target&&<p className="transfer-note">换句挑战 · 不看参考稿，试着在新语境中捕捉上次的错词。</p>}
          <div className="listen-meta"><b>第 {at+1} 句</b>
            <time>{formatClock(line.start_ms/1000)} – {formatClock(line.end_ms/1000)}　{((line.end_ms-line.start_ms)/1000).toFixed(1)} s</time>
            <button aria-pressed={blind} onClick={()=>{setBlind(!blind);setRevealed(false);setSubmitted('');}}>{blind?'盲听中':'看字幕'}</button>
          </div>
          <div className="listen-transport">
            <button disabled={prev===undefined} onClick={()=>prev!==undefined&&choose(prev)}>上一句</button>
            <button className="listen-primary" onClick={()=>playing?media.current?.pause():play()}>{playing?'Ⅱ 暂停':'▶ 播放本句'}</button>
            <button disabled={next===undefined} onClick={()=>next!==undefined&&choose(next)}>下一句</button>
            <button aria-pressed={loop} onClick={()=>setLoop(!loop)}>↻ 循环</button>
            <select value={speed} onChange={e=>setSpeed(Number(e.target.value))} aria-label="播放速度">
              {[.5,.75,1,1.25,1.5].map(n=><option value={n} key={n}>{n}×</option>)}
            </select>
          </div>
          <div className="listen-answer" aria-live="polite">
            {shown?<><strong lang="en">{line.text}</strong>{line.translation&&<p>{line.translation}</p>}</>:
              <button onClick={()=>setRevealed(true)}>先听原声，点此查看原句</button>}
          </div>
          <label>听写本句<textarea ref={field} lang="en" spellCheck={false} maxLength={4000}
            value={attempt} rows={2} placeholder="输入听到的英文，按 Enter 核对"
            onChange={e=>{setAttempt(e.target.value);setSubmitted('');}}
            onKeyDown={e=>{if(e.nativeEvent.isComposing)return;
              if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(e.ctrlKey||e.metaKey)play();else submit();}
            }}/></label>
          {score&&<div className="listen-result" role="status"><b>{score.edits?'匹配度 '+score.score+'% · '+score.edits+' 处不同':'本句全对'}</b>
            {score.edits>0&&<p lang="en">{score.diff.map((d,i)=><span key={i}>
              {d.kind==='correct'?d.expected:<>{d.typed&&<del>{d.typed}</del>} {d.expected&&<ins>{d.expected}</ins>}</>} </span>)}</p>}
            {score.edits>0&&<small>划线为多写或错写，下划线为建议补入的词。请结合原声核对字幕。</small>}
          </div>}
          {score&&last&&<div className="memory-note">
            {last.mode==='aided'?'本轮为辅助练习，未计为独立通过。':last.mode==='transfer'?'换句盲听。':'独立盲听。'}
            {last.cause!=='caption'&&current?.due?'下次复测 '+new Date(current.due).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''}
          </div>}
          {score&&score.edits>0&&last&&<Coach key={last.id} a={last} diff={score.diff} setCause={cause=>{
            const a={...last,cause};setLast(a);void journal.save([a],true);
          }} lesson={lesson} line={line} lines={lines} move={(i,t)=>{choose(i);setTarget(t);}} replay={term=>{
            const w=episode.words.find(w=>w.sentence_id===line.id&&clean(w.text).includes(term));
            preview(w?Math.max(0,w.start_ms-850):line.start_ms,w?w.end_ms+850:line.end_ms);
          }}/>}
          {(error||journal.error)&&<p role="alert">{error||journal.error}</p>}
          <div className="listen-actions"><button className="listen-primary" disabled={!attempt.trim()||!!submitted} onClick={submit}>核对听写</button>
            <button onClick={()=>{setSubmitted('');setRevealed(false);setAttempt('');if(current?.due&&current.due<=Date.now())assisted.current=!blind;field.current?.focus();play();}}>重新听写</button>
            <small>Ctrl + Enter 重听 · 忽略大小写和句末标点</small>
          </div>
          <Recorder key={line.id} pause={()=>media.current?.pause()}/>
          <div onClickCapture={hint}>
            {quick&&<Editor shared={!!copy.current} key={line.id} lines={lines} at={at} save={edit} reset={()=>edit(episode.sentences)}
              source={()=>Math.round((media.current?.currentTime||0)*1000)} preview={preview}/>}
            <Handouts episode={episode} lines={lines}/>
          </div>
        </div>
      </section>
      <aside>
        {!!inspect.length&&<button className="due-now" onClick={()=>{setWrongOnly(false);setSearch('');choose(inspect.find(i=>i>at)??inspect[0]);}}>回听疑似断句 · {inspect.length} 处 →</button>}
        {quick&&localCourse.timing_method==='aligned_cues'&&<p>本段采用本地词界复核，仍可手动校对。</p>}
        {!!due.length&&<button className="due-now" onClick={()=>{setBlind(true);setWrongOnly(false);setSearch('');choose(due[0]);}}>到期复习 · {due.length} 句 →</button>}
        <div className="listen-meta"><h2>句子列表</h2>
          <button aria-pressed={wrongOnly} onClick={()=>{setWrongOnly(!wrongOnly);setPage(0);}}>错句复习 · {wrong}</button></div>
        <input type="search" aria-label="搜索全部句子" placeholder="搜索全部句子" value={search} onChange={e=>{setPage(0);setSearch(e.target.value);}}/>
        <div ref={list} className="listen-lines">{visible.map(i=><button key={lines[i].id} aria-current={at===i} onClick={()=>choose(i)}>
          <time>{formatClock(lines[i].start_ms/1000)}</time>
          <span>{blind?'第 '+(i+1)+' 句':lines[i].text}</span>
          <small>{marks[lines[i].id]==='miss'?'待练':marks[lines[i].id]==='pass'?'全对':''}</small>
        </button>)}
        {!visible.length&&<p>{wrongOnly&&!wrong?'暂无错句，核对听写后会自动收集。':'没有匹配的句子。'}</p>}</div>
        {pages>1&&<div className="listen-pages"><button disabled={!visiblePage} onClick={()=>setPage(visiblePage-1)}>上一页</button>
          {visiblePage+1} / {pages}<button disabled={visiblePage+1>=pages} onClick={()=>setPage(visiblePage+1)}>下一页</button></div>}
        <p>{online()?'同一工作室共享听写记录。':'离线记录保存在当前浏览器，可导出合并。'}首次盲听后作答，查看提示或 10 分钟内重练只算辅助练习。</p>
        <Archive journal={journal}/>
      </aside>
    </div>
  </main>;
}
