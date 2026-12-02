#!/usr/bin/env python3
"""Independent, narrow reader checks of current Guide against sealed binaries."""
from pathlib import Path
import hashlib,json,os,re,shutil,subprocess,tempfile,time

root=Path(__file__).resolve().parents[3]
out=Path(__file__).resolve().parent
area=Path(tempfile.mkdtemp(prefix='jmake-cross-guide-'))
release=root/'release/final'
prefix=area/'cli'
env=dict(os.environ)
env.pop('NODE_PATH',None)
env.update(npm_config_cache=str(area/'npm-cache'),NPM_CONFIG_USERCONFIG=str(area/'user.npmrc'),NPM_CONFIG_GLOBALCONFIG=str(area/'global.npmrc'))
(area/'user.npmrc').write_text('');(area/'global.npmrc').write_text('')
env['PATH']=str(prefix/'bin')+os.pathsep+env['PATH']
records=[]
def run(argv,name,cwd=area,expected=0):
 start=time.time();p=subprocess.run(argv,cwd=cwd,env=env,capture_output=True,text=True)
 (out/(name+'.stdout')).write_text(p.stdout);(out/(name+'.stderr')).write_text(p.stderr)
 records.append({'argv':argv,'cwd':str(cwd),'exitCode':p.returncode,'expected':expected,'seconds':round(time.time()-start,3),'stdout':name+'.stdout','stderr':name+'.stderr'})
 (out/'commands.json').write_text(json.dumps(records,indent=2)+'\n')
 print(name,p.returncode,flush=True)
 assert p.returncode==expected,(name,p.returncode,p.stderr[-3000:])
 return p.stdout
def save(p,text):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(text)
def js(page,n=0):return re.findall(r'```(?:javascript|js)\n([\s\S]*?)```',pages[page])[n]
def c(page,n=0):return re.findall(r'```c\n([\s\S]*?)```',pages[page])[n]

pages={}
snapshot=out/'guide-snapshot';snapshot.mkdir(exist_ok=True)
for p in sorted((root/'docs/guide').iterdir()):
 if p.suffix in ['.md','.mdoc']:
  pages[p.name]=p.read_text();shutil.copyfile(p,snapshot/(p.name+'.txt'))
