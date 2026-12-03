import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,stat,rm,access,utimes,symlink,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {prepareGraph,runGraph,cleanGraph} from '../../dist/core/graph.js';
import {withProjectLock} from '../../dist/core/lock.js';
const has=async p=>access(p).then(()=>true,()=>false);
const time=async p=>(await stat(p,{bigint:true})).mtimeNs;
async function fixture(t){const p=await mkdtemp(path.join(tmpdir(),'jmake-graph-'));t.after(()=>rm(p,{force:true,recursive:true}));await writeFile(path.join(p,'source'),'value');return p;}
function instance(p,key,outputs,dependencies=[]){return {key,name:key,profile:null,spec:{},config:{},paths:{projectDir:p,buildRoot:path.join(p,'build')},dependencies,outputs,artifacts:{},metadata:{},resolved:true};}
function plan(p,rules,instances,outputs=instances.flatMap(i=>i.outputs)){return {projectDir:p,buildRoot:path.join(p,'build'),rules,instances,outputs};}
const copy=(out,inputs=['source'])=>({inputs,outputs:[out],command:['cp','source',out]});
async function run(p,rules,instances,options={}){return runGraph(await prepareGraph(plan(p,rules,instances)),{jobs:2,...options});}

test('ordinary input membership invalidates only its edge; order-only mtime does not',async t=>{
 const p=await fixture(t);await writeFile(path.join(p,'old'),'old');await utimes(path.join(p,'old'),1,1);
 const a='build/a',b='build/b';const instances=[instance(p,'a:',[a]),instance(p,'b:',[b])];
 let result=await run(p,[copy(a),copy(b)],instances);assert.equal(result.status,'success');const stable=await time(path.join(p,b));
 const first=await time(path.join(p,a));await delay(20);result=await run(p,[copy(a,['source','old']),copy(b)],instances);assert.equal(result.status,'success');const added=await time(path.join(p,a));assert(added>first);assert.equal(await time(path.join(p,b)),stable);
 await delay(20);await run(p,[copy(a),copy(b)],instances);assert(await time(path.join(p,a))>added);const before=await time(path.join(p,a));
 await run(p,[{...copy(a),orderOnly:['old']},copy(b)],instances);const baseline=await time(path.join(p,a));await utimes(path.join(p,'old'),new Date(),new Date());await run(p,[{...copy(a),orderOnly:['old']},copy(b)],instances);assert.equal(await time(path.join(p,a)),baseline);assert.equal(before,baseline);
});

test('missing multi-output blocks consumer; successful branch after runs and recovery keeps its mtime',async t=>{
 const p=await fixture(t);const pair={inputs:['source'],outputs:['build/a','build/b'],command:['sh','-ec','cp source build/a; test ! -e omit && cp source build/b || true']};const consumer=copy('build/end',['build/a','build/b']);consumer.command=['cp','build/b','build/end'];
 const instances=[instance(p,'pair:',['build/end']),instance(p,'good:',['build/good'])],rules=[pair,consumer,copy('build/good')];
 await writeFile(path.join(p,'omit'),'');const callbacks=[];let result=await run(p,rules,instances,{onInstanceReady:async key=>callbacks.push(key)});assert.equal(result.status,'failed');assert.equal(await has(path.join(p,'build/end')),false);assert.deepEqual(callbacks,['good:']);assert.equal(result.instances['good:'].lifecycle,'success');const stable=await time(path.join(p,'build/good'));
 await rm(path.join(p,'omit'));result=await run(p,rules,instances);assert.equal(result.status,'success');assert.equal(await time(path.join(p,'build/good')),stable);
 // A previous success must not let stale second output validate a later omission.
 await rm(path.join(p,'build/b'));await rm(path.join(p,'build/end'));await writeFile(path.join(p,'omit'),'');result=await run(p,rules,instances);assert.equal(result.status,'failed');assert.equal(await has(path.join(p,'build/end')),false);
});

