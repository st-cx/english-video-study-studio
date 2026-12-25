import {useState} from 'react';
import type {EpisodePackage,Sentence} from './shared';
import {clean} from './learning';
import {download} from './Progress';

const tracks = {
  general:['通用精听','先写主旨，再补出空格中的原词。','给出一个可以迁移到自己生活中的例句。'],
  cet:['四六级 · 信息定位','圈出转折、时间、数量和观点变化，写出支持主旨的关键词。','听出说话人的态度，指出哪几个词支撑你的判断。'],
  ielts:['雅思 · 细节听辨','先预测空格词性，注意数字、专名和拼写。','找出一个原声表达，用自己的话改写，再核对信息是否等价。'],
  graduate:['考研 · 长句拆解','先听出主语和谓语，再标出让步、条件与因果关系。','提炼主干并口头翻译，说明修饰语会怎样影响句意。'],
};
type Track=keyof typeof tracks;
function escape(s:string){return String(s||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')}
export function handout(episode:EpisodePackage,lines:Sentence[],track:Track,teacher:boolean){
  const [name,goal,task]=tracks[track];
  const title=episode.episode.title_zh||episode.episode.title;
  const index=new Map(episode.words.map(w=>[w.id,w]));
  const sections=lines.map((s,i)=>{
    const words=s.word_ids.map(id=>index.get(id)).filter(w=>!!w);
    const tokens=clean(s.text);
    const primary=(w:string)=>track==='cet'?/^(but|however|although|therefore|because|instead|yet|unless)$/.test(w):
      track==='ielts'?/\d|^(hundred|million|monday|street|road|north|south|west|east)$/.test(w):
      track==='graduate'?/^(that|which|whose|although|since|whereas|whether|while|despite)$/.test(w):false;
    const target=tokens.find(primary)||clean(words.find(w=>w.focus)?.text||'')[0]||[...tokens].sort((a,b)=>b.length-a.length)[0];
    let hidden=false;
    const masked=s.text.replace(/[a-z0-9]+(?:['’\-][a-z0-9]+)*/gi,w=>{
      if(!hidden&&clean(w)[0]===target){hidden=true;return '____________'}
      return w;
    });
    const notes=words.filter(w=>w.focus&&w.gloss_zh).slice(0,5).map(w=>w.text+' · '+w.gloss_zh).join('　');
    const card=episode.cards.find(c=>c.sentence_ids?.includes(s.id));
    const sec=Math.floor(s.start_ms/1000);
    return '<article><small>'+String(i+1).padStart(2,'0')+'　/　'+Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')+'</small><p lang="en">'+escape(teacher?s.text:masked)+'</p>'+
      (teacher?'<b>核对词　'+escape(target)+'</b><p>'+escape(s.translation)+'</p>'+escape(notes)+(card?'<aside>'+escape([card.title,card.meaning,card.structure].filter(Boolean).join(' · '))+'</aside>':''):'<div></div>')+'</article>';
  }).join('');
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escape(title)+'</title><style>body{margin:35px auto;max-width:800px;padding:0 22px;font:16px/1.7 system-ui;color:#123d38;overflow-wrap:anywhere}h1{font-size:26px}small,b{color:#116151}article{padding:15px 0;border-top:1px solid #bbcec8;break-inside:avoid}p{margin:4px 0}p[lang]{font:20px/1.55 Georgia,serif;color:#173332}div{height:36px;border-bottom:1px dotted #809e9a}aside{background:#edf6f2;padding:10px;margin-top:8px}@page{size:A4;margin:16mm}</style><small>英语精听工作室　/　'+name+'　/　'+(teacher?'教师参考':'学生练习')+'</small><h1>'+escape(title)+'</h1><p>'+goal+'</p><p>'+task+'</p><p>自编练习 · 请结合原声检查'+(teacher?'参考答案':'')+'</p>'+sections+'</html>';
}
export function Handouts({episode,lines}:{episode:EpisodePackage;lines:Sentence[]}){
  const [track,set]=useState<Track>('general');
  const make=(teacher:boolean)=>download(handout(episode,lines,track,teacher),track+(teacher?'-teacher':'-student')+'.html','text/html');
  return <details className="cue-edit"><summary>制作课堂讲义</summary>
    <p>按当前分句生成可打印的 A4 页面，打开后用 Ctrl + P 打印或另存 PDF。</p>
    <select aria-label="课堂练习方向" value={track} onChange={e=>set(e.target.value as Track)}>{Object.entries(tracks).map(([id,v])=><option key={id} value={id}>{v[0]}</option>)}</select>
    <p>{tracks[track][1]}</p>
    <div className="chips"><button onClick={()=>make(false)}>学生挖空练习</button><button onClick={()=>make(true)}>教师参考答案</button></div>
    <small>题型由本机按句中线索与重点词选取，不对照官方考试词表。精读课另含已有释义与讲解。</small>
  </details>
}
