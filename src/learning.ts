import type {Difference} from './practice';
import type {Sentence} from './shared';

export const causes = {
  vocab:'不认识这个词', sound:'认识但没听清', link:'连读', weak:'弱读', stop:'失去爆破',
  spell:'拼写问题', number:'数字或专名', caption:'参考字幕疑误', other:'其他',
} as const;
export type Cause=keyof typeof causes|'';
export const day=86400000;
export type Answer={
  id:string; lesson:string; line:string; rev:string; start:number; at:number; score:number;
  mode:'seen'|'blind'|'aided'|'transfer'; miss:string[]; cause:Cause; target:string; diff:number[];
};
export const clean=(s:string):string[]=>s.toLowerCase().replace(/’/g,"'").match(/[a-z0-9]+(?:['-][a-z0-9]+)*/g)??[];
export const keyOf=(a:Answer)=>[a.lesson,a.line,a.rev].join('/');
export const uid=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
export function revision(s:Sentence) {
  let hash=2166136261;
  for(const c of [s.start_ms,s.end_ms,s.text].join('|'))hash=Math.imul(hash^c.charCodeAt(0),16777619);
  return (hash>>>0).toString(36);
}
export function differences(diff:Difference[]){
  const wrong=diff.filter(d=>d.kind!=='correct');
  const miss=[...new Set(wrong.flatMap(d=>clean(d.expected||'')).filter(w=>w.length<=64))].slice(0,12);
  return {miss,diff:['missing','extra','replace'].map(k=>diff.filter(d=>d.kind===k).length)};
}

export function suggest(diff:Difference[]):{cause:Cause;why:string;tip:string}{
  const d=diff.find(d=>d.kind!=='correct'&&d.expected)??diff.find(d=>d.kind!=='correct');
  const s=(d?.expected??'').toLowerCase(),t=(d?.typed??'').toLowerCase();
  if (/\d/.test(s)||/^[A-Z].*[A-Z]/.test(d?.expected||''))
    return {cause:'number',why:'这处包含数字或大写缩写',tip:'先写下重读音节和单位，再核对数字、缩写与拼写。'};
  if (s&&t&&s.length>=3&&(s.startsWith(t.slice(0,Math.max(2,t.length-1)))||s.replace(/[aeiou]/g,'')===t.replace(/[aeiou]/g,'')))
    return {cause:'spell',why:'输入和参考词拼写接近',tip:'先不看文本复述一次。如果能说出，再单独核对拼写。'};
  if (/^(a|an|of|for|to|can|the|at|and|or|has|have|is|are|was|were|you|your|his|her|them|do|that)$/.test(s))
    return {cause:'weak',why:'这里是常会弱读的功能词',tip:'以 0.75 倍速听两个重读词之间的轻音，再回到原速。'};
  const i=diff.indexOf(d!);
  const next=diff[i+1]?.expected||'';
  if(/[bcdfghjklmnpqrstvwxyz]$/.test(s)&&/^[aeiou]/i.test(next))
    return {cause:'link',why:'词尾辅音后面紧接元音字母',tip:'把前词尾音和下一词开头连起来听，再试着拆出词界。'};
  if(/[ptkbdg]$/.test(s)&&/^[ptkbdg]/i.test(next))
    return {cause:'stop',why:'相邻词可能出现连续塞音',tip:'留意前词末尾的短暂停顿，回听确认是否没有明显爆破声。'};
  return {cause:'sound',why:'当前只能确定听写与字幕不一致',tip:'先回听，再区分生词、听辨、拼写或参考稿问题。'};
}
export type Item={last:Answer;level:number;first:number;due:number;retained:boolean;independent:boolean;transfer:boolean;seen:boolean;tries:number};
export function summarize(log:Answer[]){
  const items=new Map<string,Item>();
  for(const a of [...log].sort((a,b)=>a.at-b.at)){
    const k=keyOf(a), prev=items.get(k);
    const item:Item=prev??{last:a,level:0,first:0,due:0,retained:false,independent:false,transfer:false,seen:true,tries:0};
    items.set(k,item);
    if(a.mode==='seen')continue;
    item.last=a;item.tries++;
    if(a.cause==='caption'){item.due=0;item.independent=false;item.retained=false;item.transfer=false;item.first=0;item.level=0;continue;}
    if(a.score<100||a.diff.some(Boolean)){
      item.due=a.at+10*60000;item.level=0;item.first=0;item.independent=false;item.retained=false;item.transfer=false;
    }else if(a.mode==='aided'){
      if(!item.due)item.due=a.at+10*60000;
    }else{
      if(!item.first)item.first=a.at;
      item.independent=true;
      item.transfer ||= a.mode==='transfer';
      if(a.at>=item.first+7*day)item.retained=true;
      // Early retries never advance the schedule.
      if(!item.level||a.at>=item.due){
        item.due=a.at+[1,3,7,14,30][Math.min(item.level,4)]*day;
        if(!item.retained)item.due=Math.min(item.due,item.first+7*day);
        item.level++;
      }
    }
  }
  return Array.from(items.values()).sort((a,b)=>(a.due||Infinity)-(b.due||Infinity));
}
// The first eligible retest stays in the denominator even after a later retry.
export function reviewEvidence(log:Answer[],now:number){
  const eligible=new Map<string,number>(),retests=new Map<string,boolean>(),transfers=new Map<string,boolean>();
  for(const a of [...log].sort((a,b)=>a.at-b.at)){
    if(a.at>now||a.mode==='seen'||a.mode==='aided'||a.cause==='caption')continue;
    const key=keyOf(a),pass=a.score===100&&!a.diff.some(Boolean);
    if(a.mode==='transfer'&&!transfers.has(key))transfers.set(key,pass);
    if(!eligible.has(key)&&pass)eligible.set(key,a.at+7*day);
    if(a.at>=(eligible.get(key)??Infinity)&&!retests.has(key))retests.set(key,pass);
  }
  return {eligible:[...eligible.values()].filter(n=>n<=now).length, tested:retests.size,
    passed:[...retests.values()].filter(Boolean).length, newContexts:transfers.size,
    transferred:[...transfers.values()].filter(Boolean).length};
}
export function isAnswer(x:unknown):x is Answer{
  if(!x||typeof x!=='object')return false;
  const a=x as Answer;
  return Object.keys(a).sort().join(',')==='at,cause,diff,id,lesson,line,miss,mode,rev,score,start,target'
    && [a.id,a.lesson,a.line,a.rev].every(v=>typeof v==='string'&&/^[\w.:-]{1,140}$/.test(v))
    && typeof a.cause==='string'&&(a.cause===''||Object.hasOwn(causes,a.cause))
    && ['seen','blind','aided','transfer'].includes(a.mode)&&Number.isSafeInteger(a.score)&&a.score>=0&&a.score<=100
    && Number.isSafeInteger(a.at)&&a.at>0&&a.at<=Date.now()+day&&Number.isSafeInteger(a.start)&&a.start>=0&&a.start<=1e10
    && Array.isArray(a.miss)&&a.miss.length<=12&&typeof a.target==='string'&&(a.mode!=='transfer'||!!a.target)
    && [...a.miss,...(a.target?[a.target]:[])].every(w=>typeof w==='string'&&w.length<=64&&/^[a-z0-9]+(?:['-][a-z0-9]+)*$/.test(w))
    && Array.isArray(a.diff)&&a.diff.length===3&&a.diff.every(n=>Number.isInteger(n)&&n>=0&&n<=400);
}
export function lessonUrl(lesson:string,start:number,target='',rev=''){
  const params=new URLSearchParams({practice:'1',at:String(start)});
  if(target)params.set('target',target);
  if(rev)params.set('rev',rev);
  if(lesson==='demo-small-steps')return '/demo/study.html?'+params;
  params.set('episode',lesson);
  return '/?'+params;
}