test('after failure blocks dependent lifecycle while independent file compilation continues',async t=>{
 const p=await fixture(t),events=[];
 const rules=[copy('build/a'),{...copy('build/b',['build/a']),command:['sh','-ec','sleep .08; cp build/a build/b']},copy('build/independent')];
 const instances=[instance(p,'a:',['build/a']),instance(p,'b:',['build/b'],['a:']),instance(p,'other:',['build/independent'])];
 const result=await run(p,rules,instances,{onInstanceReady:async key=>{events.push(key);if(key==='a:') throw Error('after failed');}});
 assert.equal(result.status,'failed');assert.equal(result.instances['b:'].files,'success');assert.equal(result.instances['b:'].lifecycle,'blocked');assert.deepEqual(events,['a:','other:']);
});

test('file readiness executes after while other Ninja actions remain active; no-op invokes once',async t=>{
 const p=await fixture(t),rules=[copy('build/fast'),{...copy('build/slow'),command:['sh','-ec','sleep .2; cp source build/slow']}],instances=[instance(p,'fast:',['build/fast']),instance(p,'slow:',['build/slow'])];
 const events=[];let result=await run(p,rules,instances,{onInstanceReady:async key=>{events.push(key);if(key==='fast:') assert.equal(await has(path.join(p,'build/slow')),false);}});assert.equal(result.status,'success');assert.deepEqual(events,['fast:','slow:']);
 const noop=[];result=await run(p,rules,instances,{onInstanceReady:async key=>noop.push(key)});assert.equal(result.status,'success');assert.deepEqual(noop,['fast:','slow:']);
});

test('cancel drains writers and pending recovery removes torn outputs',async t=>{
 const p=await fixture(t);await writeFile(path.join(p,'pause'),'');const rule={outputs:['build/a','build/b'],command:['sh','-ec','echo $$ > writer; echo torn > build/a; if test -e pause; then touch started; sleep 30; fi; cp source build/a; cp source build/b']};
 const graph=await prepareGraph(plan(p,[rule],[instance(p,'pair:',['build/a','build/b'])]));const controller=new AbortController();const resultPromise=runGraph(graph,{jobs:2,signal:controller.signal});
 for(let i=0;i<300&&!await has(path.join(p,'started'));i++) await delay(10);assert(await has(path.join(p,'started')));const pid=Number(await readFile(path.join(p,'writer'),'utf8'));controller.abort();const result=await resultPromise;assert.equal(result.status,'cancelled');assert.equal(result.code,130);assert.equal(await has('/proc/'+pid),false);
 await rm(path.join(p,'pause'));const recovered=await run(p,[rule],[instance(p,'pair:',['build/a','build/b'])]);assert.equal(recovered.status,'success');assert.equal(await readFile(path.join(p,'build/a'),'utf8'),'value');
});

test('clean shared references and historical ownership; redirects are rejected',async t=>{
 const p=await fixture(t),rule=copy('build/shared');await run(p,[rule],[instance(p,'a:',['build/shared']),instance(p,'b:',['build/shared'])]);
 assert.deepEqual(await cleanGraph(p,'build',['a:']),[]);assert(await has(path.join(p,'build/shared')));assert.deepEqual(await cleanGraph(p,'build',['b:']),[path.join(p,'build/shared')]);assert(await has(path.join(p,'source')));
 await run(p,[copy('build/sub/file')],[instance(p,'deleted:',['build/sub/file'])]);const external=path.join(p,'external');await mkdir(external);await writeFile(path.join(external,'file'),'keep');await rm(path.join(p,'build/sub'),{recursive:true});await symlink(external,path.join(p,'build/sub'));await assert.rejects(cleanGraph(p,'build',['deleted:']),/Symbolic-link/);assert.equal(await readFile(path.join(external,'file'),'utf8'),'keep');
});

