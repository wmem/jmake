"""Read-only Git scope audit against the five baseline repository heads."""
import hashlib,json,pathlib,subprocess,sys
root=pathlib.Path(sys.argv[1]);dest=pathlib.Path(__file__).resolve().parent
b=json.loads((root/'.cache/docs-quality/baseline.json').read_text());result={'repositories':[],'errors':[]}
for item in b['repositories']:
 repo=root/item['path'];ref=item['head'];head=subprocess.check_output(['git','-C',str(repo),'rev-parse','HEAD'],text=True).strip()
 changed=subprocess.check_output(['git','-C',str(repo),'diff','--name-only',ref],text=True).splitlines()
 untracked=subprocess.check_output(['git','-C',str(repo),'ls-files','--others','--exclude-standard'],text=True).splitlines()
 record={'repo':item['path'],'baseline':ref,'head':head,'changed':changed,'untracked':untracked};result['repositories'].append(record)
 for file in set(changed+untracked):
  allowed=file.startswith(('docs/','.edoc-build/')) or file.endswith(('.md','.mdoc')) or file=='AGENTS.md'
  if not allowed:result['errors'].append({'repo':item['path'],'file':file})
result['status']='FAIL' if result['errors'] else 'PASS'
(dest/'scope-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
guard={key:b[key] for key in ['release','protected']};guard['repositories']=[{'path':x['path'],'head':x['head']} for x in b['repositories']]
(dest/'baseline-protection.json').write_text(json.dumps(guard,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'status':result['status'],'repositories':[{k:v for k,v in r.items() if k not in ['changed','untracked']} for r in result['repositories']],'errors':result['errors']},indent=2))
if result['errors']:sys.exit(1)
