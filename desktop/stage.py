"""Stage the Windows runtime from explicit inputs, never from a running studio's data directory.

Use a freshly installed CPython and venv matching the app requirements. See desktop/BUILD.md.
The generated directory is for local testing. Audit redistribution separately.
"""
from pathlib import Path
import argparse
import hashlib
import os
import shutil
import sys
import subprocess

ROOT = Path(__file__).resolve().parents[1]
args = argparse.ArgumentParser()
for name in ('dest', 'site', 'smartsub', 'model', 'notices', 'webview', 'probe', 'node'):
    args.add_argument('--'+name, type=Path, required=True)
opt = args.parse_args()
dest = opt.dest.resolve()
dest.mkdir(exist_ok=False, parents=True)
runtime = dest/'runtime'
python = runtime/'python'
base = Path(sys.base_prefix)
if sys.platform != 'win32' or sys.version_info[:2] != (3,13):
    raise RuntimeError('Build with Windows x64 CPython 3.13')
if hashlib.sha256(opt.model.read_bytes()).hexdigest() != '818710568da3ca15689e31a743197b520007872ff9576237bda97bd1b469c3d7':
    raise ValueError('Unexpected Whisper.cpp model')

def put(src, target):
    target.parent.mkdir(exist_ok=True,parents=True)
    if src.is_symlink():
        raise ValueError('Build inputs must be regular files')
    shutil.copy2(src, target)

def tree(src, target, exclude=()):
    for parent, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in {'.git','__pycache__','.cache','.vite-temp',*exclude}
                   and not (Path(parent)/d).is_symlink()]
        for file in files:
            if file.endswith(('.pyc','.pyo','.pdb','.log','.dpapi','.sqlite3','.key','.map')): continue
            if file in ('direct_url.json','_virtualenv.pth','_virtualenv.py','.env','pip.ini','.npmrc','.package-lock.json'): continue
            source = Path(parent)/file
            put(source, target/source.relative_to(src))

print('Staging Windows runtime',flush=True)
put(opt.node, runtime/'node/node.exe')
put(opt.probe, runtime/'media/ffprobe.exe')
tree(opt.smartsub, runtime/'smartsub')
put(opt.model, runtime/'models/ggml-tiny-q5_1.bin')
tree(opt.notices, dest/'licenses')
for name in ('LICENSE.txt','NOTICE.txt'):
    put(opt.webview/name,dest/'licenses'/('WebView2-'+name))
for name in ('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll'):
    put(opt.webview/'lib/net462'/name,dest/name)
put(opt.webview/'runtimes/win-x64/native/WebView2Loader.dll',dest/'WebView2Loader.dll')
for name in ('python.exe','python3.dll','python313.dll','vcruntime140_1.dll','vcruntime140.dll','LICENSE.txt'):
    put(base/name,python/name)
for item in (base/'DLLs').iterdir():
    if item.suffix in ('.dll','.pyd') and not item.name.startswith(('_test','_tkinter','tcl','tk8')):
        put(item,python/'DLLs'/item.name)
tree(base/'Lib',python/'Lib',('test','idlelib','tkinter','turtledemo','site-packages','ensurepip','venv'))
(python/'python313._pth').write_text('.\nDLLs\nLib\nLib/site-packages\n../..\n',encoding='ascii')
print('Copying isolated Python dependencies',flush=True)
tree(opt.site,python/'Lib/site-packages',('nvidia','pip'))
print('Copying production Node tools',flush=True)
tree(ROOT/'node_modules',dest/'node_modules',('.bin',))
print('Runtime ready',flush=True)
