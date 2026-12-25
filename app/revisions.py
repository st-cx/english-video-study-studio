"""Preview and publish a local translation correction without contacting a model."""
from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
import re
import tempfile

from .render_identity import content_fingerprint, verify_render


def revise(package: dict, folder: Path, request: dict, commit=False):
    """Caller holds the production lock for writes. Only edit the loaded revision."""
    import copy
    from .storage import save_episode
    from .study_page import write_study_page
    from .subtitles import make_captions
    from .media import _publish
    from .pipeline import make_notes

    if package.get('mode')=='listening' or package.get('artifacts',{}).get('study')!='ready':
        raise ValueError('请先完成精读课。')
    updated=copy.deepcopy(package)
    line=next((s for s in updated['sentences'] if s['id']==request.get('line')),None)
    if not line or line['text']!=request.get('text') or line['translation']!=request.get('before'):
        raise ValueError('原文或译文已更新，请刷新后重新检查。')
    pages=[p for p in updated.get('layout',{}).get('pages',[]) if p['sentence_id']==line['id']]
    pages.sort(key=lambda p:p['start_ms'])
    values=request.get('translations')
    if (not isinstance(values,list) or len(values)!=max(1,len(pages)) or
        any(not isinstance(v,str) or not 1<=len(v.strip())<=100 or re.search(r'[\x00-\x1f<>{}\\]',v)
            for v in values)):
        raise ValueError('请为每页填写 1 至 100 个字，避免换行、反斜杠和标记符号。')
    previous=[p.get('translation') or line['translation'] for p in pages] or [line['translation']]
    if previous!=request.get('old_pages'):
        raise ValueError('字幕页发生变化，请刷新后重试。')
    values=[v.strip() for v in values]
    if values==previous:
        raise ValueError('译文未改变。')
    line['translation']=''.join(values)
    for page,text in zip(pages,values):
        page['translation']=text
    revision=content_fingerprint(package)
    if commit and revision!=request.get('revision'):
        raise ValueError('课程已改变，请刷新后重新预览。')
    report={'revision':revision, 'pages':max(1,len(pages)),
            'words':len(line.get('word_ids',[])),
            'cards':[c['title'] for c in updated.get('cards',[]) if line['id'] in c.get('sentence_ids',[])],
            'rebuild':[], 'keep':[], 'unknown':[]}
    for video in [folder/'lesson.mp4',*sorted((folder/'exports').glob('*.mp4'))]:
        if not video.is_file() or video.is_symlink() or video.name.endswith('.rendering.mp4'):
            continue
        key=video.relative_to(folder).as_posix()
        try:
            verify_render(updated,folder,key)
        except ValueError:
            try:
                verify_render(package,folder,key)
            except ValueError:
                report['unknown'].append(key)
            else:
                report['rebuild'].append(key)
        else:
            report['keep'].append(key)
    if not commit:
        return report
    if 'lesson.mp4' in report['rebuild']+report['unknown']:
        updated.setdefault('artifacts',{})['video']='pending'
        updated.setdefault('render',{})['status']='prepared'
    updated.setdefault('processing',{}).setdefault('local_revisions',[]).append({
        'line':line['id'],'before':request['before'],'pages':previous,
        'after':line['translation'],'at':datetime.now(timezone.utc).isoformat(timespec='seconds')})
    # Only translated material changes. Word timings and card explanations remain independent.
    # Re-run visual layout checks on export, never grant a release approval here.
    updated['processing'].pop('layout_audit',None)
    with tempfile.TemporaryDirectory(prefix='.revision-',dir=folder) as tmp:
        staged=Path(tmp)
        _,zh,ass=make_captions(updated,staged)
        (staged/'study-notes.md').write_text(make_notes(updated),encoding='utf-8-sig')
        write_study_page(updated,staged)
        save_episode(updated,staged)
        _publish(staged,folder,[zh.name,ass.name,'study-notes.md','study.html','episode.json'])
    return report
