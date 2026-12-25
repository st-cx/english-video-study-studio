export type Difference = {kind: 'correct'|'missing'|'extra'|'replace'; expected?:string; typed?:string};

function tokens(line: string) {
  return line.normalize('NFKC').replace(/[’‘]/g,"'").match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) || [];
}

// A single omitted word should not turn the rest of the sentence into errors.
export function compareLine(reference: string, attempt: string) {
  const a = tokens(reference), b = tokens(attempt);
  if (!a.length || a.length > 400 || b.length > 400) return null;
  const d = Array.from({length:a.length + 1}, () => new Uint16Array(b.length + 1));
  for (let i=0; i<=a.length; i++) d[i][0] = i;
  for (let j=0; j<=b.length; j++) d[0][j] = j;
  for (let i=1; i<=a.length; i++) {
    for (let j=1; j<=b.length; j++) {
      const same = a[i-1].toLowerCase() === b[j-1].toLowerCase();
      d[i][j] = Math.min(d[i-1][j-1] + Number(!same), d[i-1][j]+1, d[i][j-1]+1);
    }
  }
  let i=a.length, j=b.length;
  const diff:Difference[] = [];
  while (i || j) {
    if (i && j && a[i-1].toLowerCase() === b[j-1].toLowerCase()) {
      diff.push({kind:'correct',expected:a[--i],typed:b[--j]});
    } else if (i && j && d[i][j] === d[i-1][j-1]+1) {
      diff.push({kind:'replace',expected:a[--i],typed:b[--j]});
    } else if (i && d[i][j] === d[i-1][j]+1) {
      diff.push({kind:'missing',expected:a[--i]});
    } else {
      diff.push({kind:'extra',typed:b[--j]});
    }
  }
  const edits = d[a.length][b.length];
  return {edits, diff:diff.reverse(), total:a.length, score:Math.max(0,Math.round(100*(1-edits/a.length)))};
}

export function matchSubtitles(media:string[], subtitles:string[]) {
  const stem = (name:string) => name.normalize('NFC').replace(/\.[^.]+$/,'').toLowerCase();
  const result = new Map<number,number>();
  if (!subtitles.length) return result;
  if (media.length === 1 && subtitles.length === 1) return result.set(0,0);
  const bases = media.map(stem);
  subtitles.forEach((subtitle, index) => {
    const key = stem(subtitle);
    const base = bases.includes(key) ? key : key.replace(/[. _-](?:en(?:-us|-gb)?|eng|english|bilingual|双语)$/i,'');
    const target = bases.indexOf(base);
    if (target < 0) throw Error('没有找到对应的音视频，请检查字幕文件名「'+subtitle+'」。');
    if (bases.lastIndexOf(base)!==target || result.has(target)) throw Error('同名素材或字幕不止一份，请分别导入「'+subtitle+'」。');
    result.set(target,index);
  });
  return result;
}
