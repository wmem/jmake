import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {access,chmod,mkdir,mkdtemp,readFile,readdir,rm,stat,symlink,utimes,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {prepareGraph,runGraph,recoverGraph,cleanGraph} from '../../dist/core/graph.js';
const repo=fileURLToPath(new URL('../../',import.meta.url));let preload;
const exists=async p=>access(p).then(()=>true,()=>false);
async function exec(argv,options={}) {return new Promise((resolve,reject)=>{const child=spawn(argv[0],argv.slice(1),{cwd:repo,stdio:['ignore','pipe','pipe'],...options});let stdout='',stderr='';child.stdout.on('data',c=>stdout+=c);child.stderr.on('data',c=>stderr+=c);child.once('error',reject);child.once('close',(code,signal)=>resolve({code,signal,stdout,stderr}));});}
before(async()=>{preload=path.join(await mkdtemp(path.join(tmpdir(),'jmake-preserve-fault-')),'fault.so');const result=await exec(['cc','-shared','-fPIC','-O2','-Wall','-Wextra','-Werror',path.join(repo,'tests/graph/preserve-fault.c'),'-ldl','-o',preload]);assert.equal(result.code,0,result.stderr);});
after(async()=>{if(preload)await rm(path.dirname(preload),{recursive:true,force:true});});
async function waitFor(fn){for(let i=0;i<1000;i++){if(await fn())return;await delay(5);}throw Error('wait timed out');}
function instance(p,key,outputs){return {key,name:key,profile:null,spec:{},config:{},paths:{projectDir:p,buildRoot:p+'/build'},dependencies:[],outputs,artifacts:{},metadata:{},resolved:true};}
function plan(p,rule,shared=false){const instances=[instance(p,'package:',['build/a','build/b'])];if(shared)instances.push(instance(p,'shared:',['build/a','build/b']));instances.push(instance(p,'good:',['build/good']));return {projectDir:p,buildRoot:p+'/build',rules:[rule,{inputs:['source'],outputs:['build/good'],command:['cp','source','build/good']}],instances,outputs:instances.flatMap(i=>i.outputs)};}
async function fixture(t){const p=await mkdtemp(path.join(tmpdir(),'jmake-preserve-'));t.after(()=>rm(p,{recursive:true,force:true}));await writeFile(p+'/source','stable');await writeFile(p+'/mode','ok');await writeFile(p+'/payload','original');await writeFile(p+'/writer.py',`import os,time\nfrom pathlib import Path\np=Path.cwd()\nwith open('attempts','a') as f: f.write('attempt\\n')\nmode=(p/'mode').read_text()\na=p/'build/a'; b=p/'build/b'\nif mode=='pause':\n a.write_text('torn-a'); b.write_text('torn-b'); (p/'writer').write_text(str(os.getpid())); (p/'started').touch(); time.sleep(30)\nif mode=='fail':\n a.write_text('torn-a'); b.write_text('torn-b'); raise SystemExit(7)\nif mode=='omit-first':\n a.unlink(missing_ok=True); b.write_text('new-b'); raise SystemExit(0)\nif mode=='omit-last':\n a.write_text('new-a'); b.unlink(missing_ok=True); raise SystemExit(0)\nvalue=(p/'payload').read_text()\na.write_text(value+'-a'); b.write_text(value+'-b')\nif mode=='bad-dep': (p/'build/edge.d').write_text('malformed')\n`);
 const rule={inputs:['writer.py'],outputs:['build/a','build/b'],command:['python3',p+'/writer.py'],preserveOnFailure:true};return {p,rule};}
async function run(p,rule,options={},shared=false){return runGraph(await prepareGraph(plan(p,rule,shared)),{jobs:2,...options});}
async function snapshot(p){return Promise.all(['a','b'].map(async name=>{const file=p+'/build/'+name;if(!await exists(file))return {absent:true};const s=await stat(file,{bigint:true});return {bytes:(await readFile(file)).toString('base64'),mtime:String(s.mtimeNs),mode:Number(s.mode&0o777n)};}));}
async function initial(p,rule){assert.equal((await run(p,rule)).status,'success');await chmod(p+'/build/a',0o640);await chmod(p+'/build/b',0o600);await utimes(p+'/build/a',1234567890,1234567890);await utimes(p+'/build/b',1234567891,1234567891);return snapshot(p);}
async function childRequest(p,rule,phase,mode='build') {await writeFile(p+'/plan.json',JSON.stringify(plan(p,rule)));const argv=[process.execPath,path.join(repo,'tests/graph/preserve-child.mjs'),p,mode];const env={...process.env,...(phase?{LD_PRELOAD:preload,JMAKE_FAULT_PHASE:phase,JMAKE_FAULT_MARKER:p+'/fault'}:{})};const child=spawn(argv[0],argv.slice(1),{cwd:repo,env,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',c=>stdout+=c);child.stderr.on('data',c=>stderr+=c);const closed=new Promise(resolve=>child.once('close',(code,signal)=>resolve({code,signal,stdout,stderr})));return {child,closed};}
async function parentOf(pid){return Number((await readFile('/proc/'+pid+'/stat','utf8')).split(') ')[1].split(' ')[1]);}

for(const mode of ['fail','omit-first','omit-last','bad-dep']) test('historical multi-output '+mode+' restores the old group, blocks its callback, and retries',async t=>{
 const {p,rule}=await fixture(t);const old=await initial(p,rule);const stable=String((await stat(p+'/build/good',{bigint:true})).mtimeNs);await writeFile(p+'/mode',mode);const current={...rule,always:true,...(mode==='bad-dep'?{depfile:'build/edge.d'}:{})};const ready=[];const failed=await run(p,current,{onInstanceReady:async key=>ready.push(key)});assert.equal(failed.status,'failed');assert.deepEqual(await snapshot(p),old);assert.deepEqual(ready,['good:']);assert.equal(failed.instances['package:'].lifecycle,'blocked');const pending=await readdir(p+'/build/.jmake/pending');assert.equal(pending.length,1);assert.equal(await exists(p+'/build/.jmake/backups/'+pending[0]+'/ready'),true);
 await writeFile(p+'/mode','ok');const recovered=await run(p,rule);assert.equal(recovered.status,'success');assert.equal(String((await stat(p+'/build/good',{bigint:true})).mtimeNs),stable);assert.equal((await readdir(p+'/build/.jmake/pending')).length,0);assert.equal((await readFile(p+'/build/.jmake/invalidated/'+pending[0],'utf8')).trim(),'1');
});

test('first failure restores recorded absence and explicit false retains default discard recovery',async t=>{
 const {p,rule}=await fixture(t);await writeFile(p+'/mode','fail');assert.equal((await run(p,rule)).status,'failed');assert.deepEqual(await snapshot(p),[{absent:true},{absent:true}]);await recoverGraph(p,'build');
 assert.equal((await run(p,{...rule,preserveOnFailure:false})).status,'failed');assert.equal(await readFile(p+'/build/a','utf8'),'torn-a');await recoverGraph(p,'build');assert.deepEqual(await snapshot(p),[{absent:true},{absent:true}]);
});

test('generation forces retry after restored future mtimes and refreshes a reused PreparedGraph',async t=>{
 const {p,rule}=await fixture(t);await initial(p,rule);for(const name of ['a','b'])await utimes(p+'/build/'+name,2200000000,2200000000);const old=await snapshot(p);await writeFile(p+'/mode','fail');assert.equal((await run(p,{...rule,always:true})).status,'failed');assert.deepEqual(await snapshot(p),old);await recoverGraph(p,'build');await writeFile(p+'/mode','ok');const graph=await prepareGraph(plan(p,rule));const before=(await readFile(p+'/attempts','utf8')).trim().split('\n').length;assert.equal((await runGraph(graph,{jobs:2})).status,'success');assert.equal((await readFile(p+'/attempts','utf8')).trim().split('\n').length,before+1);
 // Fail and retry through the exact same PreparedGraph object.
 const active=await prepareGraph(plan(p,{...rule,always:true}));await writeFile(p+'/mode','fail');assert.equal((await runGraph(active,{jobs:2})).status,'failed');await writeFile(p+'/mode','ok');assert.equal((await runGraph(active,{jobs:2})).status,'success');
});

for(const victim of ['node','ninja','runner','writer']) test('SIGKILL '+victim+' restores historical outputs before next scan',async t=>{
 const {p,rule}=await fixture(t);const old=await initial(p,rule),stable=String((await stat(p+'/build/good',{bigint:true})).mtimeNs);await writeFile(p+'/mode','pause');const {child,closed}=await childRequest(p,{...rule,always:true});await waitFor(()=>exists(p+'/started'));const writer=Number(await readFile(p+'/writer','utf8'));const runner=await parentOf(writer);let ninja=await parentOf(runner);while(!(await readFile('/proc/'+ninja+'/cmdline','utf8')).startsWith('ninja\0'))ninja=await parentOf(ninja);
 process.kill(victim==='node'?child.pid:victim==='writer'?writer:victim==='runner'?runner:ninja,'SIGKILL');const result=await closed;assert(result.code!==0||result.signal);await waitFor(async()=>!await exists('/proc/'+writer));await recoverGraph(p,'build');assert.deepEqual(await snapshot(p),old);await writeFile(p+'/mode','ok');assert.equal((await run(p,rule)).status,'success');assert.equal(String((await stat(p+'/build/good',{bigint:true})).mtimeNs),stable);
});

for(const phase of ['backup','ready']) test('interruption during '+phase+' preparation never starts a writer or removes the old group',async t=>{
 const {p,rule}=await fixture(t),old=await initial(p,rule);const before=await readFile(p+'/attempts','utf8');await writeFile(p+'/mode','pause');const {child,closed}=await childRequest(p,{...rule,always:true},phase);await waitFor(()=>exists(p+'/fault'));assert.deepEqual(await snapshot(p),old);assert.equal(await readFile(p+'/attempts','utf8'),before);child.kill('SIGKILL');await closed;await recoverGraph(p,'build');assert.deepEqual(await snapshot(p),old);await writeFile(p+'/mode','ok');assert.equal((await run(p,rule)).status,'success');
});

test('restoration can itself be interrupted twice and still converges using the complete backup',async t=>{
 const {p,rule}=await fixture(t),old=await initial(p,rule);await writeFile(p+'/mode','fail');let current=await childRequest(p,{...rule,always:true},'restore');await waitFor(()=>exists(p+'/fault'));assert.equal(await readFile(p+'/build/a','utf8'),'original-a');assert.equal(await readFile(p+'/build/b','utf8'),'torn-b');current.child.kill('SIGKILL');await current.closed;
 await rm(p+'/fault');current=await childRequest(p,rule,'restore','recover');await waitFor(()=>exists(p+'/fault'));current.child.kill('SIGKILL');await current.closed;await recoverGraph(p,'build');assert.deepEqual(await snapshot(p),old);assert.equal((await readdir(p+'/build/.jmake/pending')).length,0);await writeFile(p+'/mode','ok');assert.equal((await run(p,rule)).status,'success');
});

test('confirmed new outputs survive acknowledgement-window death; stale backup cannot overwrite them on a later failure',async t=>{
 const {p,rule}=await fixture(t);await initial(p,rule);await writeFile(p+'/payload','fresh');const {child,closed}=await childRequest(p,{...rule,always:true},'confirmed');await waitFor(()=>exists(p+'/fault'));child.kill('SIGKILL');await closed;await recoverGraph(p,'build');assert.equal(await readFile(p+'/build/a','utf8'),'fresh-a');const fresh=await snapshot(p);await writeFile(p+'/mode','fail');assert.equal((await run(p,{...rule,always:true})).status,'failed');assert.deepEqual(await snapshot(p),fresh);
});

test('successful preserved edges no-op, share ownership, and clean only their declared files',async t=>{
 const {p,rule}=await fixture(t);assert.equal((await run(p,rule,{},true)).status,'success');const before=await snapshot(p),attempts=await readFile(p+'/attempts','utf8');assert.equal((await run(p,rule,{},true)).status,'success');assert.deepEqual(await snapshot(p),before);assert.equal(await readFile(p+'/attempts','utf8'),attempts);assert.deepEqual(await cleanGraph(p,'build',['package:']),[]);assert(await exists(p+'/build/a'));const removed=await cleanGraph(p,'build',['shared:']);assert.deepEqual(removed.sort(),[p+'/build/a',p+'/build/b']);assert(await exists(p+'/source'));assert(await exists(p+'/build/good'));
});

test('recovery rejects redirected and traversal paths while leaving external files and backups intact',async t=>{
 const {p,rule}=await fixture(t);await initial(p,rule);await writeFile(p+'/mode','fail');await run(p,{...rule,always:true});const id=(await readdir(p+'/build/.jmake/pending'))[0],pending=p+'/build/.jmake/pending/'+id;const external=p+'/outside';await mkdir(external);await writeFile(external+'/a','keep');await rm(p+'/build/a');await symlink(external+'/a',p+'/build/a');await assert.rejects(recoverGraph(p,'build'),/Symbolic-link/);assert.equal(await readFile(external+'/a','utf8'),'keep');assert(await exists(p+'/build/.jmake/backups/'+id+'/ready'));await rm(p+'/build/a');await recoverGraph(p,'build');assert.equal(await readFile(p+'/build/a','utf8'),'original-a');
 await writeFile(p+'/mode','fail');await run(p,{...rule,always:true});const another=(await readdir(p+'/build/.jmake/pending'))[0],record=p+'/build/.jmake/pending/'+another,fields=(await readFile(record,'utf8')).split('\0');fields[1]=p+'/build/../source';await writeFile(record,fields.join('\0'));await assert.rejects(recoverGraph(p,'build'),/outside managed/);assert.equal(await readFile(p+'/source','utf8'),'stable');
});

test('legacy specs remain discard-on-failure and their pending records recover without policy metadata',async t=>{
 const {p,rule}=await fixture(t);await initial(p,rule);const graph=await prepareGraph(plan(p,rule)),edge=graph.edges.find(edge=>edge.outputs.includes(p+'/build/a'));const fields=(await readFile(edge.spec,'utf8')).split('\0');const index=fields.indexOf('@jmake-edge-policy-v1');assert(index>0);fields.splice(index,3);const legacy=p+'/old-spec';await writeFile(legacy,fields.join('\0'));await writeFile(p+'/mode','fail');const result=await exec([path.join(repo,'dist/jmake-runner'),'--edge',graph.stateDir,legacy,edge.id]);assert.equal(result.code,7,result.stderr);assert.equal(await readFile(p+'/build/a','utf8'),'torn-a');await recoverGraph(p,'build');assert.deepEqual(await snapshot(p),[{absent:true},{absent:true}]);
});

test('ordinary failure restores old files even when the writer removed their parent directory',async t=>{
 const {p}=await fixture(t),outputs=['build/pkg/a','build/pkg/b'];const previous={projectDir:p,buildRoot:p+'/build',instances:[instance(p,'pkg:',outputs)],rules:[{outputs,command:['python3','-c','from pathlib import Path;Path("build/pkg/a").write_text("old-a");Path("build/pkg/b").write_text("old-b")'],preserveOnFailure:true}],outputs};assert.equal((await runGraph(await prepareGraph(previous),{jobs:2})).status,'success');const next={...previous,rules:[{outputs,command:['python3','-c','import shutil;shutil.rmtree("build/pkg");raise SystemExit(9)'],preserveOnFailure:true}]};assert.equal((await runGraph(await prepareGraph(next),{jobs:2})).status,'failed');assert.equal(await readFile(p+'/build/pkg/a','utf8'),'old-a');assert.equal(await readFile(p+'/build/pkg/b','utf8'),'old-b');
});

test('a retained historical file cannot release a real Ninja consumer after preservation failure',async t=>{
 const {p,rule}=await fixture(t);const makePlan=rule=>{const value=plan(p,rule);value.rules.push({inputs:['build/a','build/b'],outputs:['build/consumer'],command:['sh','-ec','echo consumer >> consumed; cp build/a build/consumer']});value.instances.push(instance(p,'consumer:',['build/consumer']));value.outputs.push('build/consumer');return value;};assert.equal((await runGraph(await prepareGraph(makePlan(rule)),{jobs:2})).status,'success');const consumed=await readFile(p+'/consumed','utf8'),before=String((await stat(p+'/build/consumer',{bigint:true})).mtimeNs);await writeFile(p+'/mode','fail');const result=await runGraph(await prepareGraph(makePlan({...rule,always:true})),{jobs:2});assert.equal(result.status,'failed');assert.equal(await readFile(p+'/consumed','utf8'),consumed);assert.equal(String((await stat(p+'/build/consumer',{bigint:true})).mtimeNs),before);assert.equal(result.edges.find(edge=>edge.outputs.includes(p+'/build/consumer')).status,'blocked');assert.equal(result.instances['consumer:'].lifecycle,'blocked');
});

test('mixed old presence/absence restores exactly the prior output group',async t=>{
 const {p,rule}=await fixture(t);await initial(p,rule);await rm(p+'/build/b');const old=await snapshot(p);await writeFile(p+'/mode','fail');assert.equal((await run(p,{...rule,always:true})).status,'failed');assert.deepEqual(await snapshot(p),old);await recoverGraph(p,'build');assert.deepEqual(await snapshot(p),old);
});

test('an old exported Ninja graph retries a restored future-mtime output without dirtying independent success',async t=>{
 const {p,rule}=await fixture(t);await initial(p,rule);for(const name of ['a','b'])await utimes(p+'/build/'+name,2200000000,2200000000);const offline=await prepareGraph(plan(p,rule)),stable=String((await stat(p+'/build/good',{bigint:true})).mtimeNs);await writeFile(p+'/mode','fail');assert.equal((await run(p,{...rule,always:true})).status,'failed');await recoverGraph(p,'build');await writeFile(p+'/mode','ok');const before=(await readFile(p+'/attempts','utf8')).trim().split('\n').length;let result=await exec(['ninja','-C',p,'-f',offline.ninjaFile,'-j2']);assert.equal(result.code,0,result.stderr);assert.equal((await readFile(p+'/attempts','utf8')).trim().split('\n').length,before+1);result=await exec(['ninja','-C',p,'-f',offline.ninjaFile,'-j2']);assert.equal(result.code,0,result.stderr);assert.equal((await readFile(p+'/attempts','utf8')).trim().split('\n').length,before+1);assert.equal(String((await stat(p+'/build/good',{bigint:true})).mtimeNs),stable);
});