test('argv/cwd/env are preserved, declared depfile required; standalone Ninja executes without Node',async t=>{
 const p=await fixture(t);await mkdir(path.join(p,'sub'));const out='build/argv';const args=['space value',"quote'\"",'$dollar'];
 const rule={outputs:[out],cwd:'sub',env:{VALUE:'explicit $ value'},command:['python3','-c','import json,os,sys; open(sys.argv[1],"w").write(json.dumps([os.getcwd(),os.environ["VALUE"],sys.argv[2:]]))',path.join(p,out),...args]};
 const graph=await prepareGraph(plan(p,[rule],[instance(p,'argv:',['build/argv'])]));const code=await new Promise(resolve=>{const c=spawn('ninja',['-C',p,'-f',graph.ninjaFile,'-j2'],{stdio:'ignore'});c.on('close',resolve);});assert.equal(code,0);const received=JSON.parse(await readFile(path.join(p,out),'utf8'));assert.deepEqual(received,[path.join(p,'sub'),'explicit $ value',args]);
 const result=await run(p,[{...copy('build/dep'),depfile:'build/dep.d'}],[instance(p,'dep:',['build/dep'])]);assert.equal(result.status,'failed');
});

test('project lock serializes competing writers and is reentrant',async t=>{
 const p=await fixture(t),events=[];let enter;const entered=new Promise(r=>enter=r);
 const first=withProjectLock(p,async()=>{events.push('first');enter();await withProjectLock(p,async()=>events.push('nested'));await delay(80);events.push('released');});await entered;
 const file=path.join(p,'.jmake/project.lock'),before=await stat(file,{bigint:true});
 assert.equal(before.size,0n);assert.equal(await has(path.join(p,'.jmake-lock')),false);
 const second=withProjectLock(p,async()=>events.push('second'));await Promise.all([first,second]);assert.deepEqual(events,['first','nested','released','second']);
 const after=await stat(file,{bigint:true});assert.equal(after.ino,before.ino);assert.equal(after.dev,before.dev);
 assert.equal(await readFile(file,'utf8'),'');
});

test('clean --all preserves the project lock file and project installation state',async t=>{
 const p=await fixture(t);await run(p,[copy('build/a')],[instance(p,'a:',['build/a'])]);
 const file=path.join(p,'.jmake/project.lock'),before=await stat(file,{bigint:true});
 const state=path.join(p,'.jmake/retained-install-state');await writeFile(state,'keep');
 await withProjectLock(p,async()=>{
  assert.deepEqual(await cleanGraph(p,'build',undefined,true),[path.join(p,'build/a')]);
  assert.equal((await stat(file,{bigint:true})).ino,before.ino);
 });
 await withProjectLock(p,async()=>assert.equal((await stat(file,{bigint:true})).ino,before.ino));
 assert.equal(await readFile(state,'utf8'),'keep');assert.equal(await has(path.join(p,'.jmake-lock')),false);
});

test('project lock rejects redirected state paths and remains absent for an already cancelled request',async t=>{
 const p=await fixture(t),external=path.join(p,'external');await mkdir(external);await symlink(external,path.join(p,'.jmake'));
 await assert.rejects(withProjectLock(p,()=>assert.fail('不能在重定向目录中执行')),/工程状态路径/);
 assert.equal(await has(path.join(external,'project.lock')),false);
 await rm(path.join(p,'.jmake'));await writeFile(path.join(p,'.jmake'),'file');
 await assert.rejects(withProjectLock(p,()=>assert.fail('不能使用普通文件作目录')),/工程状态路径/);
 await rm(path.join(p,'.jmake'));const controller=new AbortController();controller.abort();
 await assert.rejects(withProjectLock(p,()=>assert.fail('取消后不应执行'),controller.signal),{name:'AbortError'});
 assert.equal(await has(path.join(p,'.jmake')),false);
});

