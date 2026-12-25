# 原创合成演示

打开 `lesson/study.html` 可离线体验，或播放 `lesson/lesson.mp4`。请保留整个目录。

画面为自编的山丘与台阶动画；英文脚本由项目自编，音频由Windows英语系统语音生成。这不是BBC、TED或其他真实节目的素材。

脚本：

> Welcome to your English study studio. You can learn from short clips, interviews, and long courses. Listen to one sentence, notice useful expressions, and then play it again. Small steps can make a real difference.

此演示实际经过本机语音识别、逐词对齐、模型教学加工、内容复核和画面检查。文件中的时间是该合成原声的处理结果，不能用来代表自然口语的人工同步验收精度。

可用 `scripts/create-demo.ps1` 生成带系统语音的彩条测试视频。发布版画面来自 `scripts/demo-art.tsx`，可运行 `npx remotion render scripts/demo-art.tsx Demo work/demo-art.mp4` 重新渲染无声画面，再用 FFmpeg 合入原有音轨。需要Windows英语语音包；不需要第三方真实视频。
