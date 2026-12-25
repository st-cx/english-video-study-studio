"""SmartSub CLI adapter. All media paths, arguments and output locations are local."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import time
import uuid

from .storage import save_episode

ENGINES = {
    "builtin": "Whisper.cpp",
    "fasterWhisper": "Faster Whisper",
    "qwen": "Qwen3-ASR",
    "parakeet": "Parakeet",
    "funasr": "FunASR",
    "fireRedAsr": "FireRedASR",
}
DEFAULT_MODEL = "tiny-q5_1"
INSTALLED = {
    "builtin": "modelsInstalled", "fasterWhisper": "fasterWhisperModelsInstalled",
    "funasr": "funasrAsrModelsInstalled", "qwen": "qwenModelsInstalled",
    "parakeet": "parakeetModelsInstalled", "fireRedAsr": "fireRedModelsInstalled",
}
MODEL_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.+-]{0,95}")
ROOT = Path(__file__).resolve().parents[1]


class StudioInputError(ValueError):
    """Only throw with a fixed public message, never CLI output, paths or secrets."""


def validate_options(value: object) -> dict:
    if not isinstance(value, dict) or set(value) - {"engine", "model"}:
        raise StudioInputError("妙幕仅接受本地引擎与模型名称。")
    engine = value.get("engine", "builtin")
    model = value.get("model", DEFAULT_MODEL)
    if not isinstance(engine, str) or engine not in ENGINES:
        raise StudioInputError("请选择支持的妙幕本地引擎。")
    if not isinstance(model, str) or not MODEL_ID.fullmatch(model):
        raise StudioInputError("请填写妙幕中已安装的模型 ID，不要填写文件路径。")
    return {"engine": engine, "model": model}


def launcher() -> Path | None:
    override = os.environ.get("SMARTSUB_CLI", "").strip().strip('"')
    if override:
        path = Path(override).expanduser()
        return path.resolve() if path.is_absolute() and path.is_file() else None
    name = "smartsub.cmd" if os.name == "nt" else "smartsub"
    candidates = [ROOT / "runtime/smartsub/resources/automation" / name, Path.home() / ".local/bin" / name]
    for key in ("LOCALAPPDATA", "ProgramFiles"):
        if os.environ.get(key):
            base = Path(os.environ[key])
            for app in ("SmartSub", "妙幕"):
                candidates.append(base / ("Programs" if key == "LOCALAPPDATA" else "") /
                                  app / "resources/automation" / name)
    candidates.extend([Path("/Applications/SmartSub.app/Contents/Resources/automation/smartsub"),
                       ROOT / "work/smartsub/resources/automation" / name])
    for path in candidates:
        if path.is_file():
            return path.resolve()
    for directory in os.get_exec_path():
        if Path(directory).is_absolute():
            for file in (name, "smartsub.exe" if os.name == "nt" else name):
                path = Path(directory) / file
                if path.is_file() and os.access(path, os.X_OK):
                    return path.resolve()
    return None


def call_cli(operation: str, payload: dict, timeout: int = 60) -> dict | list:
    cli = launcher()
    if not cli:
        raise StudioInputError("未找到妙幕命令行。安装 SmartSub 并配置 SMARTSUB_CLI，或直接导入带时间的字幕。")
    # Media names, model IDs and paths never enter cmd.exe syntax. The launcher
    # receives only constant verbs/switches. Credentials are not task arguments.
    if operation not in ("models.list", "transcribe", "tasks.get", "tasks.wait"):
        raise StudioInputError("不支持的妙幕操作。")
    command = [str(cli), *operation.split("."), "--input-json", "-", "--json"]
    env = dict(os.environ)
    if any(cli.is_relative_to((ROOT / base).resolve()) for base in ("work/smartsub", "runtime/smartsub")):
        env.setdefault("SMARTSUB_DATA_DIR", str(ROOT / "work/smartsub-data"))
        profile = Path(env["SMARTSUB_DATA_DIR"])
        seed = ROOT / "runtime/models/ggml-tiny-q5_1.bin"
        target = profile / "whisper-models" / seed.name
        if seed.is_file() and not target.exists() and profile.resolve() == (ROOT / "work/smartsub-data").resolve():
            target.parent.mkdir(parents=True, exist_ok=True)
            temp = target.with_suffix("." + uuid.uuid4().hex + ".part")
            try:
                shutil.copyfile(seed, temp)
                os.replace(temp, target)
            finally:
                temp.unlink(missing_ok=True)
    try:
        result = subprocess.run(command, input=json.dumps(payload, ensure_ascii=True).encode("ascii"),
                                capture_output=True, timeout=timeout, cwd=cli.parent, env=env,
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except subprocess.TimeoutExpired:
        raise StudioInputError("妙幕响应超时。请检查妙幕任务后重试，工作室会尝试接续原任务。") from None
    except OSError:
        raise StudioInputError("无法启动妙幕命令行，请检查本机安装位置和执行权限。") from None
    if result.returncode:
        if result.returncode == 4:
            raise StudioInputError("妙幕后台连接失败，请检查软件能否正常启动。")
        if result.returncode == 2:
            raise StudioInputError("妙幕命令行版本不兼容，请更新至支持自动化的版本。")
        raise StudioInputError("妙幕未能完成操作，请在妙幕中核对英语模型和引擎是否已安装，再重试。")
    try:
        value = json.loads(result.stdout)
        if isinstance(value, (dict, list)):
            return value
    except (ValueError, UnicodeError):
        pass
    raise StudioInputError("无法读取妙幕返回值，请检查 CLI 版本。")


def check_installation() -> dict:
    """Explicit check only: the CLI starts an Electron daemon on first use."""
    response = call_cli("models.list", {})
    if not isinstance(response, dict):
        raise StudioInputError("妙幕未返回模型清单，请检查 CLI 版本。")
    installed = {}
    for engine, field in INSTALLED.items():
        items = response.get(field)
        if isinstance(items, list):
            installed[engine] = sorted({item for item in items
                                        if isinstance(item, str) and MODEL_ID.fullmatch(item)})[:100]
    return {"connected": True, "models": installed}


def _subtitle(root: Path) -> Path:
    for suffix in (".srt", ".vtt", ".ass", ".ssa"):
        matches = []
        for path in root.rglob("*"):
            if path.suffix.lower() != suffix or not path.is_file():
                continue
            if not path.resolve().is_relative_to(root.resolve()) or path.stat().st_size > 20 * 1024**2:
                raise StudioInputError("妙幕输出位置或字幕大小异常，请检查任务目录。")
            matches.append(path)
        if len(matches) == 1:
            return matches[0]
        if len(matches) > 1:
            raise StudioInputError("妙幕生成了多份字幕，请选择英文原文字幕手动导入。")
    raise StudioInputError("妙幕任务未生成可读的 SRT、VTT 或 ASS，请检查输出格式。")


def _read(path: Path) -> dict:
    try:
        value = json.loads(path.read_text("utf-8"))
        return value if isinstance(value, dict) else {}
    except (ValueError, OSError):
        return {}


def transcribe(audio: Path, fingerprint: str, options: dict, workspace: Path, progress) -> Path:
    """Resume the same request after pause/restart. Never reuse another clip's job."""
    options = validate_options(options)
    key = hashlib.sha256(json.dumps([fingerprint, options, "en-v1"], sort_keys=True).encode()).hexdigest()
    folder = workspace.resolve() / "smartsub" / key[:24]
    folder.mkdir(parents=True, exist_ok=True)
    receipt = _read(folder / "receipt.json")
    if not re.fullmatch(r"[a-f0-9]{32}", str(receipt.get("request", ""))):
        receipt = {"request": uuid.uuid4().hex}
        save_episode(receipt, folder, "receipt.json")
    output = folder / receipt["request"][:12]
    if receipt.get("digest") and receipt.get("suffix") in (".srt", ".vtt", ".ass", ".ssa"):
        cached = folder / ("english" + receipt["suffix"])
        if cached.is_file() and (
            hashlib.sha256(cached.read_bytes()).hexdigest() == receipt["digest"]
        ):
            progress("smartsub", 8, "已复用本次素材的妙幕英文字幕")
            return cached
    progress("smartsub", 7, "正在连接妙幕本地转写引擎")
    if not receipt.get("job"):
        result = call_cli("transcribe", {
            "files": [str(audio.resolve())], "sourceLanguage": "en", **options,
            "requestId": "studio-" + receipt["request"], "outputDir": str(output),
            "config": {"aiSegmentation": False, "aiCorrection": False, "preserveSpeechPauses": True},
        })
        if not isinstance(result, dict) or not isinstance(result.get("id"), str) or not result["id"]:
            raise StudioInputError("妙幕没有返回有效的任务编号，请检查任务列表。")
        receipt["job"] = result["id"]
        save_episode(receipt, folder, "receipt.json")
    else:
        result = call_cli("tasks.get", {"id": receipt["job"]})
    while isinstance(result, dict) and result.get("status") in ("running", "queued"):
        progress("smartsub", 8, "妙幕正在本机转写英文，暂停工作室后可接续妙幕任务")
        before = time.monotonic()
        result = call_cli("tasks.wait", {"id": receipt["job"], "timeoutMs": 5000}, timeout=35)
        if time.monotonic() - before < 0.1:
            time.sleep(0.1)
    status = result.get("status") if isinstance(result, dict) else None
    if status in ("failed", "cancelled", "interrupted"):
        (folder / "receipt.json").unlink(missing_ok=True)
        raise StudioInputError("妙幕转写未完成，请检查本地模型和音频，再重试此步骤。")
    if status != "completed":
        raise StudioInputError("妙幕任务仍需处理，请在妙幕中继续任务后回到工作室重试。")
    source = _subtitle(output)
    cached = folder / ("english" + source.suffix.lower())
    temp = cached.with_suffix(".part")
    shutil.copyfile(source, temp)
    os.replace(temp, cached)
    receipt.update(digest=hashlib.sha256(cached.read_bytes()).hexdigest(), suffix=cached.suffix)
    save_episode(receipt, folder, "receipt.json")
    progress("smartsub", 8, "已接收妙幕英文字幕")
    return cached