async function until(predicate){for(let i=0;i<400;i++){if(await predicate()) return;await delay(10);}throw Error('timed out');}
test('killing Node, Ninja, or runner drains descendants before the next lock holder recovers',async t=>{
 for(const victim of ['node','ninja','runner']) {
  const p=await fixture(t);const child=spawn(process.execPath,[new URL('./crash-child.mjs',import.meta.url).pathname,p],{stdio:'ignore'});const closed=new Promise(resolve=>child.on('close',resolve));
  await until(()=>has(path.join(p,'started')));const writer=Number(await readFile(path.join(p,'writer'),'utf8'));
  const parentOf=async pid=>Number((await readFile('/proc/'+pid+'/stat','utf8')).split(') ')[1].split(' ')[1]);
  const runner=await parentOf(writer);let ninja=await parentOf(runner);
  // Ninja launches /bin/sh -c, which may exec the runner or remain as its parent.
  while(!(await readFile('/proc/'+ninja+'/cmdline','utf8')).startsWith('ninja\0')) ninja=await parentOf(ninja);
  const killStart=Date.now();process.kill(victim==='node'?child.pid:victim==='ninja'?ninja:runner,'SIGKILL');await closed;
  assert(Date.now()-killStart<3000,'guardian must promptly close inherited Ninja pipes');
  await until(async()=>!await has('/proc/'+writer));
  const result=await run(p,[{outputs:['build/a','build/b'],command:['sh','-ec','cp source build/a; cp source build/b']}],[instance(p,'pair:',['build/a','build/b'])]);
  assert.equal(result.status,'success',victim);assert.equal(await readFile(path.join(p,'build/a'),'utf8'),'value');
 }
});

test('interrupted after is persisted as unknown and never replayed within its request',async t=>{
 const p=await fixture(t),child=spawn(process.execPath,[new URL('./crash-child.mjs',import.meta.url).pathname,p,'after'],{stdio:'ignore'});const closed=new Promise(r=>child.on('close',r));await until(()=>has(path.join(p,'effect')));child.kill('SIGKILL');await closed;
 const {readdir}=await import('node:fs/promises');const requests=await readdir(path.join(p,'build/.jmake/requests'));const journal=JSON.parse(await readFile(path.join(p,'build/.jmake/requests',requests[0],'result.json'),'utf8'));assert.equal(journal.instances['pair:'].lifecycle,'unknown');assert.equal(await readFile(path.join(p,'effect'),'utf8'),'once');
 const events=[];const result=await run(p,[{outputs:['build/a','build/b'],command:['sh','-ec','cp source build/a; cp source build/b']}],[instance(p,'pair:',['build/a','build/b'])],{onInstanceReady:async key=>events.push(key)});assert.equal(result.status,'success');assert.deepEqual(events,['pair:']);assert.equal(await readFile(path.join(p,'effect'),'utf8'),'once');
});

test('read-only validation diagnoses invalid graphs without creating state',async t=>{
 const {validateGraph}=await import('../../dist/core/graph.js');const p=await fixture(t);
 await validateGraph(plan(p,[copy('build/a')],[instance(p,'a:',['build/a'])]));assert.equal(await has(path.join(p,'build')),false);
 await assert.rejects(validateGraph(plan(p,[copy('build/a',['missing'])],[instance(p,'a:',['build/a'])])),/Missing regular input/);
 await assert.rejects(validateGraph(plan(p,[copy('build/a'),copy('build/a')],[instance(p,'a:',['build/a'])])),/Duplicate producer/);
 await assert.rejects(validateGraph(plan(p,[copy('build/a',['build/b']),copy('build/b',['build/a'])],[instance(p,'a:',['build/a'])])),/cycle/);
 await assert.rejects(validateGraph(plan(p,[copy('build/a')],[instance(p,'a:',['build/a'],['a:'])])),/Instance dependency cycle/);
 assert.equal(await has(path.join(p,'build')),false);
});

test('managed graph from online after waits for the current Ninja before pending recovery',async t=>{
 const p=await fixture(t),rules=[copy('build/fast'),{...copy('build/slow'),command:['sh','-ec','echo torn > build/slow; sleep .15; cp source build/slow']}],instances=[instance(p,'fast:',['build/fast']),instance(p,'slow:',['build/slow'])];
 const events=[];const result=await run(p,rules,instances,{onInstanceReady:async key=>{
  if(key==='fast:') {assert.equal(await readFile(path.join(p,'build/slow'),'utf8'),'torn\n');const managed=await run(p,[copy('build/managed')],[instance(p,'managed',['build/managed'])]);assert.equal(managed.status,'success');assert.equal(await readFile(path.join(p,'build/slow'),'utf8'),'value');}events.push(key);
 }});assert.equal(result.status,'success');assert.deepEqual(events,['fast:','slow:']);
});

