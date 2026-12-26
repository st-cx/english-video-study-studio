# English Listening Studio

**English** | [简体中文](./README.zh-CN.md)

**Hear the word you missed. Try it in a different sentence.** Turn English audio or video into a dictation exercise, then use the same material to make a worksheet, an offline lesson or a video with word-by-word highlighting.

**[Download v0.8.0 ZIP](https://github.com/st-cx/english-video-study-studio/releases/download/v0.8.0/english-video-study-studio-v0.8.0.zip)** · [Watch the 18-second lesson](demo/lesson/lesson.mp4) · [Release notes](https://github.com/st-cx/english-video-study-studio/releases/tag/v0.8.0) · [Benchmark](docs/BENCHMARK.md)

The studio runs locally on Windows. The interface and optional teaching notes are in Simplified Chinese. **The demo needs only a browser.**

<p>
  <img src="docs/images/lesson-080.png" width="74%" alt="Original video, bilingual captions and word highlighting in landscape mode">
  <img src="docs/images/portrait-080.png" width="23.4%" alt="The same lesson in portrait mode">
</p>

## Try the demo in a minute

Extract the full release ZIP and open `demo/lesson/study.html`. Keep the media beside the page. The demo works offline without an account, API key, Python or Node.js.

### For learners · Catch a missing “to”

1. Choose **Dictation** (盲听与听写). Play the first sentence, type `Welcome your English study studio` and press **Enter**.
2. The original reads “Welcome **to** your English study studio.” Press **Ctrl + Enter** to replay, then try **Slow replay** (慢听上下文) at 0.75×. Was the word hard to hear, or did you simply skip it while typing?
3. Select **Try another sentence** (换一句练). In the demo, the third line starts “Listen **to** one sentence…”. Try writing the whole line without looking. Offline, this searches the current lesson. The running studio can also search your library.

![The missing word, possible causes and replay controls](docs/images/coach-080.png)

### For teachers · Make a worksheet from the same lesson

Open **Create class handouts** (制作课堂讲义) in the dictation player. Download a gap-fill worksheet and a separate answer key. Print on A4 or save as PDF from the browser. The general, CET, IELTS and postgraduate entrance exam templates use different prompts and tasks. These are original exercises with no official scoring or vocabulary guarantees.

## Choose how to run it

| Goal | Start here | Requirements |
| --- | --- | --- |
| Open a finished lesson | Open `study.html` beside its media | A modern browser |
| Practise with timed subtitles | Run `listen.bat` in the release ZIP for the [lightweight studio](http://127.0.0.1:8776) | Python 3.11+, `ffmpeg` and `ffprobe` |
| Annotate lessons and export video | Run `install.bat` once, then `start.bat` for the [full web studio](http://127.0.0.1:8775) | [Source setup](#source-setup) and a teaching provider for new annotations |
| Use a native Windows window | Run the locally built installer or extract the portable build to a short writable path and launch `EnglishStudio.exe` | WebView2 Runtime |
| Open a desktop build in a browser | Choose **网页学习** or run `网页学习.cmd` | Keep the studio running |

> **Which ZIP?** The linked release includes source, compiled web assets, the demo and Windows build tools. GitHub's automatic source archives omit `dist/`. Build the web app first if you use one of those. Windows installers and portable apps require a separate build with third-party runtimes, software and model weights. Both desktop builds include local SmartSub transcription when built as documented. The full build uses Small for alignment, the portable build Tiny. See the [desktop guide](desktop/guide.html) and [Windows x64 build instructions](desktop/BUILD.md).

## Practise with your own recording

1. Choose **Sentence practice** (逐句精听), import a local file, preview the audio track and select a range. Add timed English or bilingual SRT, VTT, ASS or SSA captions. For batches, match by filename or the `.en` suffix.
2. **No subtitles?** In the full studio, enable **使用妙幕 SmartSub 本地转写**. For a source checkout, install [SmartSub](https://github.com/buxuku/SmartSub), its [official automation CLI](https://github.com/buxuku/SmartSub/blob/main/docs/docs/guides/automation.md) and an English-capable model. If detection fails, set `SMARTSUB_CLI` to the absolute path of `resources\automation\smartsub.cmd`. Click **检测连接** to test the connection. Defaults are `builtin` and `tiny-q5_1`.
3. **Check the cuts.** Quick practice uses sentence timings and needs no teaching model. With a local alignment model, the studio rechecks ambiguous SmartSub segments up to two minutes long. It moves a boundary only if both word sequences agree. Manually imported timed cues keep their cuts.
4. **Fix a split.** Open **校对字幕**, select a word boundary, preview both sides and drag to the right time or use the current playback position. You can merge lines too. Revised sentences restart scheduling and keep earlier attempts. The edits apply to a practice copy. To use them in an annotated course, import the corrected SRT with the matching media range.

<details>
<summary>Supported media, track selection and upload limits</summary>

- Use decodable MP4, MKV, MOV, WebM or common audio files with finite duration and intelligible English speech. Live streams are unsupported. The full studio also accepts accessible BBC, YouTube, Bilibili and direct media links. If access changes, import a local file you have permission to use.
- Local uploads resume in 8 MiB chunks. Default limits are 20 GiB per media file, 20 MiB per subtitle file and 12 GiB total for remote downloads. Annotated lessons can also use TXT or PDF transcripts. For a clip, supply only the corresponding transcript. Untimed text cannot reliably locate a clip in a full document.
- Local files use the sole track or the only clearly marked English track. Preview ambiguous choices. Links use the source or media default unless overridden, which may be a different language. Track indices follow the global `stream.index` from the media probe, counting all streams.

</details>

### What counts as independent listening?

The [listening dashboard](docs/images/dashboard-080.png) separates exposure, assisted attempts and independent dictation by sentence version. The score uses word-level edit distance. Suggestions such as weak forms or linking come from text. Only your selection becomes an error label. Mark **参考字幕疑误** to remove a doubtful caption from review.

- **Practice.** Using hints, skipping playback or retrying within ten minutes counts as assisted. Optional shadowing recordings last up to 60 seconds and are discarded when you leave the sentence. There is no accent score.
- **Review.** Retry a miss after ten minutes. Independent successes schedule reviews at 1, 3, 7, 14 and 30-day intervals. The first review that would cross day seven moves up to that day.
- **Retention.** The first unassisted retest at least seven days after an independent success and the first unassisted attempt in a different sentence are recorded separately. Retries cannot overwrite them. Current streaks reset on a miss. A different sentence may be familiar, and the whole line must be correct.

## Build and revise a lesson

In the full studio, open **Connection settings** (连接设置). Test and save a DeepSeek endpoint or a local OpenAI Chat Completions-compatible gateway. Choose **Annotated course** (精读制课) for word timings, Chinese glosses and teaching cards. You can reuse the media and transcript from a completed practice task. Speech recognition runs locally. New teaching notes send the title, transcript and context to your configured service, which may charge fees. The original video stays out of the language-model request.

1. **Review the lesson.** One media clock drives playback, highlighting, cards and export. Loop a sentence or A–B range, pause at sentence ends, change speed, hide translations, search, look up words and export bookmarks to CSV. Chapter and sentence lists follow playback independently. Scroll to pause following and choose **回到当前** to resume. Topic chapters use existing sentence boundaries and Chinese summaries. If the service is unavailable, the original units remain.
2. **Correct a translation once.** Open a course from the studio library and select **校对当前句译文**. Replay, edit by page and preview which files need another render, can be reused or lack evidence. Saving updates lesson data, translated SRT, ASS, Markdown notes and the offline page. Check related cards and glosses manually and download fresh handouts.

![Preview of landscape and portrait exports affected by a translation edit](docs/images/revision-080.png)

**Export a full lesson or clip.** The studio organizes long recordings into roughly five-minute units. Lessons up to 20 minutes get an MP4 by default. Longer lessons provide the study page, captions and notes first. Open **成片检查与分段导出** to check full landscape lessons across the library or export selected ranges in either orientation at 30 fps.

> Back up important exports before replacing files of the same name. A matching render with a valid local record can be reused. Changes to visible text, timing, media or the MP4 invalidate old output. A local manifest checks consistency only. Verify the transcript and publishing rights separately.

<details>
<summary>Files in an annotated lesson and checks before export</summary>

Look in `outputs/<素材编号>/` for these files.

| File | Contents |
| --- | --- |
| `study.html` | Offline player. Keep the media beside it. |
| `source.mp4` / `audio.mp3` | Normalized video or audio |
| `episode.json` | Reusable v4 data, word timings and chapters |
| `subtitles.en.srt`, `subtitles.zh.srt`, `captions.ass` | English, Chinese and highlighted captions |
| `study-notes.md`, `vocabulary.csv` | Study notes and vocabulary |
| `lesson.mp4`, `exports/clip-*.mp4` | 1920 × 1080 lesson or landscape clip when exported |
| `exports/portrait-*.mp4` | 1080 × 1920 portrait lesson or clip |

Replay suspected errors, reference mismatches, zero-length timings or overlaps in the review list. Unaffected units remain available. Export waits for issues within the selected range to be resolved. Text changes require realignment. The teaching model does not generate timestamps.

The full transcript comparison runs once and maps differences to units. Speaker labels stay in metadata. A reference omission can be resolved automatically only with independent, unprompted audio evidence tied to the current audio, model and disputed text. When the reference is supported, correct the transcript itself.

</details>

## Source setup

Use a short writable path on Windows x64. Install Python 3.11–3.13, Node.js 22.12+ or a compatible 20.19 release, Chrome or Edge and FFmpeg. Put `ffmpeg` and `ffprobe` on PATH.

```powershell
git clone https://github.com/st-cx/english-video-study-studio.git
cd english-video-study-studio
.\install.bat
.\start.bat
```

Keep the service window open during production. Closing the browser is fine. Initial setup downloads dependencies into a project environment. If installation fails, check connectivity and prerequisites before running `install.bat` again. Recognition may download models. The studio checks cached models and CUDA libraries and falls back to CPU if memory or runtimes are insufficient. See `requirements-gpu.txt` for optional GPU dependencies.

## What v0.8.0 tested

The same 12 synthetic clips contained 166 words and 13 reference sentence breaks. The [reproducible benchmark](docs/BENCHMARK.md) compares how two versions grouped the same recognition output.

| Version | Correct cuts | Proposed cuts | Boundary F1 | Word error rate |
| --- | ---: | ---: | ---: | ---: |
| v0.7 | 6 | 9 | 54.55% | 3.01% |
| v0.8 | 11 | 13 | **84.62%** | 3.01% |

These fixtures use one synthetic voice. The [release validation record](docs/VALIDATION.md) covers 413 Python tests, a frontend build, five Node test groups, browser checks with a simulated microphone and real renders. Natural speech accuracy, physical microphones, classroom time saved, long-term retention and direct publishing need separate evaluation. The [word timing protocol](docs/SYNC-ACCEPTANCE.md) separates automated checks from human listening. Missing human labels yield no human pass rate. See also [design comparisons](docs/DIFFERENTIATION.md).

<details>
<summary>Build and verify a checkout</summary>

```powershell
npm ci
npm run build
.\.venv\Scripts\python.exe -m unittest discover -s tests
Get-ChildItem scripts\test-*.mjs | ForEach-Object { node $_.FullName }
python scripts/benchmark.py
python scripts/check-privacy.py
```

For verbose test output or to start the service manually, run the relevant command below.

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
.\.venv\Scripts\python.exe app.py --port 8775
```

[Architecture](ARCHITECTURE.md) covers the components reused from the earlier BBC edition, v3 data compatibility and separate working data. The [Windows CI template](docs/ci/windows-checks.yml) can be enabled by a maintainer with workflow access under `.github/workflows/`. The results above refer to local checks.

</details>

## Keep your work and data safe

- **Progress.** Desktop and browser views of one running studio share dictation history and library practice copies. Standalone pages use browser-local state. Lightweight mode and other installations have separate profiles. Export and merge attempts via JSON, save corrected SRT files separately and export missed words as Markdown. Browser changes or cleared data can reset bookmarks and preferences.
- **Backup.** Pause jobs and stop the service. Back up `work/` (including `work/profile/`), `outputs/`, the matching source version and any custom `ENGLISH_VIDEO_DATA_DIR`. A lesson alone omits queues and checkpoints. Restore the original paths, restart and resume tasks. Windows DPAPI protects keys for your Windows user. Enter them again on another PC or account.
- **Resume.** Recognition, alignment, teaching, review and export use checkpoints. Pause can wait for a safe boundary. Model requests may finish and SmartSub jobs can continue independently. The studio reconnects by job ID and reuses valid results.
- **Share deliberately.** Keep the service on loopback. The public package excludes private credentials, settings, databases, logs, personal media and production caches. Your own course may contain copyrighted media, links or metadata. Check them before sharing. Report problems with the version, error type and redacted steps only. See [Security](SECURITY.md).

<details>
<summary>Optional subscriptions and Bilibili publishing</summary>

Open **资源订阅与投稿**. Discovery is the default. Automatic production and submission require separate opt-ins. No daily subscription is created automatically. The first check takes only the first listing. Further checks deduplicate links and defer excess items. Checks resume on launch. YouTube needs Node and matching yt-dlp-ejs. RSS needs an enclosure or an accessible media link.

Confirm publication rights, category, tags, course and source. Only checked exports qualify. Revisions or changed files invalidate old drafts. QR sign-in creates a separate encrypted authorization without changing model settings. With the full source server running, open [local Bilibili sign-in](http://127.0.0.1:8775/bilibili-login.html). Automatic drafts can wait for account access. Pause pending submissions from the workspace.

If the result is uncertain, check the official creator dashboard before retrying. The studio does not automatically resubmit. You can download a bundle with video, cover and metadata. If you publish on the official site, choose **已在官网投稿？登记稿件号** and confirm the BV ID to stop automatic submission. This manual record neither reads browser cookies nor connects an account. Direct upload uses a legacy unmaintained SDK and remains unverified with a real account. Official OAuth requires separately approved credentials.

</details>

## License and credits

Project code uses the [MIT license](LICENSE). Check the [third-party notices](THIRD_PARTY.md) and individual terms for Remotion, PyMuPDF, Bilibili libraries and source media before distribution.

Thanks to [SmartSub](https://github.com/buxuku/SmartSub), [FFmpeg](https://ffmpeg.org/), [faster-whisper](https://github.com/SYSTRAN/faster-whisper), [stable-ts](https://github.com/jianfch/stable-ts) and [Remotion](https://www.remotion.dev/).
