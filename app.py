from __future__ import annotations
import argparse
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
if '--desktop' in sys.argv and os.name == 'nt':
    import subprocess
    class HiddenProcess(subprocess.Popen):
        def __init__(self, *args, **kwargs):
            kwargs.setdefault('creationflags', subprocess.CREATE_NO_WINDOW)
            super().__init__(*args, **kwargs)
    subprocess.Popen = HiddenProcess

from app.server import serve

def main() -> int:
    parser=argparse.ArgumentParser(description='英语视频精读精听工作室')
    parser.add_argument('--port',type=int,default=8775)
    parser.add_argument('--open',action='store_true',help='打开本地学习工作室')
    parser.add_argument('--desktop',action='store_true',help='从 Windows 客户端启动本机服务')
    args=parser.parse_args()
    serve(args.port,args.open,desktop=args.desktop)
    return 0

if __name__=='__main__': raise SystemExit(main())
