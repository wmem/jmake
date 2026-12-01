#!/usr/bin/env python3
"""Build current, explicitly unofficial previews without touching signed snapshots."""
import json, subprocess
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache/docs-quality/edoc'
CACHE.mkdir(parents=True, exist_ok=True)
repos = [('jmake', ROOT)] + [('jmake-' + n, ROOT / 'packages' / ('jmake-' + n)) for n in ('ctest','firmware','pyocd','console')]
records = []
for name, repo in repos:
    for action, args in [('validate',['--format','json']), ('outline',['--depth','2']), ('build',[])]:
        command = ['edoc', action] + args
        result = subprocess.run(command, cwd=repo, text=True, capture_output=True)
        (CACHE / (name + '-' + action + ('.json' if action == 'validate' else '.log'))).write_text(result.stdout + (result.stderr if result.stderr else ''))
        if action == 'build':
            status = repo / '.edoc-build/build-status.json'
            if status.is_file():
                status.unlink()
                try: status.parent.rmdir()
                except OSError: pass
        records.append({'project': name, 'command': command, 'exitCode': result.returncode})
        print(name, action, result.returncode, flush=True)
        if result.returncode:
            print(result.stdout[-6000:], result.stderr[-3000:])
            (CACHE / 'commands.json').write_text(json.dumps(records, indent=2) + '\n')
            raise SystemExit(result.returncode)
(CACHE / 'commands.json').write_text(json.dumps(records, indent=2) + '\n')
