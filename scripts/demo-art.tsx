import {AbsoluteFill,Composition,registerRoot,useCurrentFrame} from 'remotion';

// Original, silent motion study. The public demo uses the separate speech track.
const Art=()=>{
  const frame=useCurrentFrame(),t=frame/30;
  const x=130*t/18, y=38*Math.sin(t*.18);
  return <AbsoluteFill style={{background:'#e5ebe3'}}>
    <svg viewBox="0 0 1280 720" width="1280" height="720">
      <defs><linearGradient id="sky" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#c0e6e0"/><stop offset=".83" stopColor="#fff1cf"/></linearGradient>
        <pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="#174a48" opacity=".15"/></pattern>
      </defs>
      <rect width="1280" height="720" fill="url(#sky)"/>
      <circle cx={938+x*.3} cy={330-y} r="157" fill="#ff9b50"/>
      {[0,1,2].map(i=><path key={i} d="M-34 0 Q-16 -7 0 10 Q17 -9 34 0" transform={'translate('+(718+i*88+x*1.5)+' '+(115+(i%2)*47+Math.sin(t*1.4+i)*10)+') scale('+(0.7+i*.2)+' '+(.7+.45*Math.sin(t*3+i))+')'} fill="none" stroke="#18524c" strokeWidth="4.5" strokeLinecap="round"/>)}
      <path d={'M-200 600 Q20 344 330 491 T860 429 T1530 291 V750 H-200Z'} transform={'translate('+(-x*.3)+' 0)'} fill="#7ab8ae"/>
      <path d="M-200 540 Q140 386 480 555 Q780 723 1005 481 Q1210 316 1500 402 L1500 820 H-200Z" transform={'translate('+(-x*.58)+' 0)'} fill="#358378"/>
      <path d="M-200 590 Q127 410 430 568 T1050 612 T1530 550 L1540 780 H-200Z" transform={'translate('+(-x)+' 0)'} fill="#124b4d"/>
      <path d="M-100 570 Q220 470 468 610 T1160 627 T1500 581 L1500 800 H-100Z" fill="url(#dots)"/>
      <g fill="#f8ecd4">{[0,1,2,3,4,5].map(i=><g key={i}>
        <path d={'M'+(452+100*i)+' '+(681-58*i)+'h123v400h-123Z'} fill={i%2?'#f5e4bd':'#fff2cf'}/>
        <rect x={452+100*i} y={681-58*i} width="104" height="9" fill="#ffd189"/></g>)}</g>
      <g transform={'translate('+(505+100*Math.min(5,Math.floor(t/3))+100*(t<15?t%3/3:0))+' '+(650-58*Math.min(5,t/3)-Math.abs(Math.sin(Math.PI*t/3))*112)+')'}>
        <circle r="31" fill="#df5f31"/><circle r="8" cx="-9" cy="-13" fill="#ffad79"/></g>
      <text x="77" y="105" fontFamily="Arial" fontWeight="bold" fontSize="26" letterSpacing="7" fill="#215550">STUDIO　/　01</text>
      <g fill="#123f40" fontFamily="Georgia, serif" fontWeight="bold" fontSize="124"><text x="71" y="262">Small</text><text x="70" y="379" fontStyle="italic">steps.</text></g>
      <g transform="translate(83 624)" stroke="#ffdda4" strokeWidth="6" strokeLinecap="round">
        {Array.from({length:32},(_,i)=>{const a=4+Math.pow(Math.sin(t*4+i*.31),2)*(22+12*Math.cos(i*.47));return <path key={i} d={'M'+(i*9)+' '+(-a)+'v'+a*2}/>})}
      </g>
    </svg>
  </AbsoluteFill>;
};
const Root=()=> <Composition id="Demo" component={Art} width={1280} height={720} fps={30} durationInFrames={544}/>;
registerRoot(Root);
