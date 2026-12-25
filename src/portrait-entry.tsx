import type {FC} from 'react';
import {AbsoluteFill,Audio,Composition,Img,OffthreadVideo,registerRoot,staticFile,useCurrentFrame,useVideoConfig} from 'remotion';
import type {EpisodePackage} from './shared';
import {deriveLessonState,formatClock,mediaFiles,sourceName,textWidthEm} from './shared';

type Props={episode:EpisodePackage;startMs?:number;endMs?:number};
const ink='#122f31', forest='#08594e', mint='#bff4d2';
const trim=(s:string,n:number)=>s.length>n?s.slice(0,n-1)+'…':s;
const Portrait:FC<Props>=({episode,startMs=0})=>{
  const frame=useCurrentFrame(),{fps}=useVideoConfig(),media=mediaFiles(episode);
  const from=Math.round(startMs/1000*fps),t=startMs+frame/fps*1000;
  const {captionPage,activeWord,sentence,glossUnit,card}=deriveLessonState(episode,t);
  const page=captionPage?.words||[],total=episode.episode.duration_s;
  const en=page.map(w=>w.text).join(' ')||episode.episode.title;
  const cn=captionPage?.translation||sentence?.translation||(!sentence?episode.episode.title_zh:'');
  const font=Math.min(76,Math.floor(2800/Math.max(1,textWidthEm(en))),Math.floor(855/Math.max(1,...page.map(w=>textWidthEm(w.text)))));
  const captionSize=Math.min(48,Math.floor(2550/Math.max(1,textWidthEm(cn))));
  if(page.length&&(font<29||captionSize<24))throw new Error('竖屏字幕过密，请缩短单页字幕。');
  const position=episode.sentences.findIndex(s=>s.id===sentence?.id);
  const label=glossUnit?.text||card?.title||'Listen again';
  const meaning=glossUnit?.gloss_zh||card?.meaning||'重听一次，留意每个词在句子里的读音。';
  return <AbsoluteFill style={{backgroundColor:'#f9f7ef',color:ink,fontFamily:'Arial, "Microsoft YaHei", sans-serif'}}>
    <div style={{backgroundColor:ink,color:'white',padding:'92px 70px 40px'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',fontSize:31,letterSpacing:2,color:mint}}>
        <b>LISTEN　/　英语精听</b><span>{formatClock(t/1000)}　/　{formatClock(total)}</span></div>
      <div style={{fontWeight:700,fontSize:42,marginTop:23,height:65,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{episode.episode.title}</div>
    </div>
    <div style={{width:1080,height:608,background:ink,display:'flex',justifyContent:'center',alignItems:'center'}}>
      {media.video?<OffthreadVideo muted startFrom={from} src={staticFile(media.video)} style={{width:'100%',height:'100%',objectFit:'contain'}}/>:episode.episode.cover?
        <Img style={{width:'100%',height:'100%',objectFit:'contain'}} src={staticFile(episode.episode.cover)}/>:
        <div style={{color:mint,fontSize:88,fontFamily:'Georgia',fontStyle:'italic',textAlign:'center',padding:64}}>Listen in context.</div>}
    </div>
    <div style={{height:12,background:'#d7dfd8'}}><div style={{height:'100%',width:100*t/total/1000+'%',backgroundColor:'#e78748'}}/></div>
    <div style={{padding:'58px 75px 30px 68px'}}>
      <div style={{fontSize:30,fontWeight:700,color:forest,letterSpacing:2,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>
        {position>=0?'句子 '+String(position+1).padStart(2,'0')+' / '+episode.sentences.length:'精听练习'}　 ·　 {sourceName(episode)}</div>
      <div style={{minHeight:243,paddingTop:36,fontSize:Math.max(29,font),fontWeight:700,lineHeight:1.32,overflowWrap:'anywhere'}}>
        {page.length?page.map((w,i)=><span key={w.id}>{i>0&&!/^[,.?!]/.test(w.text)?' ':''}<span style={{backgroundColor:w.id===activeWord?.id?mint:'transparent',borderRadius:12,color:w.id===activeWord?.id?forest:ink}}>{w.text}</span></span>):trim(en,76)}
      </div>
      <div style={{paddingTop:18,fontSize:Math.max(24,captionSize),lineHeight:1.48,color:'#496362',overflowWrap:'anywhere'}}>{cn}</div>
    </div>
    <div style={{position:'absolute',left:68,right:92,bottom:166,borderLeft:'9px solid #db8244',paddingLeft:34}}>
      <div style={{fontSize:29,letterSpacing:3,fontWeight:600,color:forest}}>{glossUnit?.phrase?'词组':'听辨提示'}　/　IN CONTEXT</div>
      <div style={{fontSize:Math.min(62,Math.floor(785/Math.max(1,textWidthEm(trim(label,40))))),fontWeight:700,margin:'10px 0'}}>{trim(label,40)}</div>
      <div style={{fontSize:Math.min(40,Math.floor(785/Math.max(1,textWidthEm(trim(meaning,31))))),color:'#42605c'}}>{trim(meaning,31)}</div>
    </div>
    <Audio src={staticFile(media.audio)} startFrom={from}/>
  </AbsoluteFill>;
};
const Root:FC=()=> <Composition id="Lesson" component={Portrait} width={1080} height={1920} fps={30} durationInFrames={300}
  defaultProps={{episode:{episode:{duration_s:10}} as EpisodePackage,startMs:0} as Props}
  calculateMetadata={({props})=>({durationInFrames:Math.max(1,Math.ceil(((props.endMs??props.episode.episode.duration_s*1000)-(props.startMs||0))*.03))})}/>;
registerRoot(Root);
