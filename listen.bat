@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo 请下载包含 dist 的正式发布包，或先按 README 构建前端。
  pause
  exit /b 1
)
where ffmpeg >nul 2>nul
if errorlevel 1 goto missing
where ffprobe >nul 2>nul
if errorlevel 1 goto missing
set "STUDIO_LISTEN_ONLY=1"
set "PY=python"
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
"%PY%" -S -c "import sys;sys.exit(0 if sys.version_info >= (3,11) else 1)"
if errorlevel 1 goto missing
"%PY%" -S app.py --port 8776 --open
if errorlevel 1 pause
exit /b
:missing
echo 请确认 Python 3.11 或更新版本、ffmpeg 和 ffprobe 已加入 PATH。
pause
exit /b 1
