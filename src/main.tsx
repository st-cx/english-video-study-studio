import {useCallback,useEffect,useRef,useState} from 'react';
import type {FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import type {EpisodePackage} from './shared';
import {formatClock,mediaFiles} from './shared';
import {StudySession} from './StudySession';
import './studio.css';
import {ProductionOptions} from './ProductionOptions';
import type {SmartSubStatus,Transcription} from './ProductionOptions';
import {matchSubtitles} from './practice';
import './workspace.css';
import {CreatorStudio} from './CreatorStudio';
import {ProgressDesk} from './Progress';

type Job={mode?:string;id:string;episode_id:string;title:string;status:string;stage:string;progress:number;message:string;error?:string;study_url?:string;video_url?:string};
type Status={bundled?:boolean;listen_only?:boolean;smartsub?:SmartSubStatus;api_key_configured:boolean;model:string;base_url:string};
type EpisodeItem={mode?:string;id:string;title:string;title_zh?:string;duration_s:number;study_url?:string;source?:{name?:string;kind?:string};artifacts?:{study:string;video:string}};
type Inspection={title?:string;duration_s?:number;source_kind?:string;source_url?:string;entries?:{url?:string;webpage_url?:string;source_url?:string;title?:string;id?:string}[];audio_streams?:{index:number;codec_name?:string;tags?:{language?:string;title?:string}}[]};
type Upload={upload_id:string;chunk_size:number;received_bytes:number;complete?:boolean};
type AudioStream={index:number;language?:string;title?:string;channels?:number;default?:boolean};
type AudioInspection={duration_s:number;audio_streams:AudioStream[];suggested_audio_stream_index?:number;video?:unknown};
type CreationOptions={smartsub?:Transcription;start_ms?:number;end_ms?:number;audio_stream_index?:number;render_mode:string};
type PendingUpload={upload_id:string;file_name:string;title:string;subtitle_upload_id?:string;options:CreationOptions;inspection:AudioInspection;selected?:number};
const pendingKey='english-studio:pending-audio:v4';
function initialPending():PendingUpload[]{try{const value=JSON.parse(localStorage.getItem(pendingKey)||'[]');return Array.isArray(value)?value.filter(p=>typeof p.upload_id==='string'&&Array.isArray(p.inspection?.audio_streams)):[];}catch{return [];}}
function streamLabel(stream:AudioStream){const lang=(stream.language||'und').toLowerCase(),name:Record<string,string>={en:'英语',eng:'英语',zh:'中文',zho:'中文',chi:'中文',ja:'日语',jpn:'日语',und:'语言未知'};return `音轨 ${stream.index} · ${name[lang]||lang}${stream.title?' · '+stream.title:''}${stream.channels?' · '+stream.channels+' 声道':''}${stream.default?'（默认）':''}`;}
function AudioTrackPicker({item,onSelect,onStart,onDismiss}:{item:PendingUpload;onSelect:(index:number)=>void;onStart:()=>Promise<void>;onDismiss:()=>void}){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  return <section className="audio-track-choice" data-upload-id={item.upload_id}><small>原声选择</small><h3>{item.file_name}</h3><p>检测到多条可选音轨。先试听，选择你要学习的英语原声。</p><label>学习音轨<select aria-label={`学习音轨：${item.file_name}`} value={item.selected??''} onChange={e=>onSelect(Number(e.target.value))}><option value="" disabled>请选择并试听一条音轨</option>{item.inspection.audio_streams.map(s=><option value={s.index} key={s.index}>{streamLabel(s)}</option>)}</select></label>{item.selected!==undefined&&<div className="track-preview"><small>所选音轨前 12 秒试听</small><audio className="track-preview-player" controls preload="none" aria-label={`试听音轨 ${item.selected}`} src={`/api/uploads/${encodeURIComponent(item.upload_id)}/preview?stream=${item.selected}`} onPlay={e=>{const current=e.currentTarget;document.querySelectorAll<HTMLAudioElement>('.track-preview-player').forEach(p=>{if(p!==current)p.pause();});}}/></div>}{error&&<p className="job-error" role="alert">{error}</p>}<div><button disabled={busy} onClick={onDismiss}>暂不制作</button><button className="primary" disabled={busy||item.selected===undefined} onClick={async()=>{setBusy(true);setError('');try{await onStart();}catch(e){setError(message(e));}finally{setBusy(false);}}}>{busy?'正在添加…':'开始制作'}</button></div><small>素材已保存在本机；刷新页面后仍可继续选择。</small></section>;
}
async function api<T>(url:string,options:RequestInit={}):Promise<T>{const response=await fetch(url,{...options,headers:{...(options.body?{'Content-Type':'application/json'}:{}),...options.headers}});const value=await response.json().catch(()=>({}));if(!response.ok)throw Error(value.error||`请求失败（${response.status}）`);return value as T;}
function message(error:unknown){return error instanceof Error?error.message:String(error);}
function seconds(text:string):number|undefined{if(!text.trim())return undefined;const parts=text.trim().split(':');if(parts.length>3||parts.some(p=>!/^\d+(\.\d+)?$/.test(p)))throw Error('时间请使用秒数或 时:分:秒。');return parts.reduce((sum,p)=>sum*60+Number(p),0);}
function range(start:string,end:string){const a=seconds(start),b=seconds(end);if(a!==undefined&&b!==undefined&&b<=a)throw Error('结束时间需要晚于开始时间。');return {start_ms:a===undefined?undefined:Math.round(a*1000),end_ms:b===undefined?undefined:Math.round(b*1000)};}
const statusNames:Record<string,string>={queued:'排队中',running:'处理中',review:'待检查',paused:'已暂停',pausing:'正在暂停',pause_requested:'正在暂停',ready:'已完成',completed:'已完成',complete:'已完成',prepared:'学习页已就绪',failed:'处理失败',exporting:'正在导出',rendering:'正在导出'};
type ReviewFinding={start_ms:number;end_ms:number;reason:string;recognized?:string;reference?:string;text?:string};
function Review({job,onContinue}:{job:Job;onContinue:(text:string,chapterId?:string)=>Promise<void>}){
  const [pkg,setPkg]=useState<EpisodePackage|null>(null),[text,setText]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[chapterId,setChapterId]=useState('');
  const audio=useRef<HTMLAudioElement>(null),stopAt=useRef<number|null>(null);
  useEffect(()=>{let active=true;api<EpisodePackage>(`/api/episode?practice_copy=1&id=${encodeURIComponent(job.episode_id)}`).then(p=>{if(!active)return;setPkg(p);const first=p.chapters?.find(c=>c.status==='review');setChapterId(first?.id||'');setText(first?p.sentences.filter(s=>s.start_ms>=first.start_ms&&s.start_ms<first.end_ms).map(s=>s.text).join('\n'):p.review.recognized_transcript||'');}).catch(e=>setError(message(e)));return()=>{active=false;};},[job.episode_id]);
  function choose(id:string){setChapterId(id);if(!id&&pkg?.chapters?.some(c=>c.status==='review')){setText('');return;}const c=pkg?.chapters?.find(c=>c.id===id);setText(c?pkg!.sentences.filter(s=>s.start_ms>=c.start_ms&&s.start_ms<c.end_ms).map(s=>s.text).join('\n'):pkg?.review.recognized_transcript||'');}
  async function replay(item:ReviewFinding){const player=audio.current;if(!player)return;stopAt.current=(item.end_ms+1800)/1000;player.currentTime=Math.max(0,(item.start_ms-1800)/1000);try{await player.play();}catch(e){setError(message(e));}}
  const chapters=pkg?.chapters?.filter(c=>c.status==='review'&&(!chapterId||c.id===chapterId))||[];
  const findings=chapters.flatMap(c=>{const details=c as typeof c&{reference_issues?:ReviewFinding[];alignment_issues?:ReviewFinding[]};return [...(details.reference_issues||[]),...(details.alignment_issues||[])];});
  const structural=(pkg?.quality as (EpisodePackage['quality']&{structural_issues?:ReviewFinding[]})|undefined)?.structural_issues||[];
  const shown=[...findings,...structural.filter(i=>!chapterId||chapters.some(c=>i.start_ms<c.end_ms&&i.end_ms>c.start_ms))].sort((a,b)=>a.start_ms-b.start_ms);
  return <details className="review-box"><summary>核对识别稿并继续</summary>{error&&<p role="alert" className="notice error">{error}</p>}{pkg&&<>
    <audio ref={audio} controls preload="metadata" src={`/files/${encodeURIComponent(pkg.episode.id)}/${mediaFiles(pkg).audio}`} aria-label="待检查原声" onSeeked={()=>{if(audio.current&&stopAt.current!==null&&audio.current.currentTime>stopAt.current)stopAt.current=null;}} onTimeUpdate={()=>{if(audio.current&&stopAt.current!==null&&audio.current.currentTime>=stopAt.current){audio.current.pause();stopAt.current=null;}}}/>
    {pkg.chapters?.some(c=>c.status==='review')&&<label>修正范围<select aria-label="修正章节" value={chapterId} onChange={e=>choose(e.target.value)}><option value="">请选择一个学习单元</option>{pkg.chapters.filter(c=>c.status==='review').map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label>}
    {shown.length>0&&<div className="review-findings"><strong>{shown.length} 处需要核对</strong><p>点击时间回听前后原声；参考字幕可能省略口头语，请以实际听到的内容为准。</p><ol>{shown.map((item,i)=><li key={`${item.start_ms}-${i}`}><button type="button" onClick={()=>void replay(item)} aria-label={`回听 ${formatClock(item.start_ms/1000)}`}>▶ {formatClock(item.start_ms/1000)}</button><div><small>{item.reason}</small>{(item.recognized!==undefined||item.text)&&<p>识别：<b>{(item.recognized??item.text)||'（无）'}</b></p>}{item.reference!==undefined&&<p>参考：{item.reference||'（无）'}</p>}</div></li>)}</ol></div>}
    <details><summary>参考文稿</summary><pre>{pkg.review.official_transcript||'没有附加参考文稿。'}</pre></details>
  </>}<label>校正后的英文稿<textarea value={text} onChange={e=>setText(e.target.value)} rows={8}/></label><button disabled={busy||!pkg||!text.trim()} className="primary" onClick={async()=>{setBusy(true);setError('');try{await onContinue(text,chapterId||undefined);}catch(e){setError(message(e));}finally{setBusy(false);}}}>{busy?'正在继续…':'确认并继续'}</button></details>;
}

function VideoDesk({courses,refresh}:{courses:EpisodeItem[];refresh:()=>Promise<void>}){
  const [chosen,select]=useState(''), [profile,setProfile]=useState('landscape');
  const [start,from]=useState(''),[end,to]=useState('');
  const [result,set]=useState<{message:string;url?:string}>(),[busy,toggle]=useState(false);
  const [batch,list]=useState<{name:string;message:string;valid:boolean}[]>([]);
  if(!courses.length)return null;
  async function checkAll(){
    toggle(true);set(undefined);list([]);
    try{
      for(const item of courses){
        const body=JSON.stringify({episode_id:item.id,profile:'landscape'});
        const report=await api<{url?:string;message:string}>('/api/video/check',{method:'POST',body})
          .catch(e=>({message:message(e),url:undefined}));
        list(old=>[...old,{name:item.title_zh||item.title,message:report.message,valid:!!report.url}]);
      }
    }finally{toggle(false)}
  }
  async function run(check:boolean){
    toggle(true);set(undefined);
    try{
      const body=JSON.stringify({...range(start,end),episode_id:chosen||courses[0].id,profile});
      const record=await api<{message:string;url?:string}>(check?'/api/video/check':'/api/video/export',{method:'POST',body});
      set(check?record:{message:'任务已进入制作队列，可在队列中查看进度和下载。'});
      if(!check)await refresh();
    }catch(e){set({message:message(e)});}finally{toggle(false);}
  }
  return <details className="video-desk studio-panel"><summary>成片检查与分段导出</summary>
    <fieldset disabled={busy} onChange={()=>set(undefined)}>
      <label>精读课<select value={chosen||courses[0].id} onChange={e=>select(e.target.value)}>
        {courses.map(e=><option value={e.id} key={e.id}>{e.title_zh||e.title}</option>)}</select></label>
      <label>视频画幅<select value={profile} onChange={e=>setProfile(e.target.value)}>
        <option value="landscape">横屏 16∶9 · 1920 × 1080</option><option value="portrait">竖屏 9∶16 · 1080 × 1920</option></select></label>
      <div><input aria-label="片段开始" placeholder="起点 0:00" value={start} onChange={e=>from(e.target.value)}/>
      <input aria-label="片段结束" placeholder="终点 留空到结尾" value={end} onChange={e=>to(e.target.value)}/></div>
      <p>填秒数或分秒。先核对旧成片，导出时只重做失效或缺失的版本。同一画幅和区间的旧文件在成功后被替换。</p>
      <div><button onClick={()=>void run(true)}>检查成片</button><button className="primary" onClick={()=>void run(false)}>导出 MP4</button></div>
      <button onClick={()=>void checkAll()}>检查全部横屏整课 · {courses.length}</button>
    </fieldset>
    {batch.length>0&&<details className="migration-report" open>
      <summary>已检查 {batch.length} 课 · 通过 {batch.filter(r=>r.valid).length} 课</summary>
      {batch.map((r,i)=><p key={i}><b>{r.name}</b><br/>{r.message}</p>)}</details>}
    <p role="status">{busy?'正在检查…':result?.message} {result?.url&&<a download href={result.url}>下载视频 ↓</a>}</p>
  </details>
}
function JobRow({job,action,lite}:{job:Job;action:(job:Job,verb:string,payload?:object)=>Promise<void>;lite:boolean}){
  const [profile,setProfile]=useState('landscape');
  const [start,setStart]=useState(''),[end,setEnd]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const run=async(verb:string,payload?:object)=>{setBusy(true);setError('');try{await action(job,verb,payload);}catch(e){setError(message(e));}finally{setBusy(false);}};
  return <article className="job-card" data-job-id={job.id}><div className="job-top"><div><small>{statusNames[job.status]||job.status}</small><h3>{job.title||'新学习任务'}</h3></div><span>{Math.round(job.progress||0)}%</span></div><progress value={job.progress||0} max="100"/><p>{job.message||job.stage}</p>{job.error&&<p className="job-error">{job.error}</p>}{error&&<p role="alert" className="job-error">{error}</p>}<div className="job-actions">{job.study_url&&<a className="secondary" href={'/?episode='+encodeURIComponent(job.episode_id)}>打开学习页 ↗</a>}{!lite&&job.mode==='listening'&&job.status==='complete'&&<details className="promote"><summary>继续制作精读课</summary>
    <p>沿用本次原声和字幕，独立逐词对齐。英文文本和上下文会发给已配置的教学模型，原有精听包会保留。</p>
    <button type="button" disabled={busy} onClick={()=>void run('teach',{confirm_teaching:true})}>确认并生成精读页</button>
  </details>}{job.video_url&&<a className="secondary" href={job.video_url} download>下载视频</a>}{['running','queued'].includes(job.status)&&<button disabled={busy} onClick={()=>void run('pause')}>暂停</button>}{job.status==='paused'&&<button disabled={busy} onClick={()=>void run('resume')}>继续处理</button>}{job.status==='failed'&&<button disabled={busy} onClick={()=>void run('retry')}>重试失败步骤</button>}{['ready','prepared','completed','complete','review'].includes(job.status)&&job.episode_id&&job.mode!=='listening'&&<details className="export-panel"><summary>导出学习视频</summary><select aria-label="导出画幅" value={profile} onChange={e=>setProfile(e.target.value)}><option value="landscape">横屏 16∶9</option><option value="portrait">竖屏 9∶16</option></select><label>开始<input value={start} onChange={e=>setStart(e.target.value)} placeholder="留空从头"/></label><label>结束<input value={end} onChange={e=>setEnd(e.target.value)} placeholder="留空到结尾"/></label><small>可填秒数或 01:20。留空导出全片。</small><button disabled={busy} onClick={()=>{try{void run('export',{...range(start,end),profile});}catch(e){setError(message(e));}}}>导出 MP4</button></details>}</div>{job.status==='review'&&job.episode_id&&<Review job={job} onContinue={(corrected_transcript,chapter_id)=>run('continue',{corrected_transcript,chapter_id})}/>}</article>;
}
function Studio(){
  const [preferQuick,setQuick]=useState(false),[choice,setChoice]=useState<Transcription|null>(null);
  const [filter,setFilter]=useState(''),[onlyActive,setOnlyActive]=useState(false);
  const [creatorOpen,setCreatorOpen]=useState(()=>location.hash==='#creator-workspace');
  const [status,setStatus]=useState<Status|null>(null),[jobs,setJobs]=useState<Job[]>([]),[episodes,setEpisodes]=useState<EpisodeItem[]>([]),[error,setError]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[tab,setTab]=useState<'links'|'local'>('local');
  const lite=!!status?.listen_only, quick=lite||preferQuick;
  const [urls,setUrls]=useState(''),[inspections,setInspections]=useState<{input:string;info?:Inspection;error?:string}[]>([]),[selectedUrls,setSelectedUrls]=useState<string[]>([]);
  const [media,setMedia]=useState<File[]>([]),[subtitles,setSubtitles]=useState<File[]>([]),[title,setTitle]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState(''),[track,setTrack]=useState(''),[renderMode,setRenderMode]=useState('auto'),[uploadProgress,setUploadProgress]=useState('');
  const [settingsOpen,setSettingsOpen]=useState(false),[settings,setSettings]=useState({base_url:'',model:'',api_key:''}),[settingsBusy,setSettingsBusy]=useState(false),[settingsMessage,setSettingsMessage]=useState('');const dirty=useRef(false);
  const [opening,setOpening]=useState<EpisodePackage|null>(null);
  const [pendingUploads,setPendingUploads]=useState<PendingUpload[]>(initialPending);
  useEffect(()=>{try{localStorage.setItem(pendingKey,JSON.stringify(pendingUploads));}catch{}},[pendingUploads]);
  const initialized=useRef(false);
  const refresh=useCallback(async()=>{
    try{
      const [s,j,e]=await Promise.all([api<Status>('/api/status'),api<Job[]>('/api/jobs'),api<EpisodeItem[]>('/api/episodes')]);
      setStatus(s);
      if(s.listen_only)setTab('local');
      if(!initialized.current){
        initialized.current=true;
        if(s.bundled){
          setQuick(true);
          if(s.smartsub?.available)setChoice({engine:'builtin',model:s.smartsub.default_model});
        }
      }
      setJobs(j);setEpisodes(e);
      if(!dirty.current)setSettings(old=>({...old,base_url:s.base_url||'',model:s.model||''}));
    }catch(e){setError(message(e));}
  },[]);
  const running=jobs.some(j=>['queued','running','pause_requested','exporting'].includes(j.status));
  useEffect(()=>{
    if(opening)return;
    let stopped=false,timer=0,inFlight=false;
    const update=async()=>{
      if(inFlight||stopped||document.hidden)return;
      inFlight=true;
      window.clearTimeout(timer);
      try{await refresh();}finally{
        inFlight=false;
        if(!stopped)timer=window.setTimeout(update,running?3000:20000);
      }
    };
    void update();
    document.addEventListener('visibilitychange',update);
    return()=>{stopped=true;window.clearTimeout(timer);document.removeEventListener('visibilitychange',update);};
  },[refresh,running,opening]);
  useEffect(()=>{const id=new URLSearchParams(location.search).get('episode');if(id)api<EpisodePackage>(`/api/episode?practice_copy=1&id=${encodeURIComponent(id)}`).then(setOpening).catch(e=>setError(message(e)));},[]);
  const inputUrls=()=>urls.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  function spec(){const limits=range(start,end);if(track.trim()&&!/^\d+$/.test(track.trim()))throw Error('音轨索引需要填写非负整数。');
    if(choice&&!status?.smartsub?.available)throw Error('请先安装妙幕命令行，或关闭妙幕转写后导入字幕。');
    if(choice&&!/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,95}$/.test(choice.model.trim()))throw Error('请填写妙幕中已安装的本地模型 ID。');
    return {...limits,audio_stream_index:track.trim()?Number(track):undefined,render_mode:quick?'listening':renderMode,
      ...(choice?{smartsub:{...choice,model:choice.model.trim()}}:{})};}
  async function inspect(){setBusy(true);setError('');setInspections([]);setSelectedUrls([]);try{const list=inputUrls();if(!list.length)throw Error('请先粘贴至少一个链接。');if(list.length>25)throw Error('每批最多预检 25 个链接。');const results=await Promise.all(list.map(async input=>{try{return {input,info:await api<Inspection>('/api/sources/inspect',{method:'POST',body:JSON.stringify({url:input})})};}catch(e){return {input,error:message(e)};}}));setInspections(results);setSelectedUrls(results.flatMap(r=>r.info?.entries?.length?r.info.entries.map(e=>e.source_url||e.url||e.webpage_url||'').filter(Boolean):r.info?[r.input]:[]));}catch(e){setError(message(e));}finally{setBusy(false);}}
  async function createLinks(event:FormEvent){event.preventDefault();setBusy(true);setError('');setNote('');try{const list=inspections.length?selectedUrls:inputUrls();if(!list.length)throw Error('请选择至少一个可处理的链接。');if(list.length>25)throw Error('每批最多创建 25 个任务。');await api('/api/jobs',{method:'POST',body:JSON.stringify({specs:list.map(url=>({url,...spec()}))})});setNote(`已添加 ${list.length} 个任务。`);await refresh();}catch(e){setError(message(e));}finally{setBusy(false);}}
  async function upload(file:File,role:'media'|'subtitle'):Promise<string>{
    const storageKey=`english-upload:${role}:${file.name}:${file.size}:${file.lastModified}`;let state:Upload|undefined;
    try{const id=localStorage.getItem(storageKey);if(id)state=await api<Upload>(`/api/uploads/${encodeURIComponent(id)}`);}catch{}
    if(!state){state=await api<Upload>('/api/uploads',{method:'POST',body:JSON.stringify({name:file.name,size:file.size,role})});try{localStorage.setItem(storageKey,state.upload_id);}catch{}}
    let offset=state.received_bytes||0;const chunkSize=Math.min(state.chunk_size||8388608,8388608);
    while(offset<file.size){const chunk=file.slice(offset,Math.min(file.size,offset+chunkSize));let succeeded=false;for(let attempt=0;attempt<3&&!succeeded;attempt++){try{const response=await fetch(`/api/uploads/${encodeURIComponent(state.upload_id)}`,{method:'PUT',headers:{'Content-Type':'application/octet-stream','X-Chunk-Offset':String(offset)},body:chunk});const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error||'上传分块未成功。');offset=Number(result.received_bytes??offset+chunk.size);succeeded=true;}catch(e){if(attempt===2)throw e;const latest=await api<Upload>(`/api/uploads/${encodeURIComponent(state.upload_id)}`);if(latest.received_bytes>offset){offset=latest.received_bytes;succeeded=true;}}}setUploadProgress(`${file.name} · ${Math.round(offset/file.size*100)}%（已传 ${(offset/1048576).toFixed(1)} / ${(file.size/1048576).toFixed(1)} MiB）`);}
    if(role==='subtitle')await api(`/api/uploads/${encodeURIComponent(state.upload_id)}/complete`,{method:'POST',body:JSON.stringify({})});return state.upload_id;
  }
  async function importLocal(event:FormEvent){event.preventDefault();setBusy(true);setError('');setNote('');let submitted=0,waiting=0;try{if(!media.length)throw Error('请选择至少一个视频或音频文件。');const options=spec();
    const files=choice?[]:subtitles;
    const matches=matchSubtitles(media.map(f=>f.name),files.map(f=>f.name));
    if(quick&&!choice&&(matches.size!==media.length||files.some(f=>!/[.](srt|vtt|ass|ssa)$/i.test(f.name))))
      throw Error('请为每份素材选择带时间的英文字幕，或开启妙幕转写。');
    for(let i=0;i<media.length;i++){
    const match=matches.get(i);
    const subtitleId=match===undefined?undefined:await upload(files[match],'subtitle');
    const file=media[i],id=await upload(file,'media'),base=file.name.replace(/[.][^.]+$/,'');
    const mediaTitle=title.trim()?(media.length>1?`${title.trim()} ${i+1}`:title.trim()):base;
    setUploadProgress(`${file.name} · 正在检查音轨…`);
    const inspection=await api<AudioInspection>(`/api/uploads/${encodeURIComponent(id)}/inspect`,{method:'POST',body:JSON.stringify({})});
    const streams=inspection.audio_streams||[],english=streams.filter(s=>{const language=(s.language||'und').toLowerCase();return language!=='und'?/^(en|eng|english)$/.test(language):!/non[ -]?english|非英语|非英文/i.test(s.title||'')&&/\benglish\b|英语|英文/i.test(s.title||'');});
    const chosen=options.audio_stream_index??(streams.length===1?streams[0].index:english.length===1?english[0].index:undefined);
    if(chosen!==undefined&&!streams.some(s=>s.index===chosen))throw Error(`${file.name} 中没有音轨 ${chosen}，请检查音轨设置。`);
    if(streams.length>1&&chosen===undefined){const item:PendingUpload={upload_id:id,file_name:file.name,title:mediaTitle,subtitle_upload_id:subtitleId,options,inspection};setPendingUploads(old=>[...old.filter(p=>p.upload_id!==id),item]);waiting++;continue;}
    if(!streams.length)throw Error(`${file.name} 没有可用于英语学习的音轨。`);
    await api(`/api/uploads/${encodeURIComponent(id)}/complete`,{method:'POST',body:JSON.stringify({...options,title:mediaTitle,subtitle_upload_id:subtitleId,audio_stream_index:chosen})});submitted++;
  }setNote(`已提交 ${submitted} 份素材。${waiting?`另有 ${waiting} 份需要在下方选择音轨。`:'处理期间可以关闭此页面，下次打开查看进度。'}`);await refresh();}catch(e){setError(message(e));}finally{setBusy(false);setUploadProgress('');}}
  async function startPending(item:PendingUpload){if(item.selected===undefined)throw Error('请先选择要学习的音轨。');await api(`/api/uploads/${encodeURIComponent(item.upload_id)}/complete`,{method:'POST',body:JSON.stringify({...item.options,title:item.title,subtitle_upload_id:item.subtitle_upload_id,audio_stream_index:item.selected})});setPendingUploads(old=>old.filter(p=>p.upload_id!==item.upload_id));setNote(`${item.title} 已加入制作队列。`);await refresh();}
  async function saveSettings(test:boolean){setSettingsBusy(true);setSettingsMessage(test?'正在验证…':'正在保存…');try{const payload:Record<string,unknown>={base_url:settings.base_url,model:settings.model,test};if(settings.api_key.trim())payload.api_key=settings.api_key.trim();await api('/api/settings',{method:'POST',body:JSON.stringify(payload)});dirty.current=false;setSettings(old=>({...old,api_key:''}));setSettingsMessage(test?'验证成功，连接设置已保存。':'设置已保存。');await refresh();}catch(e){setSettingsMessage(message(e));}finally{setSettingsBusy(false);}}
  async function action(job:Job,verb:string,payload:object={}){await api(`/api/jobs/${encodeURIComponent(job.id)}/${verb}`,{method:'POST',body:JSON.stringify(payload)});await refresh();}
  if(opening)return <StudySession episode={opening} assetBase={`/files/${encodeURIComponent(opening.episode.id)}/`} onBack={()=>{setOpening(null);history.replaceState({},'','/');}}/>;
  const shownEpisodes=episodes.filter(item=>(item.title+' '+(item.title_zh||'')+' '+(item.source?.name||'')).toLowerCase().includes(filter.trim().toLowerCase()));
  const shownJobs=onlyActive?jobs.filter(j=>!['ready','complete','completed'].includes(j.status)):jobs;
  const modeFields=<ProductionOptions status={status?.smartsub} quick={quick} setQuick={setQuick} choice={choice} setChoice={setChoice} disabled={busy} local={tab==='local'} lite={lite}/>;
  const optionFields=<div className="input-options"><label>开始时间<input value={start} onChange={e=>setStart(e.target.value)} placeholder="0 或 01:20"/></label><label>结束时间<input value={end} onChange={e=>setEnd(e.target.value)} placeholder="留空到结尾"/></label><label>音轨索引<input inputMode="numeric" value={track} onChange={e=>setTrack(e.target.value)} placeholder="留空使用默认音轨"/></label>{!quick&&<label>生成内容<select value={renderMode} onChange={e=>setRenderMode(e.target.value)}><option value="auto">自动按时长选择</option><option value="page">先生成学习页</option><option value="video">学习页和视频</option></select></label>}<p>时间以原素材为准，可用秒数或 时:分:秒。{quick?'逐句精听仅生成离线学习页和字幕。':'长素材先生成学习页，之后可按片段导出。'}</p></div>;
  return <div className="studio-shell"><header className="studio-top"><a className="studio-logo" href="/"><span>▶</span><div><b>英语精听工作室</b><small>ENGLISH IN CONTEXT</small></div></a><span className="studio-local">本机工作室　/　v0.8.0</span>{lite?<span>本地精听</span>:<button onClick={()=>setSettingsOpen(v=>!v)} aria-expanded={settingsOpen}>连接设置</button>}</header><main className="studio-body">
    <section className="desk-banner">
      <div><small>LISTENING STUDIO　/　08</small><h1>把一段原声，听到懂。</h1>
        <p>{lite?'导入音视频和字幕，或让妙幕在本机转写。随时重听，练习听写，集中复习错句。':'用自己的视频或播客练听写、复习错词，也能制成讲义和逐词教学视频。'}</p>
        <a href="/demo/study.html?practice=1">▶　试听 18 秒原创示例</a></div>
      <div className="signal-art" aria-hidden="true">
        <div><b>01</b>　Listen carefully.</div>
        <svg viewBox="0 0 420 82">{Array.from({length:84},(_,i)=>{
          const h=3+Math.abs(Math.sin(i*1.77)*Math.cos(i*.092)*Math.sin(i*.21))*34;
          return <path key={i} d={'M'+(i*5+2)+' '+(41-h)+'v'+2*h} stroke={i<52?'#85e4bb':'#5c797a'} strokeLinecap="round" strokeWidth="2.7"/>;
        })}<path d="M260 1V81" stroke="#ffe4a0" strokeWidth="1.8"/></svg>
        <div>00:00 <span>00:11 / 00:18</span></div></div>
    </section>
    <ProgressDesk episodes={episodes}/>
    {settingsOpen&&<section className="studio-panel settings"><div className="panel-title"><h2>连接模型服务</h2><button onClick={()=>setSettingsOpen(false)}>收起</button></div><p>教学文本会发送至你配置的模型服务。媒体识别在本机执行。</p><form onSubmit={e=>{e.preventDefault();void saveSettings(false);}} onChangeCapture={()=>{dirty.current=true;}}><div className="settings-grid"><label>服务地址<input disabled={settingsBusy} spellCheck={false} value={settings.base_url} onChange={e=>setSettings({...settings,base_url:e.target.value})} placeholder="OpenAI 兼容接口地址"/></label><label>模型名称<input disabled={settingsBusy} spellCheck={false} value={settings.model} onChange={e=>setSettings({...settings,model:e.target.value})} placeholder="由你的服务提供"/></label><label>API 密钥<input disabled={settingsBusy} type="password" autoComplete="new-password" value={settings.api_key} onChange={e=>setSettings({...settings,api_key:e.target.value})} placeholder={status?.api_key_configured?'已保存；留空保持现有密钥':'输入密钥，仅保存在本机'}/></label></div><div className="settings-buttons"><span role="status">{settingsMessage||(status?.api_key_configured?'模型接口已配置':'首次使用请先配置连接')}</span><button disabled={settingsBusy} type="button" onClick={()=>void saveSettings(true)}>验证并保存</button><button disabled={settingsBusy} className="primary">保存</button></div></form></section>}
    {error&&<div className="notice error" role="alert">{error}<button onClick={()=>setError('')} aria-label="关闭错误">×</button></div>}{note&&<div className="notice" role="status">{note}</div>}
    {!lite&&<details id="creator-workspace" className="creator-disclosure" open={creatorOpen} onToggle={e=>setCreatorOpen(e.currentTarget.open)}><summary>资源订阅与 B站投稿 <span>自动获取 · 精听制作 · 投稿队列</span></summary>{creatorOpen&&<CreatorStudio episodes={episodes.filter(e=>e.mode!=='listening')}/>}</details>}<div className="studio-workspace"><div><section className="studio-panel create"><div className="panel-title"><div><small>01 · ADD YOUR MATERIAL</small><h2>添加学习素材</h2></div><span className={`connection-dot ${status?.api_key_configured?'configured':''}`}>{quick?'本地精听':status?.api_key_configured?'模型已配置':'请配置教学模型'}</span></div>{!lite&&<div className="input-tabs"><button disabled={busy} aria-pressed={tab==='local'} onClick={()=>setTab('local')}>本地视频 / 音频</button><button disabled={busy} aria-pressed={tab==='links'} onClick={()=>setTab('links')}>粘贴链接</button></div>}{modeFields}
      {!lite&&tab==='links'?<form onSubmit={createLinks}><label>素材链接<textarea value={urls} onChange={e=>{setUrls(e.target.value);setInspections([]);}} rows={4} placeholder="粘贴视频、播客或节目页面链接，每行一个。"/></label><div className="form-hint">支持来源由本机下载器决定。可先预检链接、时长和合集，再选择处理内容。</div><button type="button" disabled={busy} onClick={()=>void inspect()}>预检链接与合集</button>{inspections.map((r,i)=><div className="inspection" key={i}>{r.error?<p className="job-error">{r.input}<br/>{r.error}</p>:<><strong>{r.info?.title||r.input}</strong><small>{r.info?.source_kind||'链接素材'}{r.info?.duration_s?` · ${formatClock(r.info.duration_s)}`:''}</small>{r.info?.entries?.length?<div className="playlist-entries">{r.info.entries.map((entry,n)=>{const url=entry.source_url||entry.url||entry.webpage_url||'';return <label key={entry.id||n}><input type="checkbox" checked={selectedUrls.includes(url)} onChange={e=>setSelectedUrls(old=>e.target.checked?[...old,url]:old.filter(x=>x!==url))}/>{entry.title||url}</label>;})}</div>:<label><input type="checkbox" checked={selectedUrls.includes(r.input)} onChange={e=>setSelectedUrls(old=>e.target.checked?[...old,r.input]:old.filter(x=>x!==r.input))}/>处理此素材</label>}</>}</div>)}<details className="advanced"><summary>裁剪、音轨和输出选项</summary>{optionFields}</details><button className="primary submit" disabled={busy}>{busy?'正在处理请求…':'添加到制作队列 →'}</button></form>:<form onSubmit={importLocal}><label className="upload-zone"><input type="file" multiple accept="video/*,audio/*,.mkv,.mov,.mp4,.webm,.mp3,.m4a,.wav,.flac,.ogg" disabled={busy} onChange={e=>setMedia(Array.from(e.target.files||[]))}/><span>＋</span><b>选择一个或多个视频 / 音频</b><small>每次仅传输 8 MiB，网络中断后重新选择同一文件可续传。</small></label>{media.length>0&&<ul className="file-list">{media.map((f,i)=><li key={i}><b>{f.name}</b><span>{(f.size/1048576).toFixed(1)} MiB</span></li>)}</ul>}<div className="local-fields"><label>标题（选填）<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="默认使用素材文件名"/></label>{!choice&&<label>{quick?"时间字幕（必选）":"参考字幕 / 文稿（选填）"}<input type="file" multiple accept={quick?".srt,.vtt,.ass,.ssa":".srt,.vtt,.ass,.ssa,.txt,.pdf"} disabled={busy} onChange={e=>setSubtitles(Array.from(e.target.files||[]))}/><small>支持英中双语。批量按同名或 .en 后缀匹配，避免不同素材套用同一份字幕。</small></label>}</div><details className="advanced"><summary>裁剪、音轨和输出选项</summary>{optionFields}</details>{uploadProgress&&<p className="upload-progress" role="status">{uploadProgress}</p>}<button className="primary submit" disabled={busy}>{busy?'正在上传并提交…':quick?'生成逐句精听页 →':`生成学习包${media.length>1?`（${media.length} 份）`:''} →`}</button></form>}
    {pendingUploads.map(item=><AudioTrackPicker key={item.upload_id} item={item} onSelect={selected=>setPendingUploads(old=>old.map(p=>p.upload_id===item.upload_id?{...p,selected}:p))} onStart={()=>startPending(item)} onDismiss={()=>setPendingUploads(old=>old.filter(p=>p.upload_id!==item.upload_id))}/>)}
    </section><section className="studio-panel job-panel"><div className="panel-title"><div><small>02 · PRODUCTION QUEUE</small><h2>制作与待检查</h2></div><button className="queue-filter" aria-pressed={onlyActive} onClick={()=>setOnlyActive(!onlyActive)}>{onlyActive?'显示全部':'仅看未完成'} · {shownJobs.length}</button></div>{shownJobs.length?shownJobs.map(job=><JobRow job={job} key={job.id} action={action} lite={lite}/>):<div className="empty"><b>{onlyActive?'当前没有未完成的任务':'队列现在是空的'}</b><p>添加素材后，可在这里暂停、继续、检查异常或导出视频。</p></div>}</section></div>
    <aside className="studio-sidebar"><section className="studio-panel library"><div className="panel-title"><div><small>YOUR LIBRARY</small><h2>我的学习集</h2></div><span>{episodes.length}</span></div>{episodes.length>0&&<input type="search" placeholder="搜索标题或来源" aria-label="搜索学习集" value={filter} onChange={e=>setFilter(e.target.value)}/>}{shownEpisodes.length?shownEpisodes.map(item=><a className="library-item" href={`/?episode=${encodeURIComponent(item.id)}`} key={item.id}><div><b>{item.title_zh||item.title}</b><small>{item.source?.name||'学习素材'} · {formatClock(item.duration_s)}</small></div><span>↗</span></a>):<div className="empty"><p>{filter?'未找到匹配课程。':'制作完成的课程会出现在这里。也可以先打开上方示例，试试逐句听写。'}</p></div>}</section>{!lite&&<VideoDesk courses={episodes.filter(e=>e.mode!=='listening')} refresh={refresh}/>}<section className="studio-panel workflow"><small>LISTEN &amp; REPEAT</small><h2>练习一小段</h2><ol><li><b>先不看字幕</b><p>播放一句，写下听见的词。用 Ctrl + Enter 重听。</p></li><li><b>核对漏听的词</b><p>按 Enter 核对，再用 0.75 倍速循环。字幕也可能有误，请以原声为准。</p></li><li><b>回到错句</b><p>切换到错句复习，完全写对的句子会自动移出。</p></li></ol></section></aside></div>
    <footer className="studio-footer"><span>英语精听工作室 · 本地个人学习</span><span>{lite?'轻量版 · 仅处理本地素材':'投稿默认关闭 · 可按来源开启自动制作与发布'}</span></footer></main></div>;
}
createRoot(document.getElementById('root')!).render(<Studio/>);
