"""Record the supplied Windows synthetic prompts locally. Use only test inputs."""
from pathlib import Path
import hashlib
import json
import sys
import time
import wave

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from app.general import _transcribe_chunks
from app.listening import ambiguous,prepare_cues
from app.smartsub import transcribe
from app.subtitle_input import parse_subtitles

base=root/'work/benchmark-voices'
collection=[]
for i,line in enumerate((root/'docs/bench/prompts.txt').read_text(encoding='utf8').splitlines()):
    folder=base/str(i)
    folder.mkdir(exist_ok=True)
    wav=base/f'{i}.wav'
    with wave.open(str(wav)) as f:
        seconds=f.getnframes()/f.getframerate()
    digest=hashlib.sha256(wav.read_bytes()).hexdigest()
    started=time.perf_counter()
    srt=transcribe(wav,digest,{},folder,lambda *args:None)
    cues=prepare_cues(parse_subtitles(Path(srt))['cues'],round(seconds*1000),0)
    words=[]
    if ambiguous(cues):
        words,_=_transcribe_chunks(wav,seconds,folder,digest,lambda *args:None)
    result={'reference':line.split('|'),'duration_ms':round(seconds*1000),
            'cues':[{k:c[k] for k in ('text','start_ms','end_ms')} for c in cues],
            'words':[{k:w[k] for k in ('text','start_ms','end_ms')} for w in words]}
    collection.append(result)
    print(i,len(cues),len(words),round(time.perf_counter()-started,2),flush=True)
    (base/'recordings.json').write_text(json.dumps(collection,ensure_ascii=False,indent=2),encoding='utf8')
