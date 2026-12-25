"""Synthetic fixtures only. No model or personal learning database required."""
from __future__ import annotations
import copy
import json
from pathlib import Path
import shutil
import tempfile
import time
import unittest
from unittest.mock import patch

from app import practice_log as log
from app.listening import aligned_groups
from app.render_identity import create_manifest,manifest_path,verify_render
from app.revisions import revise

ROOT = Path(__file__).resolve().parents[1]


class Practice(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.folder=Path(self.tmp.name)
        db=patch.object(log,'data_root',return_value=self.folder)
        db.start()
        self.addCleanup(db.stop)
        self.answer=dict(id='a1',at=int(time.time()*1000),mode='blind',cause='',start=100,target='',
                         lesson='listen-test',line='s0',rev='v1',diff=[1,0,0],miss=['to'],score=83)
        self.package=dict(mode='listening',episode=dict(id='listen-test',duration_s=5),
                          sentences=[dict(id='s0',start_ms=0,end_ms=4000,text='Listen to this.')])

    def test_idempotent_merge_explicit_cause_edit_and_batch_rollback(self):
        a=self.answer
        log.history({'events':[a,a]})
        log.history({'events':[dict(a,cause='weak')]})
        self.assertEqual(log.history()['events'],[a])
        log.history({'events':[dict(a,cause='weak')],'edit':True})
        with self.assertRaises(ValueError):
            log.history({'events':[dict(a,id='b'),dict(a,score=0)],'edit':True})
        self.assertEqual(log.history()['events'],[dict(a,cause='weak')])

    def test_reject_extra_content_and_invalid_events(self):
        for change in [dict(recording='private'),dict(typed='private'),dict(diff=[True,0,0]),
                       dict(mode='transfer',target=''),dict(id='../path'),dict(cause='inferred'),
                       dict(miss=['a phrase']),dict(score=101),dict(at=0)]:
            with self.assertRaises(ValueError):
                log.validate({**self.answer,**change})

    def test_edit_retires_old_schedule_without_deleting_history(self):
        log.history({'events':[self.answer]})
        p=self.package
        token=log.practice_copy(p)['version']
        change=dict(version=token,lines=[dict(id='edit-new',start_ms=0,end_ms=2600,text='Listen!',translation='听')])
        result=log.practice_copy(p,change)
        self.assertEqual(log.history()['retired'],['a1'])
        self.assertEqual(log.practice_copy(p)['lines'][0]['text'],'Listen!')
        with self.assertRaises(ValueError):
            log.practice_copy(p,change)
        log.practice_copy(p,dict(version=result['version'],lines=['s0']))
        self.assertIsNone(log.practice_copy(p)['lines'])
        self.assertEqual(log.history()['retired'],[])
        self.assertEqual(log.history()['events'],[self.answer])

    def test_transfer_excludes_duplicate_sentences_and_hides_answer(self):
        for name,s in [('source','Come in now.'),('duplicate','Come in now!'),('new','When will you come?')]:
            d=self.folder/name
            d.mkdir()
            (d/'study.html').touch()
            (d/'episode.json').write_text(json.dumps(dict(episode=dict(id=name,title=name),
                                                     sentences=[dict(start_ms=0,text=s)])))
        self.assertEqual(log.examples(self.folder,'come','source',0),[dict(lesson='new',start=0,title='new')])

    def test_word_boundary_rescue_requires_exact_text_and_timing(self):
        from app.subtitle_input import parse_subtitles
        cues=parse_subtitles(ROOT/'docs/bench/smartsub.srt')['cues']
        words=json.loads((ROOT/'docs/bench/tiny.json').read_text())
        result=aligned_groups(cues,words,18133)
        self.assertEqual(len(result),4)
        self.assertEqual(result[3]['text'],'Small steps can make a real difference.')
        self.assertEqual(result[3]['start_ms'],words[-7]['start_ms'])
        for change in [dict(text='different'),dict(start_ms=-5),dict(end_ms=0)]:
            self.assertFalse(aligned_groups(cues,[dict(words[0],**change),*words[1:]],18133))
        self.assertFalse(aligned_groups([dict(cues[0],speaker='Someone'),*cues[1:]],words,18133))


class Revision(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder=Path(tmp.name)
        self.lesson=json.loads((ROOT/'demo/lesson/episode.json').read_text(encoding='utf8'))
        for name in ['audio.mp3','source.mp4','cover.jpg','study.html']:
            (self.folder/name).write_bytes(b'test')
        self.rel='exports/portrait-0-4000.mp4'
        (self.folder/'exports').mkdir()
        self.path=self.folder/self.rel
        self.path.write_bytes(b'portrait')
        self.meta=create_manifest(self.lesson,self.folder,self.path,self.rel,0,4000,profile='portrait')
        self.write()
        self.assertEqual(self.meta['width'],1080)

    def write(self):
        manifest_path(self.folder,self.rel).write_text(json.dumps(self.meta))

    def test_only_changes_inside_the_clip_expire_it(self):
        p=copy.deepcopy(self.lesson)
        p['words'][-1]['gloss_zh']='changed'
        verify_render(p,self.folder,self.rel)
        p['words'][0]['gloss_zh']='changed'
        with self.assertRaises(ValueError):
            verify_render(p,self.folder,self.rel)

    def test_tampering_with_profile_or_time_invalidates_clip(self):
        for field,value in [('profile','landscape'),('range',{'start_ms':1,'end_ms':4000}),('height',900)]:
            original=self.meta[field]
            self.meta[field]=value
            self.write()
            with self.assertRaises(ValueError):
                verify_render(self.lesson,self.folder,self.rel)
            self.meta[field]=original

    def test_v1_landscape_manifest_is_still_readable(self):
        full=self.folder/'lesson.mp4'
        full.write_bytes(b'full')
        m=create_manifest(self.lesson,self.folder,full,'lesson.mp4',0,18133)
        m['version']=1
        del m['profile']
        manifest_path(self.folder,'lesson.mp4').write_text(json.dumps(m))
        self.assertEqual(verify_render(self.lesson,self.folder,'lesson.mp4')['version'],1)

    def test_preview_reports_only_affected_clip_and_rejects_stale_edit(self):
        s=self.lesson['sentences'][0]
        req=dict(line=s['id'],text=s['text'],before=s['translation'],old_pages=[s['translation']],
                 translations=['欢迎来到工作室。'])
        original=copy.deepcopy(self.lesson)
        result=revise(self.lesson,self.folder,req)
        self.assertEqual(self.lesson,original)
        self.assertEqual(result['rebuild'],[self.rel])
        self.assertEqual((self.folder/'study.html').read_bytes(),b'test')
        with self.assertRaises(ValueError):
            revise(self.lesson,self.folder,dict(req,revision='stale'),True)
        with patch('app.study_page.write_study_page',side_effect=OSError('disk full')):
            with self.assertRaises(OSError):
                revise(self.lesson,self.folder,dict(req,revision=result['revision']),True)
        self.assertEqual((self.folder/'study.html').read_bytes(),b'test')
        self.assertEqual(self.path.read_bytes(),b'portrait')
