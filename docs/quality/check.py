#!/usr/bin/env python3
"""Offline document links and JS/Shell syntax; never execute example commands."""
import json, os, re, subprocess, tempfile
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[2]
REPOS = [ROOT] + [ROOT / 'packages' / ('jmake-' + n) for n in ('ctest', 'firmware', 'pyocd', 'console')]
CACHE = ROOT / '.cache/docs-quality'
CACHE.mkdir(parents=True, exist_ok=True)
errors, checked, snippets = [], 0, []
for repo in REPOS:
    tracked = subprocess.check_output(['git', '-C', str(repo), 'ls-files', '--cached', '--others', '--exclude-standard'], text=True).splitlines()
    for name in sorted(set(tracked)):
        if not (name in ('README.md', 'AGENTS.md') or name.startswith('docs/')) or not re.search(r'\.md(?:oc)?$', name):
            continue
        file = repo / name
        if not file.is_file():
            continue
        text = file.read_text()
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
                errors.append({'file': str(file.relative_to(ROOT)), 'link': dest, 'error': 'missing file'})
        # Current reader examples only. Historical negative fixtures are not runnable tutorials.
        current = name == 'README.md' or name.startswith(('docs/guide/', 'docs/reference/', 'docs/usage/'))
        if not current:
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
            item = {'file': str(file.relative_to(ROOT)), 'fence': index, 'language': language, 'exitCode': result.returncode}
            snippets.append(item)
            if result.returncode:
                errors.append({**item, 'error': result.stderr.strip()})
result = {'status': 'PASS' if not errors else 'FAIL', 'links': checked, 'syntaxSnippets': len(snippets), 'snippets': snippets, 'errors': errors}
(CACHE / 'links-syntax.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({k: v for k, v in result.items() if k != 'snippets'}, ensure_ascii=False, indent=2))
raise SystemExit(bool(errors))
