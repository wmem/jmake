#!/usr/bin/env python3
"""Compare document text only, excluding HTML and raw audit transcripts."""
import json, subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
baseline=ROOT/'.cache/docs-quality/baseline.json'
if not baseline.is_file(): baseline=ROOT/'docs/quality/review/baseline-protection.json'
base=json.loads(baseline.read_text())
records=[]
for before in base['repositories']:
    repo=ROOT/before['path']
    names=subprocess.check_output(['git','-C',str(repo),'ls-files','--cached','--others','--exclude-standard'],text=True).splitlines()
    names=sorted(set(n for n in names if (n in ['README.md','AGENTS.md'] or n.startswith('docs/')) and not n.startswith('docs/quality/') and n.endswith(('.md','.mdoc')) and (repo/n).is_file()))
    files=[{'path':n,'bytes':(repo/n).stat().st_size,'chars':len((repo/n).read_text())} for n in names]
    current={'files':len(files),'bytes':sum(f['bytes'] for f in files),'chars':sum(f['chars'] for f in files)}
    records.append({'repository':before['path'],'baselineRef':before['head'],'scope':'README/AGENTS and docs/**/*.md|mdoc, each repository independently; excludes docs/quality audit reports, HTML, JSON, scripts and raw .txt audit copies; preserved history is counted','before':{'files':len(before['documents']),'bytes':before['bytes'],'chars':before['chars']},'after':current,'files':files})
result={'unit':'bytes and Unicode code points; not measured model tokens','repositories':records}
(ROOT/'docs/quality/main/metrics.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
for item in records:print(item['repository'],item['before'],'->',item['after'])
