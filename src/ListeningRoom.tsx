import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {formatClock, mediaFiles, timeIndex} from './shared';
import type {EpisodePackage} from './shared';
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
  const lines = episode.sentences, files = mediaFiles(episode);
  const [saved] = useState(() => recalled(key));
  const [at,setAt] = useState(() => Math.max(0,Math.min(lines.length-1,
    startMs!==undefined ? timeIndex(lines,startMs) : Number.isInteger(saved.at) ? saved.at! : 0)));
  const [marks,setMarks] = useState<Marks>(saved.marks || {});
  const [speed,setSpeed] = useState([.5,.75,1,1.25,1.5].includes(saved.speed || 0)?saved.speed!:1);
  const [blind,setBlind] = useState(saved.blind??true);
  const [loop,setLoop] = useState(false), [playing,setPlaying] = useState(false);
  const [attempt,setAttempt] = useState(''), [submitted,setSubmitted] = useState('');
  const [revealed,setRevealed] = useState(false), [error,setError] = useState('');
  const [search,setSearch] = useState(''), [wrongOnly,setWrongOnly] = useState(false);
  const [page,setPage] = useState(Math.floor(at/40));
  const media = useRef<HTMLMediaElement|null>(null), field = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const bind = useCallback((node:HTMLMediaElement|null)=>{media.current=node;},[]);
  const line = lines[at], shown = !blind || revealed || !!submitted;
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
    p.currentTime=lines[index].start_ms/1000;
    p.playbackRate=speed;
    void p.play().catch(e=>{if(e.name!=='AbortError')setError('未能播放，请检查原声文件是否与学习页保存在一起。');});
  }
  function choose(index:number,autoplay=true) {
    if (!lines[index]) return;
    media.current?.pause();
    if (index!==at) {setAttempt('');setSubmitted('');setRevealed(false);}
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
    if (!attempt.trim()) return;
    const result=compareLine(line.text,attempt);
    if (!result) {setError('单次核对支持 1 至 400 个词，请缩短输入或查看原句。');return;}
    media.current?.pause();
    setSubmitted(attempt);
    setMarks(old=>({...old,[line.id]:result.edits?'miss':'pass'}));
  }
  // Use only the media clock. Avoid a second audio element for dictation.
  useEffect(()=>{
    const p=media.current;
    if (!playing || !p) return;
    let frame=0;
    const tick=()=>{
      if (!p.seeking && p.currentTime*1000>=line.end_ms) {
        if (loop) p.currentTime=line.start_ms/1000;
        else {p.pause();return;}
      }
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[playing,line,loop]);
  const events={
    onPlay:()=>setPlaying(true), onPause:()=>setPlaying(false),
    onEnded:()=>{if(loop)play();},
    onLoadedMetadata:()=>{if(media.current)media.current.currentTime=line.start_ms/1000;},
    onError:()=>setError('原声文件无法读取，请保留完整学习包。'),
  };
  const quick='mode' in episode && episode.mode==='listening';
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
          {error&&<p role="alert">{error}</p>}
          <div className="listen-actions"><button className="listen-primary" disabled={!attempt.trim()} onClick={submit}>核对听写</button>
            <button onClick={()=>{setSubmitted('');setRevealed(false);setAttempt('');field.current?.focus();play();}}>重新听写</button>
            <small>Ctrl + Enter 重听 · 忽略大小写和句末标点</small>
          </div>
        </div>
      </section>
      <aside>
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
        <p>进度和错句保存在当前浏览器。{quick?'字幕按句定位，未逐词校准。':'核对结果仅用于听写练习。'}</p>
      </aside>
    </div>
  </main>;
}
