"""Local practice history, kept separate from publishable lesson data."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
import re
import sqlite3
import time

from .storage import data_root

CAUSES = ('', 'vocab', 'sound', 'link', 'weak', 'stop', 'spell', 'number', 'caption', 'other')
ID = re.compile(r'[a-zA-Z0-9_.:-]{1,140}')
WORD = re.compile(r"[a-z0-9]+(?:['-][a-z0-9]+)*")
FIELDS = {'id','lesson','line','rev','start','at','score','mode','miss','cause','target','diff'}
DAY = 86400000


def validate(event):
    def valid_id(v):
        return isinstance(v, str) and bool(ID.fullmatch(v))
    def word(v):
        return isinstance(v, str) and len(v) <= 64 and bool(WORD.fullmatch(v))
    if (not isinstance(event, dict) or set(event) != FIELDS
            or not all(valid_id(event[k]) for k in ('id','lesson','line','rev'))
            or any(type(event[k]) is not int for k in ('at','score','start'))
            or not 0 < event['at'] <= int(time.time()*1000) + DAY
            or not 0 <= event['score'] <= 100 or not 0 <= event['start'] <= 10**10
            or event['mode'] not in ('seen','blind','aided','transfer')
            or not isinstance(event['miss'], list) or len(event['miss']) > 12
            or not all(word(w) for w in event['miss'])
            or event['cause'] not in CAUSES
            or event['target'] != '' and not word(event['target'])
            or event['mode'] == 'transfer' and not event['target']
            or not isinstance(event['diff'],list) or len(event['diff']) != 3
            or any(type(n) is not int or not 0 <= n <= 400 for n in event['diff'])):
        raise ValueError('Invalid practice event')
    return event


def history(payload=None):
    if payload is not None and (not isinstance(payload,dict) or set(payload)-{'events','edit'}):
        raise ValueError('Invalid practice request')
    records = [] if payload is None else payload.get('events')
    if not isinstance(records, list) or len(records)>250:
        raise ValueError('Invalid practice batch')
    batch = [validate(v) for v in records]
    conn = sqlite3.connect(data_root()/'practice.sqlite3',timeout=10)
    try:
        with conn:
            conn.execute('CREATE TABLE IF NOT EXISTS answers(id TEXT PRIMARY KEY, at INTEGER, body TEXT)')
            for event in batch:
                old = conn.execute('SELECT body FROM answers WHERE id=?',(event['id'],)).fetchone()
                if old:
                    previous = json.loads(old[0])
                    if {**previous,'cause':event['cause']} != event:
                        raise ValueError('Event identity conflict')
                    if payload.get('edit') is not True:
                        continue
                conn.execute('INSERT OR REPLACE INTO answers VALUES(?,?,?)',
                             (event['id'],event['at'],json.dumps(event, separators=(',',':'))))
            if payload is not None:
                return {'saved':len(batch)}
            events=[json.loads(row[0]) for row in conn.execute('SELECT body FROM answers ORDER BY at,id')]
            conn.execute('CREATE TABLE IF NOT EXISTS practice_cues(lesson TEXT PRIMARY KEY, version TEXT, body TEXT)')
            active={lesson:{s['id'] for s in json.loads(body)}
                    for lesson,body in conn.execute('SELECT lesson,body FROM practice_cues')}
            return {'events':events, 'retired':[a['id'] for a in events if a['lesson'] in active
                                                and a['line'] not in active[a['lesson']]]}
    finally:
        conn.close()


def practice_copy(package, request=None):
    """Preserve the original course and use optimistic locking across study windows."""
    if package.get('mode')!='listening':
        raise ValueError('Only subtitle courses support practice copies')
    lesson=package['episode']['id']
    original=package['sentences']
    def version(data):
        return hashlib.sha256(json.dumps(data,sort_keys=True).encode()).hexdigest()
    base=version(original)
    db=sqlite3.connect(data_root()/'practice.sqlite3',timeout=10)
    try:
        with db:
            db.execute('CREATE TABLE IF NOT EXISTS practice_cues(lesson TEXT PRIMARY KEY, version TEXT, body TEXT)')
            if request is not None:
                db.execute('BEGIN IMMEDIATE')
            row=db.execute('SELECT version,body FROM practice_cues WHERE lesson=?',(lesson,)).fetchone()
            lines=json.loads(row[1]) if row and row[0]==base else original
            if request is None:
                return {'version':version(lines),'lines':lines if lines!=original else None}
            if request.get('version')!=version(lines):
                raise ValueError('Conflicting revision')
            items=request.get('lines')
            if not isinstance(items,list) or not 0<len(items)<=max(20000,len(original)*3):
                raise ValueError('Invalid practice lines')
            by_id={s['id']:s for s in original}
            duration=round(package['episode']['duration_s']*1000)
            clean=[]
            used=set()
            for item in items:
                if isinstance(item,str) and item in by_id:
                    s=by_id[item]
                elif (isinstance(item,dict) and isinstance(item.get('id'),str)
                        and re.fullmatch(r'edit-[a-zA-Z0-9-]{1,100}',item['id'])
                        and all(type(item.get(k)) is int for k in ('start_ms','end_ms'))
                        and 0<=item['start_ms']<item['end_ms']<=duration
                        and all(isinstance(item.get(k),str) and len(item[k])<=6000 for k in ('text','translation'))
                        and re.search('[A-Za-z]',item['text'])):
                    s={k:item[k] for k in ('id','start_ms','end_ms','text','translation')}
                    s.update(word_ids=[],card_ids=[],speaker='')
                else:
                    raise ValueError('Invalid segment')
                if s['id'] in used or clean and clean[-1]['start_ms']>s['start_ms']:
                    raise ValueError('Duplicate or unordered segment')
                used.add(s['id'])
                clean.append(s)
            db.execute('INSERT OR REPLACE INTO practice_cues VALUES(?,?,?)',(lesson,base,json.dumps(clean)))
            return {'version':version(clean)}
    finally:
        db.close()


def examples(root: Path, word: str, exclude: str, skip: int = -1):
    """Find other uses without exposing the answer text to the client."""
    if not isinstance(word,str) or len(word)>64 or not WORD.fullmatch(word):
        raise ValueError('Invalid search term')
    found=[]
    current=[]
    known=set()
    def normalized(text):
        return tuple(WORD.findall(text.lower().replace('’',"'")))
    for path in sorted(root.glob('*/episode.json'), key=lambda p:(p.parent.name!=exclude,p.parent.name)):
        if path.is_symlink() or path.parent.is_symlink() or not path.resolve().is_relative_to(root.resolve()):
            continue
        try:
            p=json.loads(path.read_text(encoding='utf-8'))
            lesson=p['episode']
            if not (path.parent/'study.html').is_file() or lesson['id']!=path.parent.name:
                continue
            if p.get('mode')=='listening':
                p['sentences']=practice_copy(p)['lines'] or p['sentences']
            if lesson['id']==exclude:
                known.update(normalized(s['text']) for s in p['sentences'] if s['start_ms']==skip)
            for s in p['sentences']:
                if lesson['id']==exclude and s['start_ms']==skip:
                    continue
                key=normalized(s['text'])
                if key not in known and word in key:
                    known.add(key)
                    matches = current if lesson['id']==exclude else found
                    matches.append({'lesson':lesson['id'],'start':s['start_ms'],
                                    'title':lesson.get('title_zh') or lesson['title']})
                    if matches is found and len(found)>=8:
                        return found
                    break
        except (OSError,KeyError,TypeError,ValueError,AttributeError):
            continue
    return (found+current)[:8]
