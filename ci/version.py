"""Resolve one release number before fan-out. Never push generated commits to main."""
from pathlib import Path
import json
import os
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent


def parse(value):
    if not re.fullmatch(r'(?:0|[1-9]\d{0,3})\.(?:0|[1-9]\d{0,2})\.(?:0|[1-9]\d{0,2})', value):
        raise ValueError('Expected X.Y.Z with minor and patch below 1000')
    parts = tuple(map(int, value.split('.')))
    if not 1 <= parts[0] <= 2099:
        raise ValueError('Version outside Android versionCode range')
    return parts


def resolve(floor, latest):
    base = parse(floor)
    if not latest.startswith('v'):
        raise ValueError('Stable release must have a vX.Y.Z tag')
    a, b, c = parse(latest[1:])
    if base > (a, b, c):
        return floor
    c += 1
    b += c // 1000
    version = f'{a+b//1000}.{b%1000}.{c%1000}'
    parse(version)
    return version


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, encoding='utf-8').strip()


def plan(tag):
    version = resolve((ROOT/'VERSION').read_text().strip(), tag)
    last = git('rev-parse', tag+'^{commit}')
    sha = git('rev-parse', 'HEAD')
    subprocess.run(['git', 'merge-base', '--is-ancestor', last, sha], cwd=ROOT, check=True)
    subjects = git('log', '--no-merges', '--pretty=%h %s', f'{last}..{sha}')
    changes = '\n'.join('- '+s.replace('@', '@\u200b')[:300] for s in subjects.splitlines())
    summary = (ROOT/'CHANGELOG.md').read_text('utf-8')
    section = re.search(r'^## '+re.escape(version)+r'\b.*?(?=^## |\Z)', summary, re.M | re.S)
    repo = 'https://github.com/'+os.environ['GITHUB_REPOSITORY']
    run = os.environ['GITHUB_RUN_ID']
    notes = (f'# Ridgefold {version}\n\n'
             f'[下载和升级说明]({repo}/blob/{sha}/docs/DELIVERY.md) · '
             f'[构建与测试]({repo}/actions/runs/{run})\n\n'
             'Windows 为便携版，Android 为签名 APK。iOS Simulator 仅供 Mac 模拟器，iPhone 请使用 Safari 网页入口。升级自建主机前请先备份。\n\n'
             + (section.group(0).strip()+'\n\n' if section else '')
             + f'### 自 {tag} 以来的提交\n\n{changes[:50000]}\n\n[完整对比]({repo}/compare/{tag}...{sha})\n')
    Path('NOTES.md').write_text(notes, encoding='utf-8')
    with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as out:
        print(f'version={version}\nprevious={tag}\nchanged={str(last != sha).lower()}', file=out)


def stamp(version, commit):
    a,b,c = parse(version)
    build = a*1000000 + b*1000 + c
    if not re.fullmatch(r'[0-9a-f]{40}|source', commit):
        raise ValueError('Invalid source revision')
    def replace(file, pattern, new, count=1):
        p = ROOT/file
        text,n = re.subn(pattern, lambda _: new, p.read_text('utf-8'))
        if n != count:
            raise ValueError(f'{file}: unexpected version layout for {pattern}')
        p.write_text(text, encoding='utf-8')
    (ROOT/'VERSION').write_text(version+'\n', encoding='utf-8')
    meta = dict(version=version, build=build, commit=commit)
    (ROOT/'public/version.json').write_text(json.dumps(meta)+'\n', encoding='utf-8')
    replace('public/index.html', r'<meta name="ridgefold-version" content="[^"]+">', f'<meta name="ridgefold-version" content="{version}">')
    replace('android/app/build.gradle', r"versionName '[0-9.]+'", f"versionName '{version}'")
    replace('android/app/build.gradle', r'versionCode \d+', f'versionCode {build}')
    ios = 'ios/Ridgefold.xcodeproj/project.pbxproj'
    replace(ios, r'MARKETING_VERSION = [0-9.]+;', f'MARKETING_VERSION = {version};', 2)
    replace(ios, r'CURRENT_PROJECT_VERSION = \d+;', f'CURRENT_PROJECT_VERSION = {build};', 2)
    replace('windows/使用说明.txt', r'Ridgefold [0-9.]+ ·', f'Ridgefold {version} ·')
    print('Stamped',meta)


if __name__ == '__main__':
    {'plan':plan, 'stamp':stamp}[sys.argv[1]](*sys.argv[2:])
