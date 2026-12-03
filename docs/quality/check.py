#!/usr/bin/env python3
"""Offline document links and JS/Shell syntax; never execute example commands."""
import argparse, json, os, re, subprocess, tempfile
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser(description='检查当前文档链接、路由路径和 JS/Shell 示例语法，不执行示例')
parser.add_argument('--workspace', action='store_true', help='显式检查相邻五仓，默认只检查 Core')
options = parser.parse_args()
REPOS = [ROOT] + ([ROOT.parent / ('jmake-' + n) for n in ('ctest', 'firmware', 'pyocd', 'console')] if options.workspace else [])
CACHE = ROOT / '.cache/docs-quality'
CACHE.mkdir(parents=True, exist_ok=True)
errors, checked, snippets, route_paths = [], 0, [], 0
for repo in REPOS:
    tracked = subprocess.check_output(['git', '-C', str(repo), 'ls-files', '--cached', '--others', '--exclude-standard'], text=True).splitlines()
    for name in sorted(set(tracked)):
        current = name in ('README.md', 'docs/index.mdoc', 'docs/quality/README.md') or name.startswith(('docs/guide/', 'docs/reference/', 'docs/spec/', 'docs/usage/', 'docs/agent/'))
        if not current or not re.search(r'\.md(?:oc)?$', name):
            continue
        file = repo / name
        if not file.is_file():
            continue
        text = file.read_text()
        if name == 'README.md':
            package = json.loads((repo / 'package.json').read_text())
            version = package['version']
            for declared in re.findall(re.escape(package['name']) + r'@(\d+\.\d+\.\d+(?:-[\w.]+)?)', text):
                if declared != version:
                    errors.append({'file': os.path.relpath(file, ROOT), 'error': 'README 安装版本与 package.json 不一致', 'declared': declared, 'version': version})
        if name == 'docs/agent/routes.md':
            for target in re.findall(r'`((?:(?:src|assets|native|runtime|dist|test|tests|scripts|licenses)/|\.\./jmake[^/`]*/)[^`]+)`', text):
                if any(char in target for char in '{}*'):
                    continue
                if target.startswith('../') and not options.workspace:
                    continue  # 单仓验证不要求其它源码仓存在。
                route_paths += 1
                if not (repo / target).exists():
                    errors.append({'file': os.path.relpath(file, ROOT), 'path': target, 'error': 'missing route path'})
        # Ignore literal examples when checking prose links; code is not navigation.
        prose = re.sub(r'^```[^\n]*\n.*?^```[^\n]*$', '', text, flags=re.M | re.S)
        for match in re.finditer(r'(?<!!)\[[^\]\n]+\]\(([^)\n]+)\)', prose):
            dest = match.group(1).split(' "', 1)[0].strip('<>')
            if re.match(r'[a-zA-Z][\w+.-]*:', dest) or dest.startswith('#'):
                continue
            target = unquote(dest.split('#', 1)[0])
            if not target:
                continue
            checked += 1
            if not (file.parent / target).exists():
                errors.append({'file': os.path.relpath(file, ROOT), 'link': dest, 'error': 'missing file'})
        # 签名摘要和历史反例不当作完整 JS/Shell 示例；不执行任何示例。
        if not (name == 'README.md' or name.startswith(('docs/guide/', 'docs/reference/', 'docs/usage/'))):
            continue
        for index, match in enumerate(re.finditer(r'^```(\w+)[^\n]*\n(.*?)^```', text, re.M | re.S), 1):
            language, code = match.groups()
            if language not in ('js', 'javascript', 'mjs', 'sh', 'shell', 'bash'):
                continue
            suffix = '.mjs' if language in ('js', 'javascript', 'mjs') else '.sh'
            with tempfile.NamedTemporaryFile(suffix=suffix, mode='w', dir=CACHE) as tmp:
                tmp.write(code); tmp.flush()
                command = ['node', '--check', tmp.name] if suffix == '.mjs' else ['bash', '-n', tmp.name]
                result = subprocess.run(command, text=True, capture_output=True)
            item = {'file': os.path.relpath(file, ROOT), 'fence': index, 'language': language, 'exitCode': result.returncode}
            snippets.append(item)
            if result.returncode:
                errors.append({**item, 'error': result.stderr.strip()})
result = {'status': 'PASS' if not errors else 'FAIL', 'projects': len(REPOS), 'links': checked, 'routePaths': route_paths, 'syntaxSnippets': len(snippets), 'snippets': snippets, 'errors': errors}
(CACHE / 'links-syntax.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({k: v for k, v in result.items() if k != 'snippets'}, ensure_ascii=False, indent=2))
raise SystemExit(bool(errors))
