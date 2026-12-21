"""Build a portable pilot ZIP from verified files. Run after the Vite builds and tests."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from shutil import copyfile
from subprocess import run
import sys, os
src=Path(__file__).resolve().parents[1]
dest=Path(sys.argv[1]).resolve()
runtime=Path(sys.argv[2]).resolve()
guide=src/'NexCRM-Guide.pdf'
assert guide.is_file()
bundle='NexCRM-1.3'
root=dest/bundle
root.mkdir(parents=True,exist_ok=True)
def copy(file,name):
    to=root/name
    to.parent.mkdir(parents=True,exist_ok=True)
    if file.suffix in ('.sh','.cmd','.command'):
        sep='\r\n' if file.suffix=='.cmd' else '\n'
        to.write_text(file.read_text(encoding='utf-8'),encoding='utf-8',newline=sep)
    else:copyfile(file,to)
    return to
expected=[]
def add(file,name):expected.append(copy(file,name))
for folder,ext in [('lib',('.js',)),('ui',('.css','.jsx')),('tests',('.mjs',)),('windows',('.cs','.md','.cmd','.ico','.mjs','.py','.txt')),('dist',('.html','.css','.js','.png','.webmanifest')),('public',('.html','.js','.png','.webmanifest'))]:
    for file in (src/folder).rglob('*'):
        if file.suffix in ext and file.is_file():add(file,Path('app')/file.relative_to(src))
for f in ('App.jsx','main.jsx','index.html','style.css','start.cmd','server.mjs','storage.mjs','launch.mjs','team.mjs','protection.mjs','recovery.mjs','backup.mjs','make-demo.mjs','ollama.mjs','vite.config.mjs','package.json','package-lock.json','Caddyfile.example','Dockerfile','.dockerignore','compose.yaml','THIRD-PARTY-NOTICES.txt','LICENSE','README.md','ZOHO-WORKFLOWS.md','start-local.sh','build-site.mjs','verify-site.mjs','download.html','vercel.json','NexCRM-Guide.pdf'):
    add(src/f,'app/'+f)
for f in ('START-HERE.txt','Restore-backup.cmd','Start-team.cmd'):add(src/'windows'/f,f)
for f in ('Start-Mac.command','start-linux.sh'):add(src/'start-local.sh',f)
for f in ('NODE-LICENSE.txt','node.exe'):add(runtime/f,'runtime/'+f)
add(src/'demo.html','demo.html')
add(guide,guide.name)
copyfile(src/'demo.html',dest/'NexCRM-Preview.html')
exe=root/'Nex CRM.exe'
compiler=Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
run([compiler,'/nologo','/target:winexe','/optimize+','/platform:x64','/reference:System.Drawing.dll','/reference:System.Windows.Forms.dll','/win32icon:windows\\NexCRM.ico','/out:'+str(exe),'windows\\Launcher.cs'],cwd=src,check=True)
expected.append(exe)
archive=dest/(bundle+'.zip')
with ZipFile(archive,'w',compression=ZIP_DEFLATED,compresslevel=7) as z:
    for file in sorted(expected):
        name=file.relative_to(dest).as_posix()
        info=ZipInfo.from_file(file,name)
        info.create_system=3
        info.external_attr=(0o100755 if file.suffix in ('.command','.sh') else 0o100644)<<16
        z.writestr(info,file.read_bytes(),compress_type=ZIP_DEFLATED)
with ZipFile(archive) as z:
    assert z.testzip() is None and len(z.namelist())==len(set(z.namelist()))
    assert not any(x in n.lower() for n in z.namelist() for x in ('.sqlite','.env','.pem','.key','.dpapi','.nexbackup','.git/','node_modules'))
    assert b'\r' not in z.read(bundle+'/Start-Mac.command')
    print('ZIP verified',archive,archive.stat().st_size,'bytes in',len(z.namelist()),'files')
