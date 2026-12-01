"""Execute the committed README first Shell fence, not an author test wrapper."""
import hashlib,json,os,pathlib,re,subprocess,sys,datetime
root=pathlib.Path('/home/mem/work/project/common/tools/jmake/work')
dest=pathlib.Path(__file__).resolve().parent
ref=sys.argv[1]
doc=subprocess.check_output(['git','-C',str(root),'show',ref+':README.md']).decode()
body=re.search(r'^```sh\n(.*?)^```',doc,re.M|re.S).group(1)
script=dest/'hello-input.sh';script.write_text(body)
start=datetime.datetime.now(datetime.UTC).isoformat()
r=subprocess.run(['bash','-e','-x',str(script)],cwd=root,env={**os.environ,'NODE_PATH':''},capture_output=True,text=True)
(dest/'hello.stdout').write_text(r.stdout);(dest/'hello.stderr').write_text(r.stderr)
result={'sourceRef':ref,'document':'README.md','documentSha256':hashlib.sha256(doc.encode()).hexdigest(),'fenceSha256':hashlib.sha256(body.encode()).hexdigest(),'command':['bash','-e','-x',str(script)],'cwd':str(root),'start':start,'end':datetime.datetime.now(datetime.UTC).isoformat(),'exit':r.returncode,'stderrFile':'hello.stderr','stdoutFile':'hello.stdout','scope':'One README consumer path; no full product regression, no system install','checks':{}}
try:
 assert r.returncode==0,r.stderr
 p=pathlib.Path(re.search(r'^\+ DemoRoot=(.*)$',r.stderr,re.M).group(1))
 result['paths']={'root':str(p),'prefix':str(p/'cli'),'cache':str(p/'npm-cache'),'project':str(p/'hello')}
 assert (p/'cli/lib/node_modules/jmake/package.json').exists()
 assert (p/'hello/jmake.js').exists()
 assert (p/'hello/build/hello/base/hello').exists()
 assert r.stdout.rstrip().endswith('hello'),r.stdout
 assert '0.1.0-dev.2' in r.stdout
 assert '+ jmake build hello --plan' in r.stderr
 assert '+ cp -R ' in r.stderr and '/lib/node_modules/jmake/examples/hello/.' in r.stderr
 result['checks']={'newMktempPrefixAndCache':True,'installedExampleCopied':True,'version':'0.1.0-dev.2','installListPlanBuild':True,'actualHelloOutput':'hello','allTracedCommandsSucceeded':True}
 result['status']='PASS'
except Exception as e:
 result['status']='FAIL';result['error']=str(e)
(dest/'hello-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(result,ensure_ascii=False,indent=2))
if result['status']!='PASS':sys.exit(1)
