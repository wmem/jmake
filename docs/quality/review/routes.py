"""Record eight concrete navigation exercises, with actual files and excerpts."""
import hashlib,json,math,pathlib,re,subprocess,sys
root=pathlib.Path(sys.argv[1]).resolve();dest=pathlib.Path(__file__).resolve().parent
rootdocs=['AGENTS.md','docs/agent/routes.md']
def pkg(name):return ['AGENTS.md','packages/'+name+'/AGENTS.md','packages/'+name+'/docs/agent/routes.md']
tasks=[
 ('Core Target/Rule registration, graph and JSON results',rootdocs+['docs/reference/core.md'], [('src/core/types.ts','interface Rule'),('src/core/types.ts','interface TargetSpec'),('src/core/types.ts','interface CommandResult'),('src/core/registry.ts','target:(n,spec)'),('src/core/registry.ts','async resolve(instances:'),('src/core/graph.ts','export async function prepareGraph'),('src/cli.ts','const encoded=JSON.stringify')],[('tests/graph/graph.test.mjs','missing multi-output blocks consumer'),('tests/acceptance/json-result.test.mjs','JSON结果拒绝顶层')]),
 ('C parameter merge and language flags participate in ABI',rootdocs+['docs/reference/c.md'],[('src/modules/c/toolchain.ts','interface GccOptions'),('src/modules/c/options.ts','export function merge'),('src/modules/c/index.ts','const languageFlags=')],[('tests/acceptance/p2-review.test.mjs','Profile replace retains mandatory'),('tests/acceptance/p2-review.test.mjs','toolchain language flags participate')]),
 ('SPM maintenance shares install lock',rootdocs+['docs/reference/spm.md'],[('src/modules/spm/index.ts','interface Options'),('src/modules/spm/index.ts','return withProjectLock')],[('tests/acceptance/p3-review.test.mjs','maintenance clean coordinates')]),
 ('DTC debug data precedes metadata names',rootdocs+['docs/reference/dtc.md'],[('src/modules/dtc/types.ts','interface DTCConfig'),('src/modules/dtc/generator.ts','metadata:false')],[('tests/acceptance/p4-review.test.mjs','both debug files retain')]),
 ('Firmware wire layout and golden CRC',pkg('jmake-firmware'),[('packages/jmake-firmware/src/format.js','export function encodeHeader'),('packages/jmake-firmware/src/images.js','export function fillRunImage')],[('packages/jmake-firmware/tests/protocol.test.mjs','header layouts, CRC streaming')]),
 ('pyOCD current operation and PASS receipt',pkg('jmake-pyocd'),[('packages/jmake-pyocd/dist/index.js','answer.request_id!==requestId')],[('packages/jmake-pyocd/tests/api.test.mjs','worker凭据同时校验')]),
 ('Console port lock and process recovery',pkg('jmake-console'),[('packages/jmake-console/src/index.js','export'),('packages/jmake-console/native/terminal.py','flock')],[('packages/jmake-console/tests/test_console.py','def test_05_port_lock_rejects')]),
 ('CTest current-request and after failure receipt gate',pkg('jmake-ctest'),[('packages/jmake-ctest/src/jmake/provider.ts','export async function receiptFor')],[('packages/jmake-ctest/test/jmake-provider.test.js','after failure')]),
]
result={'scope':'Eight concrete tasks; documentation hops stop when current API/source and exact test files are located. Source/test excerpts are recorded separately, not charged as full-file reads. Optional deeper behavior pages are not claimed unnecessary for implementation.','unit':'Unicode code points','roughTokenFormula':'ceil(chars/3), illustrative estimate only; not tokenizer or observed model usage','rootRef':subprocess.check_output(['git','-C',str(root),'rev-parse','HEAD'],text=True).strip(),'rootStatus':subprocess.check_output(['git','-C',str(root),'status','--short'],text=True),'tasks':[]}
transcript=[]
def record(file,needle=None):
 text=(root/file).read_text();sha=hashlib.sha256(text.encode()).hexdigest();data={'path':file,'fileSha256':sha,'fileChars':len(text)}
 if needle is not None:
  lines=text.splitlines(keepends=True);match=next(i for i,line in enumerate(lines) if needle in line);a=max(0,match-2);b=min(len(lines),match+6);text=''.join(lines[a:b]);data.update(anchor=needle,startLine=a+1,endLine=b)
 data.update(readChars=len(text),roughTokens=math.ceil(len(text)/3));transcript.append('## '+file+((':'+str(data['startLine'])) if needle else '')+'\n\n```text\n'+text+'\n```\n');return data
for title,docs,sources,tests in tasks:
 transcript.append('# '+title+'\n');d=[record(file) for file in docs];s=[record(file,needle) for file,needle in sources];t=[record(file,needle) for file,needle in tests];hops=len(d)-1;assert hops<=2
 result['tasks'].append({'task':title,'status':'PASS','documentHops':hops,'documents':d,'sourceExcerpts':s,'testExcerpts':t,'documentChars':sum(x['readChars'] for x in d),'excerptChars':sum(x['readChars'] for x in s+t)})
base=json.loads((dest/'baseline-metrics.json').read_text());result['comparison']={'oldFixedEntryBundleChars':base['oldEntryComparison']['chars'],'oldFixedEntryBundleRoughTokens':base['oldEntryComparison']['roughTokens'],'oldScopeTrackedTextChars':base['total']['chars'],'caveat':'Static volume comparators only. Old workflow was not observed to require a full repository read; no speed or actual-token saving claim.'}
(dest/'routes-read.txt').write_text('\n'.join(transcript));(dest/'routes-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps([{k:t[k] for k in ['task','status','documentHops','documentChars','excerptChars']} for t in result['tasks']],ensure_ascii=False,indent=2))
