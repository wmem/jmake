"""Execute the fixed package README setup/config/source/commands verbatim."""
import datetime,hashlib,json,os,pathlib,re,shlex,subprocess,sys
repo=pathlib.Path('/home/mem/work/project/common/tools/jmake/work/packages/jmake-ctest')
dest=pathlib.Path(__file__).resolve().parent/'native';dest.mkdir(exist_ok=True)
ref=sys.argv[1];doc=subprocess.check_output(['git','-C',str(repo),'show',ref+':README.md']).decode()
fences=re.findall(r'^```(\w+)\n(.*?)^```',doc,re.M|re.S)
setup=next(s for lang,s in fences if lang=='sh');js=next(s for lang,s in fences if lang=='js');c=next(s for lang,s in fences if lang=='c');commands=[s for lang,s in fences if lang=='sh'][1]
(dest/'setup.sh').write_text(setup);(dest/'jmake.js').write_text(js);(dest/'math_test.c').write_text(c);(dest/'commands.sh').write_text(commands)
records=[]
def run(label,args,cwd,env):
 start=datetime.datetime.now(datetime.UTC).isoformat();r=subprocess.run(args,cwd=cwd,env=env,capture_output=True,text=True)
 (dest/(label+'.stdout')).write_text(r.stdout);(dest/(label+'.stderr')).write_text(r.stderr)
 records.append({'label':label,'args':args,'cwd':str(cwd),'start':start,'end':datetime.datetime.now(datetime.UTC).isoformat(),'exit':r.returncode,'stdout':label+'.stdout','stderr':label+'.stderr'})
 assert r.returncode==0,r.stderr;return r.stdout
result={'documentRef':ref,'documentSha256':hashlib.sha256(doc.encode()).hexdigest(),'scope':'One current README Native consumer task; no UML/device or full product regression'}
try:
 selected=dest/'selected-environment.txt';body=setup+"\nprintf '%s\\n' \"$DemoRoot\" \"$JMAKE_CTEST_TGZ\" \"$PATH\" \"$npm_config_cache\" > "+shlex.quote(str(selected))+'\n'
 run('setup',['bash','-e','-x','-c',body],repo,{**os.environ,'NODE_PATH':''})
 demo,tgz,search,cache=selected.read_text().splitlines();project=pathlib.Path(demo)/'project';env={**os.environ,'NODE_PATH':'','PATH':search,'JMAKE_CTEST_TGZ':tgz,'npm_config_cache':cache};result['paths']={'root':demo,'project':str(project),'cache':cache,'plugin':tgz}
 (project/'jmake.js').write_text(js);(project/'math_test.c').write_text(c);result['queries']=[]
 for i,line in enumerate(commands.strip().splitlines()):
  text=run('command-'+str(i),['bash','-e','-x','-c',line],project,env)
  if '--list' in line or '--plan' in line:
   files=[str(p.relative_to(project)) for p in (project/'build').rglob('*') if p.is_file()] if (project/'build').exists() else []
   assert not files,files;result['queries'].append({'command':line,'buildFiles':files,'data':json.loads(text)})
  if 'ctest math ' in line:summary=json.loads(text)
 result['summary']=summary;actual=json.loads(pathlib.Path(summary['resultPath']).read_text());assert actual['status']=='SUCCESS'
 cases=[case for job in actual['jobs'] for group in job['groups'] for case in group['cases']];assert len(cases)==1 and cases[0]['status']=='PASS',cases
 receipt_path=next(a['path'] for a in actual['jobs'][0]['artifacts'] if a['kind']=='build-receipt');receipt=json.loads(pathlib.Path(receipt_path).read_text())
 for field in ['requestStatus','files','lifecycle']:assert receipt[field]=='success',receipt
 for name in ['result.json','junit.xml','report.html']:assert (pathlib.Path(summary['resultDir'])/name).exists()
 result.update(status='PASS',cases=cases,receipt=receipt,reportFiles=['result.json','junit.xml','report.html'])
 for source in pathlib.Path(summary['resultDir']).rglob('*'):
  if source.is_file() and source.stat().st_size<1500000:
   target=dest/'results'/source.relative_to(pathlib.Path(summary['resultDir']));target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(source.read_bytes())
except Exception as e:result.update(status='FAIL',error=str(e))
(dest/'commands.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n');(dest/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps(result,ensure_ascii=False,indent=2))
if result['status']!='PASS':sys.exit(1)
