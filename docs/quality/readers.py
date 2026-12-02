#!/usr/bin/env python3
"""Reproduce the two reader paths from current README fences in isolated directories."""
import argparse, hashlib, json, os, re, subprocess
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
p = argparse.ArgumentParser()
p.add_argument('task', choices=['hello','native'])
args = p.parse_args()
source = ROOT / ('docs/guide/start.md' if args.task == 'hello' else '../jmake-ctest/README.md')
text = source.read_text()
fences = re.findall(r'^```(\w+)[^\n]*\n(.*?)^```', text, re.M | re.S)
shell = [code for language, code in fences if language == 'sh']
if args.task == 'hello':
    body = shell[1] + "\n" + shell[2]
else:
    js = next(code for language, code in fences if language == 'js')
    c = next(code for language, code in fences if language == 'c')
    body = shell[0] + "\ncat > jmake.js <<'JMAKE_DOC_JS'\n" + js + 'JMAKE_DOC_JS\n' + "cat > math_test.c <<'JMAKE_DOC_C'\n" + c + 'JMAKE_DOC_C\n' + shell[1]
body = 'set -eu\n' + body + '\nprintf "DOC_ENV DemoRoot=%s\\nPATH=%s\\n" "$DemoRoot" "$PATH"\ncommand -v jmake\nnode --version\nnpm --version\n'
cache = ROOT / '.cache/docs-quality/readers'
cache.mkdir(parents=True, exist_ok=True)
script = cache / (args.task + '.sh')
script.write_text(body)
env = dict(os.environ, NODE_PATH='')
# Empty user/global npm configuration prevents personal registry settings entering the rehearsal.
for kind in ['user','global']:
    config = cache / (args.task + '-' + kind + '.npmrc'); config.write_text('')
    env['NPM_CONFIG_' + kind.upper() + 'CONFIG'] = str(config)
execution_root = ROOT if args.task == 'hello' else source.parent
result = subprocess.run(['bash','-x',str(script)], cwd=execution_root, env=env, text=True, capture_output=True)
(cache / (args.task + '.log')).write_text(result.stdout + result.stderr)
record = {'task':args.task, 'source':os.path.relpath(source, ROOT), 'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(), 'command':['bash','-x',str(script)], 'cwd':str(execution_root), 'exitCode':result.returncode, 'evidence':str(cache.relative_to(ROOT)), 'NODE_PATH':'', 'npmConfig':'isolated empty user/global; cache/prefix from tutorial'}
(cache / (args.task + '.json')).write_text(json.dumps(record, ensure_ascii=False, indent=2) + '\n')
print(json.dumps(record,ensure_ascii=False,indent=2))
raise SystemExit(result.returncode)
