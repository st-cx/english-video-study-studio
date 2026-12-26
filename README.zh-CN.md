# 英语精听工作室

**简体中文** | [English](./README.md)

**听漏一个词，回到原声找出来，再换一句试试。** 用自己的英语音视频做听写练习，也可以把同一段素材做成课堂讲义、离线互动课和逐词高亮视频。

**[下载 v0.8.0 正式版 ZIP](https://github.com/st-cx/english-video-study-studio/releases/download/v0.8.0/english-video-study-studio-v0.8.0.zip)** · [看 18 秒成片](demo/lesson/lesson.mp4) · [发布说明](https://github.com/st-cx/english-video-study-studio/releases/tag/v0.8.0) · [复现断句评测](docs/BENCHMARK.md)

工作室在 Windows 本机运行，界面和可选讲解使用简体中文。**体验示例只需浏览器**。

<p>
  <img src="docs/images/lesson-080.png" width="74%" alt="横屏精读课中的原视频、双语字幕和逐词高亮">
  <img src="docs/images/portrait-080.png" width="23.4%" alt="同一课的竖屏版">
</p>

## 一分钟体验

完整解压正式版 ZIP，打开 `demo/lesson/study.html`，保留同文件夹里的音视频。示例可离线运行，无需账号、密钥、Python 或 Node.js。

### 学生练听写，找出漏掉的 to

1. 打开 **盲听与听写**，播放第一句，试着输入 `Welcome your English study studio`，按 **Enter** 核对。
2. 对照原句 “Welcome **to** your English study studio” 找出漏掉的 **to**。按 **Ctrl + Enter** 回听，再用 **慢听上下文** 以 0.75 倍速听一遍。是没听清弱读的词，还是打字时漏了？
3. 点 **换一句练**。示例第三句以 “Listen **to** one sentence…” 开头，试着不看字幕写完整句。离线页在本课查找，工作室还能跨学习集查找。

![漏听 to 后的逐词核对、错因选择和换句练习](docs/images/coach-080.png)

### 老师做讲义，分别导出练习和答案

在听写播放器展开 **制作课堂讲义**，分别下载学生挖空练习和教师答案。浏览器可直接打印 A4 或另存为 PDF。通用、四六级、雅思和考研模板使用不同的挖空线索与课堂任务，均为自编练习，不提供官方评分或词表覆盖保证。

## 用自己的素材，选哪个版本

| 想做什么 | 怎么启动 | 需要准备 |
| --- | --- | --- |
| 播放已有课程 | 打开与媒体同目录的 `study.html` | 现代浏览器 |
| 自带时间字幕，快速听写 | 正式版 ZIP 运行 `listen.bat`，进入[轻量网页](http://127.0.0.1:8776) | Python 3.11+、`ffmpeg` 和 `ffprobe` |
| 生成中文讲解、导出成片 | 首次运行 `install.bat`，之后用 `start.bat` 启动[完整网页](http://127.0.0.1:8775) | 见[源码安装](#源码安装)，新建讲解需教学模型 |
| 使用 Windows 桌面窗口 | 运行本机构建的安装向导，或把便携包解压至可写短路径后打开 `EnglishStudio.exe` | WebView2 Runtime |
| 使用桌面包内的网页 | 点击 **网页学习** 或运行 `网页学习.cmd` | 保持工作室运行 |

> **下载时认准正式版 ZIP。** 上方链接包含源码、已编译网页、示例与 Windows 构建工具。GitHub 自动生成的 Source code 压缩包缺少 `dist/`，需要先构建网页。桌面安装包和便携包要另备第三方软件、运行库及模型权重在本机构建。按文档构建后两者都支持妙幕本地转写，完整版用 Small 逐词对齐，便携版用 Tiny。详见[桌面使用指南](desktop/guide.html)与 [Windows x64 构建说明](desktop/BUILD.md)。

## 用自己的录音练听写

1. 选择 **逐句精听**，导入本地素材，试听音轨并选取范围。配上英文或双语时间字幕，支持 SRT、VTT、ASS、SSA。批量处理时按同名或 `.en` 后缀匹配。
2. **没有字幕？** 完整版勾选 **使用妙幕 SmartSub 本地转写**。源码版请先安装[妙幕](https://github.com/buxuku/SmartSub)、[官方自动化 CLI](https://github.com/buxuku/SmartSub/blob/main/docs/docs/guides/automation.md) 和英语模型。检测失败时，把 `SMARTSUB_CLI` 指向 `resources\automation\smartsub.cmd` 的绝对路径，点击 **检测连接**。默认引擎和模型为 `builtin` 与 `tiny-q5_1`。
3. **听一遍断句。** 快速精听使用句级时间，无需教学模型。配有本地对齐模型时，工作室会复核两分钟以内的可疑妙幕断句。两次识别的词序一致才调整分界，手工导入的时间字幕保留原切分。
4. **自己拆句或合句。** 打开 **校对字幕**，选中词间位置，试听两段，拖动到实际切分时间或使用当前播放位置。修改保存在练习副本，改过的句子重新排期，保留旧听写记录。制作精读课时，请重新导入校对后的 SRT 和对应片段。

<details>
<summary>素材格式、音轨选择和上传限制</summary>

- 支持可解码的 MP4、MKV、MOV、WebM 和常见音频，素材须有有限时长和可辨识的英语人声，不支持直播。完整版也支持可访问的 BBC 官方节目、YouTube、B 站和媒体链接。平台访问条件变化时，可改用有权使用的本地文件。
- 本地上传按 8 MiB 分块，支持断点续传。默认单媒体上限 20 GiB、字幕上限 20 MiB，网络来源下载另有 12 GiB 总量限制。精读课还可使用 TXT 或 PDF 文稿。裁剪片段时请提供对应片段稿，无时间信息的整篇文稿无法自动精确定位。
- 本地文件自动使用单音轨或唯一明确的英语轨，多音轨有歧义时先试听。链接未指定时用来源或媒体默认音轨，语言可能不符。索引采用探测结果的全局 `stream.index`，需计入其他类型的流。

</details>

### 怎样才算独立听懂

[我的听力档案](docs/images/dashboard-080.png)按原句版本区分接触、辅助练习和独立听写。匹配度按词级编辑距离计算。弱读、连读等提示来自文字，回听后由你确认错因。标记 **参考字幕疑误** 可把可疑字幕暂时移出复习排期。

- **当下练习。** 看过提示、未播放原声或 10 分钟内重练只算辅助练习。跟读录音最长 60 秒，切句即丢弃，不给口音打分。
- **安排复习。** 写错后 10 分钟重听，独立通过后按 1、3、7、14、30 天间隔排期。首次跨过第 7 天的任务提前到第 7 天。
- **复测结果。** 首次独立答对满 7 天后的第一次无提示复测、换句后首次无提示听写分别统计。之后重做不覆盖这两个结果。当前保持的句数会在再错时重新计算。换句可能遇到以前听过的句子，需要写对整句。

## 把练习做成可交付的课

在完整版 **连接设置** 测试并保存 DeepSeek 接口或本机 OpenAI Chat Completions 兼容网关。选择 **精读制课**，生成逐词时间、中文释义和讲解卡。已完成的精听任务可复用媒体和转写。语音识别在本机完成，新建讲解会把标题、字幕和上下文发送给配置的模型服务，可能产生费用。原视频不会为此发给语言模型。

1. **看课。** 播放、逐词高亮、卡片和成片共用同一时间基准。可切换布局、单句回放或循环、A–B 循环、句末暂停、变速、隐藏中文、全文搜索、点词查义、收藏和导出 CSV。章节讲解与逐句精听可独立跟随，手动滚动暂停，点 **回到当前** 恢复。主题目录使用已有原句边界和中文摘要，接口不可用时保留原单元。
2. **改一处译文。** 从学习集进入精读课，点 **校对当前句译文**。回听后按页修改，预览哪些成片需重导、可复用或缺少制作记录。保存同步更新课程数据、中文字幕、ASS、精读笔记和离线页。请人工核对关联卡片和词义，重新下载讲义。

![修改译文前查看横竖屏成片受影响范围](docs/images/revision-080.png)

**导出整课或片段。** 长素材按约 5 分钟组织单元。20 分钟以内默认同时生成 MP4，更长素材先生成学习页、字幕和笔记。打开 **成片检查与分段导出** 可预检全库横屏整课，或按需导出横竖屏选段，帧率为 30 fps。

> 重导会替换同名文件，请先备份重要成片。制作记录有效且内容匹配时可复用。可见文字、时间、素材或 MP4 改变后会拦截旧片。本机记录仅校验一致性，文稿准确性与发布权利须另行核实。

<details>
<summary>学习包文件与导出前检查</summary>

精读课的文件位于 `outputs/<素材编号>/`。

| 文件 | 内容 |
| --- | --- |
| `study.html` | 离线学习页，保留同文件夹媒体 |
| `source.mp4` / `audio.mp3` | 归一化视频或音频 |
| `episode.json` | v4 教学数据、逐词时间和章节 |
| `subtitles.en.srt`、`subtitles.zh.srt`、`captions.ass` | 英文、中文及高亮字幕 |
| `study-notes.md`、`vocabulary.csv` | 精读笔记与词表 |
| `lesson.mp4`、`exports/clip-*.mp4` | 导出后的 1920 × 1080 整课或横屏片段 |
| `exports/portrait-*.mp4` | 1080 × 1920 竖屏整课或片段 |

疑似错词、字幕差异、零时长和重叠可在检查列表回听。其他通过的单元可以先学，有问题的范围须处理后再导出。文字修改后重新对齐，教学模型不生成时间戳。

参考稿差异只比较全片一次，再定位到单元。说话人标签保留为元数据。只有绑定当前音频、模型与争议内容的独立无提示原声证据才可自动解决参考稿删节。参考词被支持时仍需真正修正文稿。

</details>

## 源码安装

使用 Windows x64 上可写的短路径。安装 Python 3.11–3.13、Node.js 22.12+ 或兼容的 20.19 系列、Chrome 或 Edge 及 FFmpeg，确保 `ffmpeg` 和 `ffprobe` 在 PATH 中。

```powershell
git clone https://github.com/st-cx/english-video-study-studio.git
cd english-video-study-studio
.\install.bat
.\start.bat
```

制作时保留服务窗口，关闭浏览器不影响后台任务。首次安装联网下载依赖至项目独立环境，失败时检查网络和环境后重跑 `install.bat`。首次识别可能下载模型。程序会检查本机缓存模型和独立环境 CUDA 运行库，显存不足或运行库不可用时回退到 CPU。可选依赖见 `requirements-gpu.txt`。

## v0.8.0 验证了什么

同一组 12 段合成语音包含 166 个词和 13 个参考分界。[可复现的评测](docs/BENCHMARK.md)比较两个版本如何对同一份识别结果断句。

| 版本 | 命中分界 | 提出分界 | 断句 F1 | 词错误率 |
| --- | ---: | ---: | ---: | ---: |
| v0.7 | 6 | 9 | 54.55% | 3.01% |
| v0.8 | 11 | 13 | **84.62%** | 3.01% |

样本只用一种合成声线。[发布验收记录](docs/VALIDATION.md)覆盖 413 项 Python 测试、前端构建、五组 Node 测试、模拟麦克风的浏览器检查与实际渲染。自然口语准确率、真实麦克风、备课节省时间、长期记忆和直接投稿仍需另测。[逐词验收说明](docs/SYNC-ACCEPTANCE.md)区分自动测量、模型一致性和人工听辨，未标人工边界时不计算人工通过率。另见[同类产品比较](docs/DIFFERENTIATION.md)。

<details>
<summary>构建并检查源码</summary>

```powershell
npm ci
npm run build
.\.venv\Scripts\python.exe -m unittest discover -s tests
Get-ChildItem scripts\test-*.mjs | ForEach-Object { node $_.FullName }
python scripts/benchmark.py
python scripts/check-privacy.py
```

需要详细测试输出或手动启动服务时，可选用以下命令。

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
.\.venv\Scripts\python.exe app.py --port 8775
```

[架构约定](ARCHITECTURE.md)介绍数据流。项目沿用原 BBC 版的识别、排版和教学组件，兼容读取 v3 数据，运行资料与旧版隔离。有工作流写入权限的维护者可将 [Windows CI 模板](docs/ci/windows-checks.yml) 放入 `.github/workflows/` 启用。上面列出的是本机验收结果。

</details>

## 备份、恢复与分享

- **学习进度。** 同一工作室的桌面和网页共用听写档案与学习集校对副本。单独打开的离线页使用浏览器本地数据。轻量网页与不同安装各自保存。用 JSON 导出合并记录，另存 SRT 保留校对结果，错词笔记可导出为 Markdown。更换浏览器、地址或清理数据可能丢失收藏和偏好。
- **备份。** 暂停任务，关闭服务，备份 `work/`（含 `work/profile/`）、`outputs/`、对应版本源码及自定义的 `ENGLISH_VIDEO_DATA_DIR`。只复制成品不包含队列和检查点。还原至原路径后重启，在任务区恢复。密钥由当前 Windows 用户的 DPAPI 保护，换电脑或用户需重新填写。
- **恢复任务。** 识别、对齐、讲解、复核和导出均有检查点。暂停通常等到安全节点生效，模型请求可能继续，已提交的妙幕任务也可能独立运行。恢复时按任务编号接续，复用有效结果。
- **分享范围。** 服务保持本机回环访问。公开包排除密钥、配置、数据库、日志、个人素材和制作缓存。自己的课程可能含受版权保护的媒体、链接和元数据，分享前逐项核对。报错仅提供版本、错误类型与脱敏步骤，参见[安全报告](SECURITY.md)。

<details>
<summary>可选的资源订阅与 B 站投稿</summary>

在首页展开 **资源订阅与投稿**。默认只发现资源，自动制作与投稿需分别开启，不会自动创建每日追更任务。首次检查只取列表首条，后续按链接去重，超限项目延后。关闭程序后停止检查，启动后补查。YouTube 需 Node 和匹配的 yt-dlp-ejs，RSS 需媒体附件或可获取的链接。

选择课程、分区、标签和来源，确认发布权利。只有检查通过的成片可以投稿，修订或文件改变后旧草稿失效。扫码只新增独立加密授权，不改变模型设置。源码完整版按默认端口运行后可打开[本机 B 站登录页](http://127.0.0.1:8775/bilibili-login.html)。已启用自动投稿的草稿可等待账号连接，尚未开始的投稿可暂停。

结果不明时不会自动重投，请先查官方创作中心。可下载包含视频、封面和元数据的投稿包。在官网投稿后，展开 **已在官网投稿？登记稿件号**，确认并登记 BV 号，停止这条稿件的自动提交。此操作只记录人工回执，不读取浏览器 Cookie，也不会连接账号。直接上传沿用已停止维护的旧 SDK，尚未通过真实账号验证。官方 OAuth 需要单独获批的应用凭据。

</details>

## 许可与致谢

项目代码采用 [MIT 许可](LICENSE)。分发前请核对[第三方声明](THIRD_PARTY.md)，Remotion、PyMuPDF、B 站接口库与素材各有独立许可条件。

感谢 [SmartSub](https://github.com/buxuku/SmartSub)、[FFmpeg](https://ffmpeg.org/)、[faster-whisper](https://github.com/SYSTRAN/faster-whisper)、[stable-ts](https://github.com/jianfch/stable-ts) 和 [Remotion](https://www.remotion.dev/)。