test('long input lists affect command identity without shell argument expansion',async t=>{
 const p=await fixture(t);await mkdir(path.join(p,'many'));const inputs=Array.from({length:1024},(_,i)=>'many/old-'+i);await Promise.all(inputs.map(async input=>{await writeFile(path.join(p,input),'old');await utimes(path.join(p,input),1,1);}));
 const instances=[instance(p,'long:',['build/long'])];await run(p,[copy('build/long',['source',...inputs])],instances);const before=await time(path.join(p,'build/long'));await delay(10);const result=await run(p,[copy('build/long',['source',...inputs.slice(1)])],instances);assert.equal(result.status,'success');assert(await time(path.join(p,'build/long'))>before);
});

test('named pool serializes otherwise independent actions',async t=>{
 const p=await fixture(t);const rules=['a','b'].map(name=>({outputs:['build/'+name],pool:{name:'exclusive',depth:1},command:['sh','-ec',`echo start-${name} >> events; sleep .04; cp source build/${name}; echo end-${name} >> events`]}));
 const result=await run(p,rules,[instance(p,'pool:',['build/a','build/b'])]);assert.equal(result.status,'success');const events=(await readFile(path.join(p,'events'),'utf8')).trim().split('\n');assert.deepEqual(events,events[0]==='start-a'?['start-a','end-a','start-b','end-b']:['start-b','end-b','start-a','end-a']);
});

test('GCC depfile tracks special-path headers and works from a different Ninja cwd',async t=>{
 const p=await fixture(t);await writeFile(path.join(p,'source #$.c'),'#include "header $.h"\nint value(void){return VALUE;}\n');await writeFile(path.join(p,'header $.h'),'#define VALUE 1\n');
 const output=path.join(p,'build/object $.o'),depfile=path.join(p,'build/object $.d');const rule={inputs:['source #$.c'],outputs:[output],depfile,command:['gcc','-MMD','-MF',depfile,'-c','source #$.c','-o',output]};const instances=[instance(p,'cc:',[output])];
 const first=await run(p,[rule],instances);assert.equal(first.status,'success');const initial=await time(output);await delay(20);await writeFile(path.join(p,'header $.h'),'#define VALUE 2\n');const second=await run(p,[rule],instances);assert.equal(second.status,'success');assert(await time(output)>initial);
});

test('artifact roles must identify outputs reachable from that instance in this graph',async t=>{
 const {validateGraph}=await import('../../dist/core/graph.js');const p=await fixture(t),a=instance(p,'a:',['build/a']);a.artifacts={primary:'source'};
 await assert.rejects(validateGraph(plan(p,[copy('build/a')],[a])),/not a reachable managed output/);
 a.artifacts={primary:'build/other'};await assert.rejects(validateGraph(plan(p,[copy('build/a'),copy('build/other')],[a,instance(p,'other:',['build/other'])])),/not a reachable managed output/);
 a.artifacts={primary:'build/a'};await validateGraph(plan(p,[copy('build/a')],[a]));
});

test('read-only pending diagnosis preserves torn group until explicit recovery before scan',async t=>{
 const {validateGraph,recoverGraph}=await import('../../dist/core/graph.js');const p=await fixture(t),rule={outputs:['build/a','build/b'],command:['sh','-ec','echo torn > build/a; exit 9']},instances=[instance(p,'pair:',['build/a','build/b'])];
 const result=await run(p,[rule],instances);assert.equal(result.status,'failed');await assert.rejects(validateGraph(plan(p,[rule],instances)),/pending recovery/);assert(await has(path.join(p,'build/a')));await recoverGraph(p,'build');assert.equal(await has(path.join(p,'build/a')),false);
});

