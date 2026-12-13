"""Inspect all artifacts, then publish one complete GitHub draft atomically."""
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import plistlib
import re
import subprocess
import sys
import zipfile
from version import parse

ARTIFACTS = {
    'Ridgefold-Android.apk', 'Ridgefold-Android-Source.zip',
    'Ridgefold-iOS-Simulator.zip', 'Ridgefold-iOS-Source.zip',
    'Ridgefold-Web.zip', 'Ridgefold-Web-Source.zip',
    'Ridgefold-Windows-x64.zip', 'Ridgefold-Server-Windows-x64.zip'
}
PRIVATE = re.compile(r'(?i)(?:\.sqlite(?:-.+)?|\.db(?:-.+)?|\.p8|\.p12|\.pem|\.pfx|\.jks|\.keystore|\.dpapi|\.mobileprovision|\.key|\.env(?:\..*)?|local\.properties|key\.properties)$')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def lint():
    files = subprocess.check_output(['git','ls-files','-z']).decode().split('\0')
    for name in filter(None,files):
        require(not PRIVATE.search(name) and not {'用户数据','联网设置'}.intersection(PurePosixPath(name).parts), name)
        if name.endswith(('.webmanifest','.json')):
            json.loads(Path(name).read_text('utf-8-sig'))
    for name in ['routes','catalog']:
        require(len(json.loads(Path('public',name+'.json').read_text('utf-8'))) >=
                (400 if name=='routes' else 2314), 'Data regression in '+name)
    print('Checked source file types, manifests and catalog sizes')


def inspect_zip(z):
    require(z.testzip() is None, 'Damaged ZIP')
    require(len(z.namelist()) == len(set(z.namelist())), 'Duplicate zip member')
    for member in z.infolist():
        p = PurePosixPath(member.filename)
        require(not p.is_absolute() and '..' not in p.parts and '\\' not in str(p)
                and not PRIVATE.search(p.name), 'Unsafe package entry: '+str(p))
        if {'联网设置','用户数据'}.intersection(p.parts):
            require(member.file_size == 0, 'Nonempty configuration or data directory')


def web(z, version, sha):
    info = json.loads(z.read('version.json'))
    require(info['version']==version and info['commit']==sha, 'Version mismatch')
    require(f'name="ridgefold-version" content="{version}"' in z.read('index.html').decode(), 'Old UI')
    for item in ('updates.js','gallery.js','catalog.json','routes.json'):
        require(z.getinfo(item).file_size > 0, item)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify(folder, version, sha):
    parse(version)
    require({p.name for p in folder.iterdir()} == ARTIFACTS, 'Incomplete or unexpected release assets')
    web_hash = digest(folder/'Ridgefold-Web.zip')
    for name in sorted(ARTIFACTS):
        with zipfile.ZipFile(folder/name) as z:
            inspect_zip(z)
            if name=='Ridgefold-Web.zip':
                web(z,version,sha)
            elif name.startswith(('Ridgefold-Server-','Ridgefold-Windows-')):
                root = 'Ridgefold-Server/' if 'Server-' in name else 'Ridgefold-Windows/'
                require(z.read(root+'VERSION').decode().strip()==version,'Wrong host version')
                require(hashlib.sha256(z.read(root+'服务程序/assets.zip')).hexdigest()==web_hash,'Different web build')
                for f in ('Trailpack.exe','StopService.exe','business.js'):
                    require(z.getinfo(root+'服务程序/'+f).file_size>0,f)
                if 'Server-' not in name:
                    for f in ('启动.cmd','关闭.cmd','打开 Ridgefold.cmd','deploy/update.ps1'):
                        require(z.getinfo(root+f).file_size>0,f)
            elif 'Simulator' in name:
                info=plistlib.loads(z.read('Ridgefold.app/Info.plist'))
                require(info['CFBundleShortVersionString']==version and 'iPhoneSimulator' in info['CFBundleSupportedPlatforms'], 'Wrong iOS build')
                require(z.getinfo('Ridgefold.app/Ridgefold').file_size>0, 'No iOS binary')
            elif name.endswith('.apk'):
                require(z.getinfo('classes.dex').file_size>0,'No Android binary')
            elif 'iOS-' in name:
                require(f'MARKETING_VERSION = {version};' in z.read('Ridgefold.xcodeproj/project.pbxproj').decode(),'Old iOS source')
            elif 'Android-' in name:
                require(f"versionName '{version}'" in z.read('app/build.gradle').decode(),'Old Android source')
            else:
                require(json.loads(z.read('public/version.json'))['commit']==sha,'Old web source')
    checks = ''.join(f'{digest(folder/n)}  {n}\n' for n in sorted(ARTIFACTS))
    (folder/'SHA256SUMS.txt').write_bytes(checks.encode())


def gh(*args, body=None):
    cmd = ['gh',*args]
    if body is not None:
        cmd.extend(['--input','-'])
    out = subprocess.check_output(cmd, input=None if body is None else json.dumps(body).encode())
    return json.loads(out) if out.strip() else None


def publish(version, previous):
    sha,repo = os.environ['GITHUB_SHA'],os.environ['GITHUB_REPOSITORY']
    require(os.environ['GITHUB_REF']=='refs/heads/main' and os.environ['GITHUB_EVENT_NAME'] in ('push','workflow_dispatch'), 'Not a main release')
    base = 'repos/'+repo
    folder=Path('packages')
    verify(folder,version,sha)
    tag='v'+version
    require(parse(previous.removeprefix('v')) < parse(version),'Refuse downgrade')
    def current():
        return (gh('api',base+'/commits/main')['sha']==sha and
                gh('api',base+'/releases/latest')['tag_name']==previous)
    if not current():
        print('Superseded by a newer main or stable release. Nothing published.')
        return
    # Draft names are unique. Only reuse a prior draft for this exact commit.
    releases=gh('api',base+'/releases?per_page=100')
    matching=[r for r in releases if r['tag_name']==tag]
    title='Ridgefold '+tag
    notes=Path('notes/NOTES.md').read_text('utf-8')
    if matching:
        draft=matching[0]
        require(draft['draft'] and draft['target_commitish']==sha and draft['name']==title,'Version already reserved')
    else:
        draft=gh('api',base+'/releases',body=dict(name=title,tag_name=tag,target_commitish=sha,
                                                  body=notes,draft=True,prerelease=False))
    url=base+'/releases/'+str(draft['id'])
    assets=sorted(folder.iterdir())
    subprocess.run(['gh','release','upload',tag,*map(str,assets),'--clobber'], check=True)
    uploaded=gh('api',url)['assets']
    expected={p.name:'sha256:'+digest(p) for p in assets}
    require(len(uploaded)==len(expected) and
            {a['name']:a.get('digest') for a in uploaded if a['state']=='uploaded'}==expected,'Upload verification failed')
    require(current(),'New main arrived while uploading, keeping this draft private')
    release=gh('api','-X','PATCH',url,body=dict(draft=False,prerelease=False,make_latest='true'))
    require(gh('api',base+'/releases/latest')['id']==release['id'],'Latest release mismatch')
    print(release['html_url'])


if __name__=='__main__':
    {'lint':lint,'publish':publish}[sys.argv[1]](*sys.argv[2:])
