# Measuring a listening lesson

[English](../README.md) · [中文使用说明](../README.zh-CN.md) · [Human timing protocol](SYNC-ACCEPTANCE.md)

## Reproduce the measurements

Run from the repository root with Python 3.11 or later. Replay needs no GPU, API key or recording device.

```powershell
python scripts/benchmark.py
python scripts/benchmark.py --reference demo/lesson/subtitles.en.srt --candidate docs/bench/smartsub.srt
```

The second command compares the raw English SRT with the demo script. The first replays three ways to group identical recognition output. It uses the same production functions as the listening player. By design, the test cannot establish the accuracy of a different ASR model.

| Test set | Processing | Correct cuts | Proposed cuts | Reference cuts | Boundary F1 | Word error rate |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Demo, 35 words | Raw SmartSub | 2 | 8 | 3 | 36.36% | 0% |
| Demo | v0.7 grouping | 2 | 3 | 3 | 66.67% | 0% |
| Demo | v0.8 with local alignment | 3 | 3 | 3 | 100% | 0% |
| 12 synthetic clips, 166 words | Raw SmartSub | 6 | 18 | 13 | 38.71% | 3.01% |
| Same 12 clips | v0.7 grouping | 6 | 9 | 13 | 54.55% | 3.01% |
| Same 12 clips | v0.8 with local alignment | 11 | 13 | 13 | 84.62% | 3.01% |

**Scope.** The demo motivated the fix, so it is reported separately. The additional clips total 63.003 seconds. They use one synthesized voice at four speeds. Six qualified for an alignment pass. This is a small regression set, with no conversational overlap, natural accents or room noise. The two missed cuts and five word edits remain visible. The result says nothing about the relative accuracy of other apps or about learning outcomes.

### What counts as a cut?

The unit is a word position between sentences. An end-of-file boundary earns no credit. Lowercase English words and numbers are compared after punctuation normalization, retaining internal apostrophes. Word error rate is the sum of Levenshtein edits divided by reference words. Numerals and their spellings can count as different tokens. A proposed cut counts if the word on each side maps to consecutive reference words around a reference cut, using Python's `SequenceMatcher` with `autojunk=False`. Repeated words can make this alignment ambiguous. Micro F1 equals twice the number of matching cuts divided by the total number of proposed and reference cuts. An undefined denominator yields `null`.

A correct text boundary can still start too late or end too early. For timing accuracy, listen without seeing system markers, mark word boundaries, then run the [independent timing audit](SYNC-ACCEPTANCE.md). The fixtures contain machine timing only.

### Record another run

1. Read the [12 original prompts](bench/prompts.txt). A vertical bar marks the reference boundary. The [recorded cue and word data](bench/recordings.json) omit audio, user settings and task IDs. The demo uses [raw SRT](bench/smartsub.srt) and [measured word estimates](bench/tiny.json).
2. For fresh measurements use Windows with an English system voice, an isolated test checkout, FFmpeg, Python dependencies, a working SmartSub CLI with `builtin / tiny-q5_1` and a local Faster Whisper Tiny model in `runtime/models/tiny`. The published fixture used Microsoft Zira Desktop, speeds −1, 0, 1, 2, SmartSub 3.13.0 and the CPU Tiny word alignment pipeline. A different voice, model, library or preprocessing path can change the result.
3. Run the following from that checkout. The initial voice generation and transcription are optional. Checkpoints under `work/benchmark-voices` are reused. Use a fresh workspace for a cold timing run.

```powershell
powershell.exe -NoProfile -File scripts/benchmark-voices.ps1
python scripts/benchmark-record.py
python scripts/benchmark.py --recordings work/benchmark-voices/recordings.json
```

The fixture used WAV inputs sent to the automation engine. Real imports can include stream selection, cropping and transcoding. To isolate segmentation, use the replay command. To measure the entire workflow, time import and review separately.

## Revisions and render reuse

The same four-second range of the synthetic lesson was rendered as landscape and portrait. Both files contained audio. Editing a word gloss or a translation shown in the clip, moving its first word by 100 ms or changing the MP4 bytes blocked the old export. Editing the final word outside the clip did not. Identical repeat requests reused the verified file. Rendering and verification times depend on hardware and media size. Existing publication drafts bind to the entire package and must be prepared again after an edit.

The v2 manifest binds media bytes, rendering dependencies, layout, visible text, range, profile, and information such as total sentence count. It conservatively includes entire sentences crossing the cut. A source media change anywhere invalidates the clip. A v1 manifest keeps the older whole-lesson scope. Missing manifests never become verified by merely hashing an unknown MP4.

## What would establish a practical advantage?

For a comparison with another application, use the same authorized recordings and computer. Give each tool identical output requirements. Alternate the order of tools and the recordings assigned to learners. Keep incomplete tasks visible. Record these quantities separately.

| Task | Primary measurement | Guard against |
| --- | --- | --- |
| Prepare one lesson and revise a translation | Hands-on minutes and waiting minutes, before and after editing | Counting unattended rendering as teacher time |
| Resolve doubtful captions | Intervals needing a listen per 10 minutes, confirmed errors and remaining errors | Rewarding tools that hide uncertainty |
| Deliver the work | Stale files passed, correct clips needlessly rebuilt, unsupported outputs | Dropping failed tasks |
| Revisit practice | First independent attempt at least seven days later, with tested and eligible counts | Counting immediate retries, hints or missing participants as successes |
| Try another context | First independent dictation in another sentence with a previously missed word | Testing verbatim repetition or assuming that a new context was unfamiliar |

No real learner cohort or head-to-head product trial is included. The studio records first delayed retests separately from the current streak. A changed sentence starts a new practice revision. Use this evidence to improve the tool and inspect local practice, and avoid turning a score into a claim about proficiency.
