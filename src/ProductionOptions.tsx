import {useState} from 'react';

export type SmartSubStatus = {available:boolean;engines:Record<string,string>;default_model:string};
export type Transcription = {engine:string;model:string};
type Props = {
  status?:SmartSubStatus; quick:boolean; setQuick:(value:boolean)=>void;
  choice:Transcription|null; setChoice:(value:Transcription|null)=>void;
  disabled:boolean; local:boolean; lite?:boolean;
};

export function ProductionOptions({status,quick,setQuick,choice,setChoice,disabled,local,lite}:Props){
  const [checking,setChecking]=useState(false), [message,setMessage]=useState('');
  const [models,setModels]=useState<Record<string,string[]>>({});
  const available=choice?models[choice.engine]:undefined;
  async function check(){
    setChecking(true);
    setMessage('正在启动妙幕后台…');
    try{
      const response=await fetch('/api/smartsub/check',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      const result=await response.json();
      if(!response.ok) throw Error(result.error||'妙幕未响应');
      setModels(result.models);
      setMessage('妙幕已连接。');
    }catch(e){setMessage(e instanceof Error?e.message:'连接失败，请检查本机妙幕。');}
    finally{setChecking(false);}
  }
  return <fieldset className="production" disabled={disabled}>
    <legend>{lite?'轻量版 · 本地逐句精听':'学习方式'}</legend>
    {!lite&&<div className="production-modes">
      <button type="button" aria-pressed={!quick} onClick={()=>setQuick(false)}>
        <b>精读制课</b><span>逐词对齐、中文释义、讲解与导出</span>
      </button>
      <button type="button" aria-pressed={quick} onClick={()=>setQuick(true)}>
        <b>逐句精听</b><span>盲听、听写、错句复习，无需教学 API</span>
      </button>
    </div>}
    <label className="production-toggle"><input type="checkbox" checked={!!choice}
      onChange={e=>setChoice(e.target.checked?{engine:'builtin',model:status?.default_model||'tiny-q5_1'}:null)}/>
      使用妙幕 SmartSub 本地转写
      <small data-ready={!!status?.available}>{status?.available?'已找到 CLI':'可选组件'}</small></label>
    {choice?<div className="smartsub-details">
      <div className="smartsub-controls">
        <label>本地引擎<select value={choice.engine} onChange={e=>setChoice({engine:e.target.value,model:models[e.target.value]?.[0]??(e.target.value==='builtin'?'tiny-q5_1':'')})}>
          {Object.entries(status?.engines||{builtin:'Whisper.cpp'}).map(([id,name])=>
            <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>已安装的模型 ID<input list="local-models" value={choice.model} spellCheck={false} autoComplete="off"
          placeholder="与妙幕模型名称一致" onChange={e=>setChoice({...choice,model:e.target.value})}/>
          <datalist id="local-models">{available?.map(id=><option key={id} value={id}/>)}</datalist>
        </label>
        <button type="button" disabled={checking} onClick={()=>void check()}>{checking?'检测中…':'检测连接'}</button>
      </div>
      {message&&<p role="status">{message}</p>}
      {available&&<div className="installed-models">{available.length?'已安装模型':'该引擎尚未安装模型，请先在妙幕中下载。'}
        {available.map(model=><button type="button" key={model} aria-pressed={choice.model===model} onClick={()=>setChoice({...choice,model})}>{model}</button>)}
      </div>}
      {!status?.available&&<p>请先<a href="https://github.com/buxuku/SmartSub/releases" target="_blank" rel="noreferrer">安装妙幕</a>并启用命令行，或关闭该选项后导入字幕。</p>}
      <p>{quick?'只在本机识别所选原声，按字幕时间生成练习。':'妙幕生成英文参考稿，再由工作室独立逐词对齐。教学文本会发送到已配置的模型服务。'}</p>
    </div>:<p>{quick?(local?'请在下方同时选择带时间的英文或英中双语字幕。':'链接需要自带可读取的英文时间字幕。没有字幕时，请开启妙幕转写。'):'工作室按原声识别并核对参考稿。教学文本会发送到已配置的模型服务。'}</p>}
  </fieldset>;
}
