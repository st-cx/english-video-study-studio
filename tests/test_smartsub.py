"""No downloaded models, credentials or real remote tasks required."""
import json
import os
from pathlib import Path
from subprocess import CompletedProcess
import tempfile
import unittest
from unittest.mock import patch

from app import general, listening, server, smartsub
from app.subtitle_input import parse_subtitles

SRT = "1\n00:00:00,250 --> 00:00:01,800\nListen closely.\n仔细听。\n"
OPTIONS = {"engine": "builtin", "model": "tiny-q5_1"}


def progress(*_):
    pass


class SmartSubTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.audio = self.root / "Test & 测试 (audio).mp3"
        self.audio.write_bytes(b"test")
        self.subtitle = self.root / "audio.en.srt"
        self.subtitle.write_text(SRT, encoding="utf-8-sig")

    def test_reject_nonlocal_or_untrusted_options(self):
        for value in (False, [], {"engine": "cloud"}, {"engine": "localCli"},
                      {"model": "path/to/model"}, {"model": "x & whoami"},
                      {"model": "x\n"}, {"config": {"aiCorrection": True}},
                      {"cli": "local.exe"}, {"engine": []}):
            with self.subTest(value=value), self.assertRaises(smartsub.StudioInputError):
                smartsub.validate_options(value)
        self.assertEqual(smartsub.validate_options({}), OPTIONS)

    def test_command_uses_stdin_and_fixed_arguments(self):
        with patch.object(smartsub, "launcher", return_value=self.root / "smartsub.cmd"), \
                patch("app.smartsub.subprocess.run", return_value=CompletedProcess([], 0, b'{"id":"a"}')) as run:
            payload = {"files": [str(self.audio)]}
            self.assertEqual(smartsub.call_cli("transcribe", payload)["id"], "a")
            args, kwargs = run.call_args
            self.assertEqual(args[0][1:], ["transcribe", "--input-json", "-", "--json"])
            self.assertEqual(json.loads(kwargs["input"]), payload)
            self.assertFalse(kwargs.get("shell", False))
            self.assertNotIn(str(self.audio), args[0])
        with self.assertRaises(smartsub.StudioInputError):
            smartsub.call_cli("providers.list", {})

    def test_error_text_does_not_expose_output(self):
        with patch.object(smartsub, "launcher", return_value=self.root / "smartsub.cmd"), \
                patch("app.smartsub.subprocess.run", return_value=CompletedProcess([], 3, b"private data", b"secret")):
            with self.assertRaises(smartsub.StudioInputError) as cm:
                smartsub.call_cli("transcribe", {})
            self.assertNotIn("secret", str(cm.exception))
            self.assertNotIn("private", str(cm.exception))

    def test_model_list_reduces_system_info_to_local_ids(self):
        info = {"modelsInstalled": ["tiny", "tiny", "/private/model"], "qwenModelsInstalled": ["asr-1"],
                "profile": "private", "providers": ["private"], "other": "private"}
        with patch.object(smartsub, "call_cli", return_value=info):
            self.assertEqual(smartsub.check_installation(), {"connected": True,
                             "models": {"builtin": ["tiny"], "qwen": ["asr-1"]}})

    def test_pause_recovers_same_job_and_completed_subtitle_is_reused(self):
        calls = []
        def command(op, payload, **_):
            calls.append(op)
            if op == "transcribe":
                self.assertEqual(payload["files"], [str(self.audio.resolve())])
                self.assertEqual(payload["sourceLanguage"], "en")
                self.assertFalse(payload["config"]["aiCorrection"])
                self.assertEqual(payload["engine"], "builtin")
                nested = Path(payload["outputDir"]) / "1-audio"
                nested.mkdir(parents=True)
                (nested / "audio.en.srt").write_text(SRT, encoding="utf8")
                return {"id": "task-001", "status": "queued"}
            self.assertEqual(payload["id"], "task-001")
            return {"status": "running" if op == "tasks.get" else "completed", "id": "task-001"}
        def pause(stage, percent, _):
            if stage == "smartsub" and percent == 8:
                raise server.JobPaused()
        args = (self.audio, "digest", OPTIONS, self.root)
        with patch.object(smartsub, "call_cli", side_effect=command):
            with self.assertRaises(server.JobPaused):
                smartsub.transcribe(*args, pause)
            cached = smartsub.transcribe(*args, progress)
            self.assertEqual(smartsub.transcribe(*args, progress), cached)
            self.assertEqual(calls, ["transcribe", "tasks.get", "tasks.wait"])
            cached.write_text("modified")
            self.assertEqual(smartsub.transcribe(*args, progress).read_text("utf8"), SRT)
            smartsub.transcribe(self.audio, "other-digest", OPTIONS, self.root, progress)
            self.assertEqual(calls.count("transcribe"), 2)

    def test_unreceived_reply_reuses_request_id(self):
        ids = []
        def send(_, payload):
            ids.append(payload["requestId"])
            raise smartsub.StudioInputError("connection")
        with patch.object(smartsub, "call_cli", side_effect=send):
            for _ in range(2):
                with self.assertRaises(smartsub.StudioInputError):
                    smartsub.transcribe(self.audio, "digest", OPTIONS, self.root, progress)
        self.assertEqual(ids[0], ids[1])

    def test_failed_tasks_get_new_request_id_and_ambiguous_outputs_rejected(self):
        ids = []
        def fail(_, payload):
            ids.append(payload["requestId"])
            return {"id":"bad", "status":"failed"}
        with patch.object(smartsub, "call_cli", side_effect=fail):
            for _ in range(2):
                with self.assertRaises(smartsub.StudioInputError):
                    smartsub.transcribe(self.audio, "digest", OPTIONS, self.root, progress)
        self.assertNotEqual(*ids)
        (self.root / "other.srt").write_text("second")
        with self.assertRaises(smartsub.StudioInputError):
            smartsub._subtitle(self.root)

    def test_two_line_bilingual_import_both_orders_and_formats(self):
        for ext, data in [(".srt", SRT), (".vtt", "WEBVTT\n\n"+SRT.replace(",", ".")),
                          (".ass", "[Events]\nDialogue: 0,0:00:00.25,0:00:01.80,Default,,0,0,0,,仔细听。\\NListen closely.")]:
            path = self.subtitle.with_suffix(ext)
            path.write_text(data, encoding="utf8")
            parsed = parse_subtitles(path)
            self.assertEqual(parsed["text"], "Listen closely.")
            self.assertEqual(parsed["cues"][0]["translation"], "仔细听。")

    def test_crop_uses_original_timebase_for_manual_cues(self):
        cues = parse_subtitles(self.subtitle)["cues"]
        item = listening.prepare_cues(cues, 700, 1000)[0]
        self.assertEqual([item["start_ms"], item["end_ms"]], [0,700])
        with self.assertRaises(smartsub.StudioInputError):
            listening.prepare_cues(cues, 500, 2000)

    def test_smartsub_uses_normalized_audio_without_double_offset_or_model_calls(self):
        media = {"audio_path":str(self.audio), "source_offset_ms":8000, "duration_s":2,
                 "fingerprint":"fixture", "audio_stream_index":4}
        spec = {"media_path":str(self.audio), "title":"Lesson", "render_mode":"listening",
                "start_ms":8000, "end_ms":10000, "smartsub":OPTIONS}
        def offline(_, folder):
            (folder / "study.html").write_text("offline")
        with patch("app.media.prepare_media", return_value=media), \
                patch.object(smartsub, "transcribe", return_value=self.subtitle) as run, \
                patch.object(general, "output_root", return_value=self.root), \
                patch.object(general, "_transcribe_chunks", side_effect=AssertionError("double ASR")), \
                patch.object(general, "_process_chapters", side_effect=AssertionError("unexpected provider")), \
                patch.object(listening, "write_study_page", side_effect=offline):
            package = general.create_media_episode(spec, self.root / "job", progress)
        self.assertEqual(run.call_args.args[0], self.audio)
        self.assertEqual(package["sentences"][0]["start_ms"], 250)
        self.assertEqual(package["media"]["source_offset_ms"], 8000)
        self.assertEqual(package["words"], [])
        self.assertFalse(package["review"]["approved"])
        self.assertEqual(package["source"]["transcript_kind"], "smartsub")
        self.assertTrue((self.root / package["episode"]["id"] / "subtitles.zh.srt").is_file())
        with self.assertRaises(server.APIError):
            server._validate_export(package)

    def test_join_only_adjacent_fragments_and_keep_measured_boundaries(self):
        items=[{'start_ms':i*500,'end_ms':i*500+400,'text':t}
               for i,t in enumerate(('Some','steps.','Now','go'))]
        items[-1].update(start_ms=3500,end_ms=4200)
        result=listening.listening_groups(items)
        self.assertEqual([s['text'] for s in result],['Some steps.','Now','go'])
        self.assertEqual(result[0]['end_ms'],900)
        self.assertEqual(items[0]['text'],'Some')

    def test_summary_cache_omits_private_data_and_invalidates(self):
        p = self.root / "episode.json"
        p.write_text('{"episode":{"id":"a"},"words":[1],"processing":{"token":"private"}}')
        self.assertEqual(server._summary(p), {"episode":{"id":"a"}})
        self.assertIs(server._summary(p), server._summary(p))
        p.write_text('{"episode":{"id":"changed"}}')
        self.assertEqual(server._summary(p)["episode"]["id"], "changed")

    def test_lite_mode_denies_external_source_and_teaching(self):
        with patch.object(server, "LISTEN_ONLY", True):
            for spec in ({"url":"https://example.org/audio.mp3","render_mode":"listening"},
                         {"upload_id":"ignored","render_mode":"auto"}):
                with self.assertRaises(server.APIError):
                    server._normalize_spec(spec)


if __name__ == "__main__":
    unittest.main()
