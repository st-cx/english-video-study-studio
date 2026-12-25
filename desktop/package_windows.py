"""Compile the native shell, then package a clean local x64 build."""
import argparse
from pathlib import Path
import hashlib
import os
import shutil
import subprocess
import sys
from zipfile import ZipFile, ZIP_STORED, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('action', choices=['prepare','pack','setup'])
parser.add_argument('base',type=Path)
parser.add_argument('artifacts',type=Path)
parser.add_argument('--model-root',type=Path)
o = parser.parse_args()
base = o.base.resolve()
out = o.artifacts.resolve()
out.mkdir(parents=True,exist_ok=True)
compiler = Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
common = [str(compiler),'/nologo','/platform:x64','/target:winexe','/optimize+','/codepage:65001',
          r'/win32icon:desktop\studio.ico',r'/win32manifest:desktop\Studio.manifest',
          '/r:System.Windows.Forms.dll','/r:System.Drawing.dll']
portable = out/'EnglishStudio-0.8.0-Portable-x64.zip'
full = base.parent/'Full-x64.zip'
installer = out/'EnglishStudio-0.8.0-Setup-x64.exe'

def digest(file):
    with file.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def allowed(rel):
    if rel.as_posix() == 'runtime/python/Lib/site-packages/certifi/cacert.pem':
        return True
    return (not any(p in {'work','outputs','.git','.venv','.cache','__pycache__','tests-cache'}
                    for p in rel.parts)
            and rel.name not in {'direct_url.json','.env','.npmrc','pip.ini','settings.json'}
            and not rel.name.startswith('.env.')
            and rel.suffix.lower() not in {'.dpapi','.sqlite','.sqlite3','.key','.pem','.pyc','.log','.bak','.part','.map'})

def prepare():
    subprocess.run([sys.executable,'desktop/icon.py'],cwd=ROOT,check=True)
    subprocess.run([*common, '/out:'+str(base/'EnglishStudio.exe'), '/r:System.Net.Http.dll',
                    '/r:'+str(base/'Microsoft.Web.WebView2.Core.dll'),
                    '/r:'+str(base/'Microsoft.Web.WebView2.WinForms.dll'),str(ROOT/'desktop/Studio.cs')],
                   cwd=ROOT,check=True)
    for directory in ['app','src','scripts','public','dist','demo','desktop','docs']:
        for f in (ROOT/directory).rglob('*'):
            rel = f.relative_to(ROOT)
            if f.is_file() and allowed(rel) and f.suffix.lower() not in {'.exe','.dll','.zip','.bin'}:
                p = base/rel
                p.parent.mkdir(exist_ok=True,parents=True)
                shutil.copy2(f,p)
    for f in ['app.py','README.md','README.zh-CN.md','THIRD_PARTY.md','LICENSE','package.json','package-lock.json',
              'tsconfig.json','requirements.txt','requirements-gpu.txt','SECURITY.md']:
        shutil.copy2(ROOT/f,base/f)
    (base/'网页学习.cmd').write_text('@echo off\ncd /d "%~dp0"\nstart "" "%~dp0EnglishStudio.exe" --web\n', encoding='ascii')
    page = (ROOT/'desktop/guide.html').read_text(encoding='utf-8')
    (base/'使用指南.html').write_text(page.replace('../THIRD_PARTY.md', 'THIRD_PARTY.md'),encoding='utf-8')
    for file in ['node.exe','ffprobe.exe','SmartSub.exe']:
        if not list((base/'runtime').rglob(file)):
            raise ValueError('Missing '+file)
    print('Native stage prepared',flush=True)

def pack():
    common_items = []
    for p in sorted(base.rglob('*')):
        rel = p.relative_to(base)
        if not p.is_file() or not allowed(rel): continue
        if rel.parts[0] not in {'runtime','node_modules','licenses','app','src','scripts','public',
                                'dist','demo','desktop','docs'} and len(rel.parts)>1:
            raise ValueError('Unexpected directory '+str(rel))
        if p.is_symlink() or not p.resolve().is_relative_to(base):
            raise ValueError('Unexpected external path')
        if rel.parts[:2] == ('runtime','models') and len(rel.parts)>3: continue
        common_items.append((p,rel.as_posix()))
    print('Preparing',len(common_items),'files',flush=True)
    def add_model(z,kind):
        directory = o.model_root/kind
        for name in ('model.bin','config.json','tokenizer.json','vocabulary.txt'):
            z.write(directory/name,'runtime/models/'+kind+'/'+name,compress_type=ZIP_STORED)
    with ZipFile(portable,'w',ZIP_DEFLATED,compresslevel=2) as z:
        for f,name in common_items: z.write(f,name)
    shutil.copyfile(portable,full)
    for file,model in ((portable,'tiny'),(full,'small')):
        with ZipFile(file,'a') as z: add_model(z,model)
        with ZipFile(file) as z:
            if z.testzip() is not None:raise RuntimeError('Archive failed CRC test')
            if not all(allowed(Path(name)) for name in z.namelist()):raise RuntimeError('Private file')
        print(file.name,file.stat().st_size,digest(file),flush=True)

def setup():
    code = base.parent/'Payload.cs'
    code.write_text('internal static class Payload { public const long Size = '+str(full.stat().st_size)
                    +'L; public const string Hash = "'+digest(full)+'"; }',encoding='ascii')
    stub = base.parent/'Setup.stub.exe'
    subprocess.run([*common,'/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll',
                    '/r:Microsoft.CSharp.dll','/out:'+str(stub),str(ROOT/'desktop/Setup.cs'),str(code)],cwd=ROOT,check=True)
    with installer.open('wb') as output:
        for path in (stub,full):
            with path.open('rb') as f:shutil.copyfileobj(f,output,1024*1024)
    print(installer.name,installer.stat().st_size,digest(installer),flush=True)

if o.action=='prepare':prepare()
elif o.action=='pack':pack()
else:setup()