(out/'environment.json').write_text(json.dumps({'sourceRoot':str(root),'sourceHead':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'consumerRoot':str(area),'prefix':str(prefix),'release':str(release),'PATH':env['PATH'],'cache':env['npm_config_cache'],'userConfig':env['NPM_CONFIG_USERCONFIG'],'globalConfig':env['NPM_CONFIG_GLOBALCONFIG'],'NODE_PATH':'unset','guideSHA256':{k:hashlib.sha256(v.encode()).hexdigest() for k,v in pages.items()},'scope':'safe local consumers only; no guest/device/editor install/full suite/release generation'},indent=2)+'\n')
for tool in ['node','npm','ninja','gcc']:run([tool,'--version'],'version-'+tool)
run(['npm','install','--global','--prefix',str(prefix),'--cache',env['npm_config_cache'],str(release/'jmake-0.1.0-dev.2.tgz')],'install-cli')
installed=Path(run(['npm','root','--global','--prefix',str(prefix)],'installed-core').strip())/'jmake'
hello=area/'hello';shutil.copytree(installed/'examples/hello',hello)
run(['jmake','install'],'hello-install',hello)
run(['jmake','build','--list','--json'],'hello-list',hello)
run(['jmake','build','hello','--plan','--json'],'hello-plan',hello)
run(['jmake','build','hello','-j','2'],'hello-build',hello)
assert run([str(hello/'build/hello/base/hello')],'hello-execute',hello).strip()=='hello'
# Complete Task/Hook configuration copied verbatim from requests.md.
save(hello/'jmake.js',js('requests.md'))
query=run(['jmake','build','hello:debug','--plan','--json'],'task-plan',hello)
assert all(x not in query+(out/'task-plan.stderr').read_text() for x in ['开始构建请求','hello 实例成功','工程构建成功'])
ok=run(['jmake','check-debug'],'task-run',hello)
combined=ok+(out/'task-run.stderr').read_text()
assert all(x in combined for x in ['开始构建请求','hello 实例成功','工程构建成功','hello'])
run(['jmake','check-debug'],'task-noop',hello)
bad=js('requests.md').replace('ctx.log("hello 实例成功")','throw new Error("CROSS_GUIDE_AFTER_FAILURE")')
save(hello/'jmake.js',bad)
run(['jmake','check-debug'],'task-after-failure',hello,1)
failure=(out/'task-after-failure.stdout').read_text()+(out/'task-after-failure.stderr').read_text()
assert not re.search(r'^hello$',failure,re.M)
save(out/'after-failure-observation.json',json.dumps({'exitCode':1,'consumerRan':False,'originalCauseInCliOutput':'CROSS_GUIDE_AFTER_FAILURE' in failure,'scope':'extra diagnostic observation on sealed Core, not a new product requirement'},indent=2)+'\n')
save(hello/'jmake.js',js('requests.md'))
# Complete generated-header Rules copied from targets-rules.md.
sdk=area/'sdk';sdk.mkdir();save(sdk/'version.txt','7\n');save(sdk/'scripts/write-header.mjs',js('targets-rules.md',1));save(sdk/'jmake.js',js('targets-rules.md',2))
run(['jmake','build','sdk','-j','2'],'sdk-build',sdk)
assert (sdk/'build/sdk/base/version.h').read_text()=='#define SDK_VERSION 7\n'
save(sdk/'version.txt','bad\n');run(['jmake','build','sdk','-j','2'],'sdk-invalid-input',sdk,1)
save(sdk/'version.txt','8\n');run(['jmake','build','sdk','-j','2'],'sdk-recovery',sdk)
assert (sdk/'build/sdk/base/version.h').read_text()=='#define SDK_VERSION 8\n'
# The copied DTC Guide project and actual query/build outputs.
generated=area/'generated';shutil.copytree(installed/'examples/generated',generated)
run(['jmake','install'],'dtc-install',generated)
assert '48000000' in run(['jmake','dtc','--query','board.clock','--json'],'dtc-query',generated)
run(['jmake','build','hello','hdl','-j','2'],'dtc-build',generated)
assert run([str(generated/'build/hello/base/hello')],'dtc-execute',generated).strip()=='clock=48000000'
assert 'localparam int CLOCK_HZ = 48000000' in (generated/'build/generated/board.sv').read_text()
# Supplemental public-API check: the Guide names all four tags; test their output.
tags=area/'tags';tags.mkdir()
save(tags/'jmake.js',"export default async ({use,task})=>{const {render}=await use('@jmake/dtc');task('tags',()=>({text:render('{{ value }}|{* value *}|{% for(const n of [1,2]) { %}{{ n }}{% } %}|{# hidden #}',{value:'<&'})}));};\n")
tag=json.loads(run(['jmake','tags','--json'],'dtc-four-tags',tags));assert tag['text']=='&lt;&amp;|<&|12|',tag
# Supplemental explicit inputs: dynamic filesystem input is not an ESM dependency.
save(generated/'clock.txt','49000000\n')
save(generated/'board.mjs',"import {readFileSync} from 'node:fs';dtc_include('./defaults.mjs');dtc_update('board',{clock:Number(readFileSync(new URL('./clock.txt',import.meta.url),'utf8'))});\n")
config=(generated/'jmake.js').read_text().replace("data: 'board.mjs',","data: 'board.mjs', inputs: ['clock.txt'],")
save(generated/'jmake.js',config)
plan=run(['jmake','dtc','--plan','--json'],'dtc-inputs-plan',generated);assert 'clock.txt' in plan
run(['jmake','build','hello','hdl','-j','2'],'dtc-inputs-build',generated)
# The shipped demo also checks that the clock remains its original 48000000.
# New output 49000000 is correct, and that intentional demo self-check exits 1.
assert run([str(generated/'build/hello/base/hello')],'dtc-inputs-execute',generated,1).strip()=='clock=49000000'
# Local module declaration from dependencies.md; help cannot generate a package.
modules=area/'modules';(modules/'tools').mkdir(parents=True);shutil.copyfile(release/'jmake-firmware-0.1.0-dev.1.tgz',modules/'tools/jmake-firmware-0.1.0-dev.1.tgz');save(modules/'jmake.js',js('dependencies.md'))
run(['jmake','install','--list'],'module-list',modules);run(['jmake','install'],'module-install',modules);run(['jmake','firmware','--help'],'module-help',modules);assert not (modules/'build').exists()
# Actual local Git source and the second complete dependency config.
origin=area/'local-hal';save(origin/'include/version.h','#define HAL_VERSION 1\n')
run(['git','init','--initial-branch=main'],'spm-origin-init',origin);run(['git','add','include/version.h'],'spm-origin-add',origin)
run(['git','-c','user.name=Docs','-c','user.email=docs@example.invalid','commit','-m','Initial local dependency'],'spm-origin-commit',origin)
env['DOCS_HAL_ORIGIN']=str(origin)
source=area/'source-deps';source.mkdir();save(source/'jmake.js',js('dependencies.md',2))
run(['jmake','install'],'spm-install',source)
assert (source/'deps/hal/include/version.h').read_text()=='#define HAL_VERSION 1\n'
assert (source/'.jmake/spm/lock.json').exists()
assert run(['git','rev-parse','HEAD'],'spm-clone-head',source/'deps/hal').strip()==run(['git','rev-parse','HEAD'],'spm-origin-head',origin).strip()
# Root Guide complete CTest config, no changes to source/receipt rules.
ctest=area/'ctest';(ctest/'tools').mkdir(parents=True);shutil.copyfile(release/'jmake-ctest-0.1.0.tgz',ctest/'tools/jmake-ctest-0.1.0.tgz')
save(ctest/'package.json','{"type":"module"}\n');save(ctest/'jmake.js',js('ctest.md'));save(ctest/'math_test.c',c('ctest.md'))
run(['jmake','install'],'ctest-install',ctest);run(['jmake','ctest','--list','--json'],'ctest-list',ctest);run(['jmake','ctest','--plan','--json'],'ctest-plan',ctest);assert not (ctest/'build').exists()
result=json.loads(run(['jmake','ctest','math','--reporter','json','--reporter','junit','--reporter','html','--json'],'ctest-native',ctest))
summary=json.loads(Path(result['summaryPath']).read_text());assert summary['counts']['cases']['pass']==1
receipt_path=Path(result['resultDir'])/'math/receipt-nativeCompile-math.json';receipt=json.loads(receipt_path.read_text())
assert all(receipt[k]=='success' for k in ['requestStatus','files','lifecycle'])
save(out/'ctest-receipt.json',json.dumps(receipt,indent=2)+'\n');save(out/'ctest-summary.json',json.dumps(summary,indent=2)+'\n')
save(ctest/'math_test.c',c('ctest.md').replace('CAUTEST_EXPECT_EQ_INT(4,','CAUTEST_EXPECT_EQ_INT(5,'))
run(['jmake','ctest','math','--json'],'ctest-assertion-failure',ctest,1)
save(out/'result.json',json.dumps({'status':'PASS','commands':len(records),'consumer':str(area),'scope':'Guide start/Rules/Task-Hook/local module/local SPM/DTC/CTest only; no devices, guest, GUI install, bundle recovery, full tests or release writes','ctestCasePass':1,'currentReceipt':receipt['requestId']},indent=2)+'\n')
