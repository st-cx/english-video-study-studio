# English Listening Studio

[简体中文](README.zh-CN.md) · [Download v0.8.0](https://github.com/st-cx/english-video-study-studio/releases/tag/v0.8.0) · [Watch the 18-second lesson](demo/lesson/lesson.mp4) · [Reproduce the benchmark](docs/BENCHMARK.md)

**Turn your own English audio or video into a lesson you can practise, correct and teach.** Listen without captions, find the words you missed, and try them in a different sentence. Turn the same lesson into a printable exercise, an offline study page or a word-highlighted video.

<p>
  <img src="docs/images/lesson-080.png" width="74%" alt="Landscape lesson with the original video, bilingual captions and a highlighted word">
  <img src="docs/images/portrait-080.png" width="23.4%" alt="The same lesson arranged for a vertical screen">
</p>

The interface is in Simplified Chinese. The material is English, with optional Chinese translations and teaching notes. The desktop app and the web studio run locally on Windows. A finished lesson can travel with its media.

## Try it in a minute

1. Download the [release ZIP with the built web app](https://github.com/st-cx/english-video-study-studio/releases/download/v0.8.0/english-video-study-studio-v0.8.0.zip) and extract it.
2. Open `demo/lesson/study.html`. Keep the folder together. The example runs offline without an account, API key, Python or Node.js.
3. Choose **盲听与听写** (dictation). Play the first sentence. Try typing `Welcome your English study studio`. Press **Enter** to see where **to** went missing.
4. Replay the phrase at 0.75×. Decide whether you missed a weak form, made a spelling mistake or disagree with the caption. Choose **换一句练** to hear the word in another line where available.

![Word-level comparison, learner-confirmed error categories and replay controls](docs/images/coach-080.png)

## Pick a way to run it

| What you want to do | Start here | Requirements |
| --- | --- | --- |
| Listen to an existing lesson | Open `study.html` beside its media | A modern browser |
| Practise with your own media and English or bilingual timed subtitles | Run `listen.bat` in the release ZIP, then open [the lightweight studio](http://127.0.0.1:8776) | Python 3.11+, `ffmpeg` and `ffprobe` |
| Create annotated courses and export MP4 files | Run `install.bat` once, then `start.bat` for [the full web studio](http://127.0.0.1:8775) | See [source setup](#source-setup) |
| Use the Windows desktop app | Run the locally built setup wizard or extract the portable ZIP and launch `EnglishStudio.exe` | [Windows x64 build guide](desktop/BUILD.md), WebView2 for the native window |
| Use a desktop build in your browser | Click **网页学习** or run `网页学习.cmd` | Keep that studio running |

**What GitHub ships.** The release ZIP contains project source, compiled web assets, the demo and the Windows builder. GitHub's automatic source archives omit `dist/`. Third-party installers, speech model weights and bundled runtimes are separate build inputs. The full Windows build uses Small for word alignment and the portable build uses Tiny. Both include a local SmartSub transcription path when built as documented.

## From a recording to a reusable lesson

### 1. Start with the sound

Import a local file, preview an audio track, or select a range. Pair it with SRT, VTT, ASS or SSA subtitles. For a batch, match by filename or the `.en` suffix. If you have no captions, enable [SmartSub](https://github.com/buxuku/SmartSub). The app invokes its [official automation CLI](https://github.com/buxuku/SmartSub/blob/main/docs/docs/guides/automation.md) and resumes interrupted tasks by ID.

Quick practice needs no teaching model. For ambiguous SmartSub cues of up to two minutes in a model-equipped build, the studio checks local word timings. It moves cuts only when the two word sequences agree. Otherwise, replay and split or merge the line yourself. Shared practice edits leave the source package intact. Export the corrected SRT to use those changes in a new course.

### 2. Find out what you can still hear

The player separates exposure, assisted attempts and independent dictation. Suggestions such as linking or weak forms are text-based clues. Only a learner's selection becomes an error label. Flag a doubtful caption to take it out of the review queue.

- After a miss, return in ten minutes. Independent successes extend the interval. The first week includes a seven-day checkpoint.
- The dashboard keeps the first delayed result and the first attempt in another sentence separate from current streaks. A later retry cannot rewrite the first result.
- Use **Ctrl + Enter** to replay. Optional shadowing recordings last at most 60 seconds and are discarded on leaving the sentence.
- Export missed words as Markdown or merge practice events from JSON. See the [dashboard](docs/images/dashboard-080.png).

### 3. Make materials for a class

Open **制作课堂讲义** in the dictation player. Download a gap-fill sheet for learners and a separate answer key for teachers. Print on A4 or use the browser's Save as PDF option. The general, CET, IELTS and postgraduate tracks select different cues. They are practice templates, with no official exam scoring or vocabulary guarantees.

For word-level highlighting, contextual glosses and teaching cards, choose **精读制课**. A teaching provider is required to create new annotations. Already generated lessons play offline. The same media clock drives playback, caption pages and MP4 output.

### 4. Correct a translation once

In an annotated course opened from the studio library, choose **校对当前句译文**. Listen again, edit the translation and preview the affected files. Saving updates the offline page, translated SRT, ASS, Markdown notes and lesson data together. The preview identifies related cards for human review. Download fresh handouts after saving.

![A translation correction with an impact preview before saving](docs/images/revision-080.png)

From **成片检查与分段导出**, verify a migrated library or export a selected range at 30 fps in 1920 × 1080 or 1080 × 1920. A verified matching clip can be reused. A change to a visible word, timing, the underlying media or the MP4 itself blocks stale output. A local manifest checks consistency. It cannot prove transcript accuracy or publishing rights.

## What changed in v0.8

In a replay of **12 synthetic clips** with 166 reference words, v0.7 found 6 of 13 reference sentence breaks, proposing 9. The revised pipeline found 11 of 13, proposing 13. Boundary F1 rose from **54.55% to 84.62%**. Word error rate stayed at 3.01%. These are small, single-voice regression fixtures. Real speech, teaching time saved and long-term retention need separate evaluation.

[Inputs, method and limitations](docs/BENCHMARK.md) · [Independent word timing checks](docs/SYNC-ACCEPTANCE.md) · [Design references](docs/DIFFERENTIATION.md)

## Source setup

Use Windows x64, Python 3.11–3.13, Node.js 22.12+ or a compatible 20.19 release, FFmpeg including `ffprobe`, and Chrome or Edge. Use a short, writable directory. The first install downloads dependencies. Speech recognition can require a local model download.

```powershell
git clone https://github.com/st-cx/english-video-study-studio.git
cd english-video-study-studio
.\install.bat
.\start.bat
```

For local transcription from a source checkout, install SmartSub and an English-capable model. If auto-detection fails, point `SMARTSUB_CLI` at the absolute path to `resources\automation\smartsub.cmd`. Select **检测连接**. The default engine and model are `builtin` and `tiny-q5_1`.

For teaching, open **连接设置** and test a DeepSeek endpoint or a local OpenAI Chat Completions-compatible gateway. The teaching service receives lesson text and context. Its availability and fees depend on your provider. Local subtitle practice works without it.

### Verify a checkout

```powershell
npm ci
npm run build
.\.venv\Scripts\python.exe -m unittest discover -s tests
Get-ChildItem scripts\test-*.mjs | ForEach-Object { node $_.FullName }
python scripts/benchmark.py
python scripts/check-privacy.py
```

## Data, backup and publishing

- **Keep private** `work/`, `outputs/`, and any custom `ENGLISH_VIDEO_DATA_DIR`. Stop the app before backup. Copying a finished lesson alone leaves out the queue, checkpoints and practice database.
- **One running studio** shares practice history across its desktop and browser views. A standalone file keeps browser-local state. Use JSON to move attempts between installations. Back up corrected subtitles separately. Lightweight mode has an isolated profile.
- **Share intentionally.** A course folder can contain copyrighted source material. Check rights, source links and metadata. Share the intended files only. Keep the app on loopback.
- **Publishing is optional.** Subscriptions, automatic creation and Bilibili submission have separate controls. Check account access and rights before enabling them. If a receipt is ambiguous, check the official creator dashboard before retrying. Real submission was outside this release test.

[Architecture](ARCHITECTURE.md) · [Security](SECURITY.md) · [Third-party notices](THIRD_PARTY.md) · [MIT license for project code](LICENSE)

Thanks to [SmartSub](https://github.com/buxuku/SmartSub), [FFmpeg](https://ffmpeg.org/), [faster-whisper](https://github.com/SYSTRAN/faster-whisper), [stable-ts](https://github.com/jianfch/stable-ts) and [Remotion](https://www.remotion.dev/). Check each dependency's terms before distribution.
