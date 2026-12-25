"""Replay public ASR fixtures, or compare two English SRT files locally."""
from __future__ import annotations

import argparse
from difflib import SequenceMatcher
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.listening import aligned_groups, listening_groups
from app.subtitle_input import parse_subtitles


def tokens(lines):
    text, cuts = [], set()
    for item in lines:
        line = item['text'] if isinstance(item, dict) else item
        text.extend(re.findall(r"[a-z0-9]+(?:'[a-z0-9]+)*", line.lower().replace('’', "'")))
        cuts.add(len(text))
    return text, cuts - {0, len(text)}


def score(reference, candidate):
    a, expected = tokens(reference)
    b, observed = tokens(candidate)
    if not a or len(a)*len(b)>25_000_000:
        raise ValueError('Use a nonempty English reference and short clips (up to 25M word pairs).')
    row = list(range(len(b)+1))
    for i, x in enumerate(a):
        current = [i+1]
        for j, y in enumerate(b):
            current.append(min(current[-1]+1, row[j+1]+1, row[j]+int(x!=y)))
        row = current
    mapping = {}
    for block in SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for n in range(block.size):
            mapping[block.b+n] = block.a+n
    hits = sum(mapping.get(j) in expected and mapping.get(j-1)==mapping[j]-1 for j in observed)
    return dict(words=len(a), edits=row[-1], matched=hits, reference_cuts=len(expected),
                predicted_cuts=len(observed), clips=1)


def metrics(results):
    values = {key:sum(result[key] for result in results) for key in results[0]}
    hits, actual, predicted = (values[k] for k in ('matched','reference_cuts','predicted_cuts'))
    def divide(a,b):
        return round(a/b,4) if b else None
    return dict(**values, word_error_rate=divide(values['edits'],values['words']),
                boundary_precision=divide(hits,predicted), boundary_recall=divide(hits,actual),
                boundary_f1=divide(2*hits,actual+predicted))


def run(records):
    buckets = {'raw':[], 'grouped_v07':[], 'studio_v08':[]}
    changes = 0
    for case in records:
        raw = case['cues']
        aligned = aligned_groups(raw,case['words'],case['duration_ms'])
        changes += bool(aligned)
        grouped = listening_groups(raw)
        for key,data in zip(buckets,(raw,grouped,aligned or grouped)):
            buckets[key].append(score(case['reference'],data))
    return {**{k:metrics(v) for k,v in buckets.items()}, 'aligned_clips':changes}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--reference',type=Path)
    p.add_argument('--candidate',type=Path)
    p.add_argument('--recordings',type=Path)
    opt = p.parse_args()
    if opt.reference or opt.candidate:
        if not (opt.reference and opt.candidate):
            p.error('Provide --reference and --candidate together.')
        result = metrics([score(parse_subtitles(opt.reference)['cues'], parse_subtitles(opt.candidate)['cues'])])
    else:
        bench=ROOT/'docs/bench'
        demo = {'cues':parse_subtitles(bench/'smartsub.srt')['cues'],
                'reference':parse_subtitles(ROOT/'demo/lesson/subtitles.en.srt')['cues'],
                'words':json.loads((bench/'tiny.json').read_text('utf8')), 'duration_ms':18133}
        cases = json.loads((opt.recordings or bench/'recordings.json').read_text('utf8'))
        result = {'demo':run([demo]),'synthetic':run(cases)}
    print(json.dumps(result, indent=2))


if __name__=='__main__':
    main()
