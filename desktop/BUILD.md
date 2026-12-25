# 构建 Windows x64 桌面版

编译器使用 Windows 自带的 .NET Framework 4.8 x64 csc，窗口使用 WinForms 和 WebView2。客户端只连接自己启动的回环地址，关闭时通过标准输入结束后台服务。直接运行源码网页仍可用 start.bat。桌面进程自检可执行 EnglishStudio.exe --self-test，返回 0 表示本机服务和页面已载入。

## 准备干净的构建目录

1. 使用 Windows x64、独立 CPython 3.13、Node 22.12+ 和全新的虚拟环境。在仓库根目录运行 npm ci 和 npm run build，并用 pip 安装 requirements.txt。独立版默认用 CPU，构建虚拟环境应安装匹配的 CPU 版 PyTorch 和 torchaudio。
2. 下载 [WebView2 NuGet SDK](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50)，解压为 sdk。构建端需要 WinForms 与 Core net462 程序集和 x64 Loader。目标系统需要 WebView2 Runtime，缺失时可使用浏览器入口。
3. 从 [SmartSub v3.13.0](https://github.com/buxuku/SmartSub/releases/tag/v3.13.0) 获取 Windows x64 官方包。SHA-256 为 535dda6310a6ad25b264858fa6d3a1b7715676ff03abbebe9eebe0f5875366e1。解出其中 app-64.7z 的内容到 smartsub，根目录应含 SmartSub.exe。保留原 Chromium 通知和 FFmpeg 许可。该版本的 ffmpeg-static 提供支持 H.264 和 MP3 的 ffmpeg.exe，另备兼容的 ffprobe.exe。
4. 从 [Whisper.cpp 模型库](https://huggingface.co/ggerganov/whisper.cpp) 获取 ggml-tiny-q5_1.bin，构建脚本验证哈希。另备 Faster Whisper 的 [tiny](https://huggingface.co/Systran/faster-whisper-tiny) 与 [small](https://huggingface.co/Systran/faster-whisper-small) 两份模型，每个目录需 config.json、model.bin、tokenizer.json、vocabulary.txt。
5. notices 目录放入 Node、SmartSub、Whisper、whisper.cpp、Faster Whisper 等对应版本的许可证和通知。使用未经个人配置的依赖和运行库。不要使用已有的 work、浏览器档案、真实课程或登录数据作为输入。脚本仅用于本机构建，分发第三方程序前还需独立核对许可证、完整对应源码和再分发条件。

## 构建命令

下例在根目录的 PowerShell 中运行。输入文件存放于仓库外的 deps，输出位置应使用短路径。首次 stage 必须选择不存在的目标目录。重新生成前端后重复 prepare、pack 和 setup。

~~~powershell
python desktop/stage.py --dest ../stage --site .venv/Lib/site-packages --smartsub ../deps/smartsub --model ../deps/ggml-tiny-q5_1.bin --notices ../deps/notices --webview ../deps/sdk --probe ../deps/ffprobe.exe --node ../deps/node.exe
python desktop/package_windows.py prepare ../stage ../artifacts
python desktop/package_windows.py pack ../stage ../artifacts --model-root ../deps/models
python desktop/package_windows.py setup ../stage ../artifacts
~~~

升级后应分别测试完整解压、安装到全新目录、离线转写、浏览器学习和设置保护。安装器支持 --test-install 加本机测试父目录。自检模式不创建快捷方式。桌面软件把模型和运行库放在程序目录，学习数据放在 work 和 outputs。便携版解压后启动 EnglishStudio.exe。网页版入口为同目录的「网页学习.cmd」。