test('confirmation before Ninja bookkeeping survives cancellation and retains independent success',async t=>{
 const p=await fixture(t),pair={inputs:['source'],outputs:['build/a','build/b'],command:['sh','-ec','cp source build/a; cp source build/b']},instances=[instance(p,'pair:',['build/a','build/b']),instance(p,'good:',['build/good'])],rules=[pair,copy('build/good')];
 await run(p,rules,instances);const stable=await time(path.join(p,'build/good'));await rm(path.join(p,'build/b'));
 const graph=await prepareGraph(plan(p,rules,instances));const source=await readFile(graph.ninjaFile,'utf8');const edge=graph.edges.find(e=>e.outputs.includes(path.join(p,'build/a')));await writeFile(graph.ninjaFile,source.split('\n').map(line=>line.startsWith('  command =')&&line.includes(edge.id)?line+' && touch '+path.join(p,'published')+' && sleep 30':line).join('\n'));
 const controller=new AbortController(),running=runGraph(graph,{jobs:2,signal:controller.signal});await until(()=>has(path.join(p,'published')));assert(await has(path.join(graph.stateDir,'confirmed',edge.id)));assert.equal(await has(path.join(graph.stateDir,'pending',edge.id)),false);const pairTime=await time(path.join(p,'build/a'));controller.abort();assert.equal((await running).status,'cancelled');
 assert.equal((await run(p,rules,instances)).status,'success');assert.equal(await time(path.join(p,'build/a')),pairTime);assert.equal(await time(path.join(p,'build/good')),stable);
});

test('recovery interrupted partway through an output group converges on retry',async t=>{
 const {recoverGraph}=await import('../../dist/core/graph.js');const p=await fixture(t);await run(p,[copy('build/stable')],[instance(p,'stable:',['build/stable'])]);const stable=await time(path.join(p,'build/stable'));
 const outputs=Array.from({length:1024},(_,i)=>path.join(p,'build/torn-'+i));await Promise.all(outputs.map(output=>writeFile(output,'torn')));const id='0123456789abcdef01234567',marker=path.join(p,'build/.jmake/pending',id);await writeFile(marker,[String(outputs.length),...outputs,''].join('\0'));
 const code=`import {recoverGraph} from ${JSON.stringify(new URL('../../dist/core/graph.js',import.meta.url).href)};await recoverGraph(process.argv[1],'build');`;
 const child=spawn(process.execPath,['--input-type=module','-e',code,p],{stdio:'ignore'}),closed=new Promise(resolve=>child.on('close',resolve));
 for(let i=0;i<1000&&await has(outputs[0]);i++) await delay(1);assert.equal(await has(outputs[0]),false);assert(await has(marker));child.kill('SIGKILL');await closed;await recoverGraph(p,'build');assert.equal(await has(marker),false);assert.equal(await has(outputs.at(-1)),false);assert.equal(await time(path.join(p,'build/stable')),stable);
});

test('a historical confirmed consumer is blocked when its producer fails this request',async t=>{
 const p=await fixture(t),producer={inputs:['source'],outputs:['build/a'],command:['sh','-ec','test ! -e fail; cp source build/a']},consumer={inputs:['build/a'],outputs:['build/end'],command:['cp','build/a','build/end']},instances=[instance(p,'end:',['build/end'])];
 assert.equal((await run(p,[producer,consumer],instances)).status,'success');const old=await time(path.join(p,'build/end'));await writeFile(path.join(p,'fail'),'');await delay(10);await writeFile(path.join(p,'source'),'new value');const failed=await run(p,[producer,consumer],instances);assert.equal(failed.status,'failed');assert.equal(failed.edges.find(e=>e.outputs.includes(path.join(p,'build/end'))).status,'blocked');assert.equal(await time(path.join(p,'build/end')),old);assert.equal(failed.instances['end:'].files,'failed');
});

test('malformed declared depfile fails confirmation before releasing a consumer',async t=>{
 const p=await fixture(t),rules=[{outputs:['build/a'],depfile:'build/a.d',command:['sh','-ec','cp source build/a; echo malformed > build/a.d']},{inputs:['build/a'],outputs:['build/end'],command:['cp','build/a','build/end']}];
 const result=await run(p,rules,[instance(p,'end:',['build/end'])]);assert.equal(result.status,'failed');assert.equal(await has(path.join(p,'build/end')),false);assert.equal(result.edges[0].status,'failed');
});
