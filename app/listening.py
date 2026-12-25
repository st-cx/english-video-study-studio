"""Build listening lessons from subtitle cues, optionally refined by local word timing."""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile

from .media import _publish
from .privacy import public_source_url
from .smartsub import StudioInputError
from .storage import save_episode
from .study_page import write_study_page
from .subtitles import write_srt


def prepare_cues(cues: list[dict], duration_ms: int, offset_ms: int) -> list[dict]:
    """Imported subtitles use the original clock. SmartSub receives the clip itself."""
    prepared = []
    for item in cues:
        start = max(0, item["start_ms"] - offset_ms)
        end = min(duration_ms, item["end_ms"] - offset_ms)
        if start >= end:
            continue
        text = item["text"].strip()
        if not re.search("[A-Za-z]", text):
            continue
        prepared.append({**item, "text": text, "start_ms": start, "end_ms": end})
    if not prepared:
        raise StudioInputError("所选范围没有带时间的英文对白。请检查字幕与裁剪区间，或改用妙幕转写。")
    return prepared


def listening_groups(cues: list[dict]) -> list[dict]:
    """Group adjacent ASR fragments only, never assign a word a synthetic boundary."""
    grouped = []
    for cue in cues:
        prev = grouped[-1] if grouped else None
        if (prev and not re.search(r"""[.!?]["')’”]*$""", prev["text"])
                and not (prev.get("translation") or cue.get("translation"))
                and prev.get("speaker") == cue.get("speaker")
                and 0 <= cue["start_ms"] - prev["end_ms"] <= 650
                and cue["end_ms"] - prev["start_ms"] <= 10000
                and len(prev["text"].split()) + len(cue["text"].split()) <= 28):
            prev["end_ms"] = cue["end_ms"]
            prev["text"] += " " + cue["text"]
        else:
            grouped.append(dict(cue))
    return grouped


def ambiguous(cues):
    return any(re.search(r'[.!?]\s+[A-Za-z]', c['text']) for c in cues) or any(
        len(c['text'].split()) <= 2 and not re.search(r'[.!?]$',c['text']) for c in cues)


def aligned_groups(cues, words, duration_ms):
    """Only move boundaries on one-to-one token agreement and measured word times."""
    if not words or any(c.get('translation') or c.get('speaker') for c in cues):
        return []
    tokens = ' '.join(c['text'] for c in cues).split()
    def normalized(token):
        return token.lower().replace('’',"'").strip('".?!,:;“”()')
    if (len(tokens)!=len(words) or any(not normalized(t) or normalized(t)!=normalized(w['text'])
                                         for t,w in zip(tokens,words)) or
            any(not 0 <= w['start_ms'] < w['end_ms'] <= duration_ms for w in words) or
            any(b['start_ms']<=a['start_ms'] for a,b in zip(words,words[1:]))):
        return []
    result=[]
    first=0
    for i,w in enumerate(words):
        nxt=words[i+1] if i+1<len(words) else None
        gap=nxt['start_ms']-w['end_ms'] if nxt else 0
        reason=(gap>=900 or (re.search(r'[.!?]["”)]*$',w['text']) and
                (gap>=200 or re.search(r'[.!?]["”)]*$',tokens[i]))) or
                (i-first>=16 and w['text'].endswith((',',':',';'))) or
                i-first>=27 or w['end_ms']-words[first]['start_ms']>=10000)
        if nxt and not reason:
            continue
        if gap<0:
            return []
        result.append({'start_ms':words[first]['start_ms'],'end_ms':w['end_ms'],
                       'text':' '.join(a['text'] for a in words[first:i+1])})
        first=i+1
    return result


def create_listening(spec: dict, media: dict, cues: list[dict], origin: str,
                     root: Path, progress, *, aligned=False) -> dict:
    """Keep quick lessons separate from reviewed, word-aligned, renderable episodes."""
    progress("study", 80, "正在整理逐句精听和听写练习")
    if origin == "smartsub" and not aligned:
        cues = listening_groups(cues)
    identity = json.dumps(["listening-v1", media["fingerprint"], origin, cues,
                           spec.get("smartsub")], sort_keys=True).encode()
    lesson_id = "listen-" + hashlib.sha256(identity).hexdigest()[:24]
    folder = root / lesson_id
    folder.mkdir(parents=True, exist_ok=True)
    files = {"audio.mp3": media["audio_path"]}
    if media.get("video_path"):
        files["source.mp4"] = media["video_path"]
    if media.get("cover_path"):
        files["cover.jpg"] = media["cover_path"]
    title = str(spec.get("title") or Path(spec["media_path"]).stem)[:200]
    url = public_source_url(spec.get("source_url") or spec.get("url") or "")
    duration = media["duration_s"]
    sentences = [
        {"id": f"s{i}", "text": cue["text"], "translation": cue.get("translation", ""),
         "start_ms": cue["start_ms"], "end_ms": cue["end_ms"],
         "speaker": cue.get("speaker", ""), "word_ids": [], "card_ids": []}
        for i, cue in enumerate(cues)
    ]
    package = {
        "version": 4, "mode": "listening",
        "episode": {"id": lesson_id, "title": title, "title_zh": "", "source_url": url,
                    "audio_url": "", "audio_file": "audio.mp3", "duration_s": duration,
                    "cover": "cover.jpg" if "cover.jpg" in files else "", "source_date": "",
                    "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds")},
        "source": {"kind": spec.get("source_kind", "local"), "url": url,
                   "name": "SmartSub · 逐句精听" if origin == "smartsub" else "字幕 · 逐句精听",
                   "transcript_kind": origin},
        "media": {"video_file": "source.mp4" if "source.mp4" in files else "",
                  "audio_file": "audio.mp3", "duration_s": duration,
                  "source_offset_ms": media.get("source_offset_ms", 0),
                  "audio_stream_index": media.get("audio_stream_index")},
        "sentences": sentences, "words": [], "cards": [], "chapters": [],
        "processing": {"timing": "aligned_cues" if aligned else "subtitle_cues", "smartsub": spec.get("smartsub")},
        "quality": {"needs_review": False, "flags": [], "source_similarity": None},
        "review": {"approved": False, "recognized_transcript": "", "official_transcript": ""},
        "artifacts": {"study": "ready", "video": "not_requested"}, "render": {},
    }
    with tempfile.TemporaryDirectory(dir=folder, prefix=".listening-") as temp:
        staged = Path(temp)
        for name, path in files.items():
            shutil.copy2(path, staged / name)
        write_srt(sentences, "en", staged / "subtitles.en.srt")
        names = [*files, "subtitles.en.srt"]
        if any(s["translation"] for s in sentences):
            write_srt(sentences, "zh", staged / "subtitles.zh.srt")
            names.append("subtitles.zh.srt")
        save_episode(package, staged)
        write_study_page(package, staged)
        _publish(staged, folder, [*names, "study.html", "episode.json"])
    progress("complete", 100, "逐句精听页已就绪")
    return package
