import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {mkdtemp, mkdir, writeFile, readFile, readdir, stat, lstat, rm, utimes, symlink} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Acceptance uses the distributable CLI only. Build first: npm run build.
// Fixture processes are sequential; every actual build explicitly uses Ninja -j2.
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const cli = path.join(repo, 'bin/jmake.mjs');
const runDir = path.resolve(process.env.JMAKE_ACCEPTANCE_EVIDENCE ?? path.join(repo, 'evidence/g1-review/runs', new Date().toISOString().replaceAll(':', '-')));
await mkdir(runDir, {recursive: true});
await writeFile(path.join(runDir, 'environment.json'), JSON.stringify({date: new Date().toISOString(), repo, cli, node: process.version,
  gitCommit: spawnSync('git', ['rev-parse','HEAD'], {cwd:repo,encoding:'utf8'}).stdout?.trim(),
  ninja: spawnSync('ninja', ['--version'], {encoding: 'utf8'}).stdout?.trim(), platform: process.platform,
  declaredModel: 'gpt-6.1-sol', declaredReasoning: 'high', serviceTier: 'unknown (spawn has no Fast field)',
  maximumFixtureConcurrency: 1, ninjaJobs: 2}, null, 2));

async function fixture(t, name, files = {}) {
  const root = await mkdtemp(path.join(tmpdir(), `jmake-p1-${name}-`));
  const evidence = path.join(runDir, name);
  await mkdir(path.join(evidence, 'fixture'), {recursive: true});
  const commands = [], changes = [];
  const put = async (rel, value) => {
    await mkdir(path.dirname(path.join(root, rel)), {recursive: true});
    await writeFile(path.join(root, rel), value);
    await mkdir(path.dirname(path.join(evidence, 'fixture', rel)), {recursive: true});
    await writeFile(path.join(evidence, 'fixture', rel), value);
    changes.push({afterCommand: commands.length, path: rel, value});
  };
  await put('package.json', '{"type":"module"}\n');
  for (const [rel, value] of Object.entries(files)) await put(rel, value);
  const start = (args, options = {}) => {
    const cwd = options.cwd ?? root;
    const argv = options.program ? [options.program, ...args] : [process.execPath, cli, ...args];
    const command = {argv, cwd, env: {NO_COLOR:'1', ...options.env}, started: new Date().toISOString()};
    commands.push(command);
    const child = spawn(argv[0], argv.slice(1), {cwd, env: {...process.env, NO_COLOR: '1', ...options.env}, detached: true, stdio: ['ignore', 'pipe', 'pipe']});
    command.pid = child.pid;
    let stdout = '', stderr = '';
    child.stdout.on('data', v => stdout += v);
    child.stderr.on('data', v => stderr += v);
    const done = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {try {process.kill(-child.pid, 'SIGKILL');} catch {}}, options.timeout ?? 15000);
      child.once('error', error => {clearTimeout(timer); reject(error);});
      child.once('close', (code, signal) => {
        clearTimeout(timer);
        Object.assign(command, {code, signal, stdout, stderr, ended: new Date().toISOString()});
        resolve(command);
      });
    });
    return {child, done};
  };
  const run = async (args, options) => (await start(args, options).done);
  t.after(async () => {
    const state = [];
    async function walk(dir, prefix = '') {
      for (const name of await readdir(dir)) {
        const rel = path.join(prefix, name), full = path.join(dir, name);
        const s = await lstat(full, {bigint: true});
        state.push({path: rel, kind: s.isSymbolicLink() ? 'symlink' : s.isDirectory() ? 'directory' : 'file', size: String(s.size), mtimeNs: String(s.mtimeNs)});
        if (s.isDirectory()) await walk(full, rel);
      }
    }
    await walk(root);
    await writeFile(path.join(evidence, 'result.json'), JSON.stringify({root, commands, changes, state}, null, 2));
    for (const file of ['events', 'actions', 'results.json', 'received.json', 'handlers']) {
      if (existsSync(path.join(root, file))) await writeFile(path.join(evidence, file), await readFile(path.join(root, file)));
    }
  });
  return {root, put, run, start, exists: rel => existsSync(path.join(root, rel)),
    text: rel => readFile(path.join(root, rel), 'utf8'),
    lines: async rel => existsSync(path.join(root, rel)) ? (await readFile(path.join(root, rel), 'utf8')).trim().split('\n').filter(Boolean) : [],
    mtime: async rel => String((await stat(path.join(root, rel), {bigint: true})).mtimeNs)};
}
const ok = r => assert.equal(r.code, 0, `${r.argv.join(' ')}\n${r.stdout}\n${r.stderr}`);
const bad = r => {assert.equal(r.signal,null,`request terminated by ${r.signal}: ${r.argv.join(' ')}`);assert.ok(Number.isInteger(r.code)&&r.code!==0,`unexpected success: ${r.argv.join(' ')}\n${r.stdout}`);};
const eventPrelude = `import {appendFileSync, existsSync, writeFileSync} from 'node:fs';
const log = s => appendFileSync(new URL('./events', import.meta.url), s+'\\n');
export const beforeBuild = () => log('project.before');
export const afterBuild = () => log('project.after');\n`;
const copyRule = (output, extra = '') => `{inputs:['source'], outputs:[${JSON.stringify(output)}], command:['sh','-ec',${JSON.stringify(`mkdir -p "$(dirname "$1")"; cp source "$1"; printf '%s\\n' "$1" >> actions; ${extra}`)},'copy',${JSON.stringify(output)}]}`;

test('P1 global help/version bypass poisoned configuration and no arguments show help', {concurrency: false}, async t => {
  const f = await fixture(t, 'global-help', {'jmake.js': `throw new Error('CONFIG_MUST_NOT_LOAD');`});
  for (const args of [[], ['help'], ['--help'], ['version']]) {
    const r = await f.run(args); ok(r); assert.doesNotMatch(r.stderr + r.stdout, /CONFIG_MUST_NOT_LOAD/);
    assert.match(r.stdout, args[0] === 'version' ? /\d+\.\d+/ : /build/);
  }
});

test('P1 cwd only, explicit -P, CommonJS ESM entry and dual-entry errors', {concurrency: false}, async t => {
  const f = await fixture(t, 'project-entry', {'source':'entry\n', 'jmake.js': `export default ({target,rule}) => {rule(${copyRule('build/a/base/out')}); target('a',{outputs:['build/a/base/out']});};`});
  await mkdir(path.join(f.root, 'nested'));
  bad(await f.run(['build', 'a', '-j', '2'], {cwd: path.join(f.root, 'nested')}));
  ok(await f.run(['-P', f.root, 'build', 'a', '-j', '2'], {cwd: path.join(f.root, 'nested')}));
  assert.equal(await f.text('build/a/base/out'), 'entry\n');
  await f.put('package.json', '{"type":"commonjs"}');
  const config = await f.text('jmake.js'); await rm(path.join(f.root, 'jmake.js')); await f.put('jmake.mjs', config);
  ok(await f.run(['build', 'a', '-j', '2']));
  await f.put('jmake.js', 'module.exports = {};');
  const r = await f.run(['build', 'a', '-j', '2']); bad(r); assert.match(r.stdout+r.stderr, /jmake\.js/); assert.match(r.stdout+r.stderr, /jmake\.mjs/);
});

test('P1 explicit/default/base profiles and diamond lifecycle deduplicate instances', {concurrency: false}, async t => {
  const f = await fixture(t, 'profiles-diamond', {'source':'profile\n', 'jmake.js': eventPrelude + `export default ({target}) => {
 const spec = deps => ({deps, before:ctx=>log('before:'+ctx.name+':'+ctx.profile), after:ctx=>log('after:'+ctx.name+':'+ctx.profile), resolve:ctx=>({outputs:[ctx.paths.targetDir+'/out'],artifacts:{primary:ctx.paths.targetDir+'/out'},rules:[{inputs:['source'],outputs:[ctx.paths.targetDir+'/out'],command:['sh','-ec','mkdir -p "$1"; cp source "$1/out"; printf "%s\\n" "$1" >> actions','copy',ctx.paths.targetDir]}]})});
 target('shared',{...spec([]), defaultProfile:'debug',profiles:{debug:{},base:{}}});
 target('left',spec(['shared'])); target('right',spec(['shared'])); target('top',spec(['left','right']));
};`});
  ok(await f.run(['build', 'top', 'shared:', 'shared:base', '-j', '2']));
  const e = await f.lines('events');
  for (const instance of ['shared:debug','shared:null','shared:base','left:null','right:null','top:null']) {
    assert.equal(e.filter(v=>v==='before:'+instance).length,1, instance); assert.equal(e.filter(v=>v==='after:'+instance).length,1, instance);
  }
  assert.equal(e[0], 'project.before'); assert.equal(e.at(-1), 'project.after');
  assert.ok(e.indexOf('before:shared:debug') < e.indexOf('before:left:null'));
  assert.ok(e.indexOf('after:shared:debug') < e.indexOf('after:left:null'));
  assert.ok(e.indexOf('after:left:null') < e.indexOf('after:top:null'));
  bad(await f.run(['build','shared:missing','-j','2']));
});

test('P1 older ordinary input addition and removal rebuild only the affected edge', {concurrency: false}, async t => {
  const f = await fixture(t, 'input-set', {'source':'ordinary\n','older':'older\n','jmake.js': `import {existsSync} from 'node:fs'; export default ({target,rule}) => {
 const inputs=existsSync(new URL('./extra',import.meta.url))?['source','older']:['source'];
 rule({...${copyRule('build/a/base/out')}, inputs}); rule(${copyRule('build/unrelated/base/out')});
 target('a',{outputs:['build/a/base/out']}); target('unrelated',{outputs:['build/unrelated/base/out']}); };`});
  await utimes(path.join(f.root, 'older'), 1, 1);
  ok(await f.run(['build','a','unrelated','-j','2']));
  const unrelated = await f.mtime('build/unrelated/base/out');
  ok(await f.run(['build','a','unrelated','-j','2'])); assert.equal((await f.lines('actions')).length, 2);
  await f.put('extra',''); ok(await f.run(['build','a','unrelated','-j','2'])); assert.equal((await f.lines('actions')).length,3);
  await rm(path.join(f.root,'extra')); ok(await f.run(['build','a','unrelated','-j','2'])); assert.equal((await f.lines('actions')).length,4);
  assert.equal(await f.mtime('build/unrelated/base/out'), unrelated);
});

test('P1 missing output blocks consumers on first execution and after historical success', {concurrency: false}, async t => {
  const f = await fixture(t, 'missing-multi-output', {'source':'pair\n','omit':'', 'jmake.js': `export default ({rule,target})=>{
 rule({inputs:['source'],outputs:['build/pair/base/a','build/pair/base/b'],command:['sh','-ec','mkdir -p build/pair/base; cp source build/pair/base/a; if ! test -e omit; then cp source build/pair/base/b; fi']});
 rule({inputs:['build/pair/base/a','build/pair/base/b'],outputs:['build/pair/base/end'],command:['sh','-ec','echo consumer >> actions; cp build/pair/base/b build/pair/base/end']});
 target('pair',{outputs:['build/pair/base/end'],artifacts:{primary:'build/pair/base/end'}}); };`});
  bad(await f.run(['build','pair','-j','2'])); assert.equal(f.exists('build/pair/base/end'),false); assert.deepEqual(await f.lines('actions'),[]);
  await rm(path.join(f.root,'omit')); ok(await f.run(['build','pair','-j','2']));
  await rm(path.join(f.root,'build/pair/base/b')); await rm(path.join(f.root,'build/pair/base/end')); await f.put('omit','');
  bad(await f.run(['build','pair','-j','2'])); assert.equal(f.exists('build/pair/base/end'),false); assert.equal((await f.lines('actions')).length,1);
  await rm(path.join(f.root,'omit')); ok(await f.run(['build','pair','-j','2'])); assert.equal(await f.text('build/pair/base/end'),'pair\n');
});

test('P1 JSON plan and no-op invoke the correct lifecycle boundaries', {concurrency: false}, async t => {
  const f = await fixture(t, 'query-noop', {'source':'noop\n','jmake.js': eventPrelude+`export default ({rule,target})=>{rule(${copyRule('build/a/base/out')}); target('a',{resolve:ctx=>{ctx.log('planning-diagnostic');return {outputs:['build/a/base/out']}},before:()=>log('a.before'),after:()=>log('a.after')});};`});
  for (const query of ['--list','--show','--plan','--generate']) {
    const plan = await f.run(['build','a',query,'--json']); ok(plan); assert.ok(JSON.parse(plan.stdout)); assert.deepEqual(await f.lines('events'),[]); assert.equal(f.exists('actions'),false);
  }
  ok(await f.run(['build','a','-j','2'])); ok(await f.run(['build','a','-j','2']));
  assert.equal((await f.lines('actions')).length,1);
  assert.deepEqual(await f.lines('events'),Array(2).fill(['project.before','a.before','a.after','project.after']).flat());
});

test('P1 independent successful branch gets after despite file failure', {concurrency: false}, async t => {
  const f = await fixture(t,'independent-failure',{'source':'good\n','jmake.js':eventPrelude+`export default ({target,rule})=>{
 rule(${copyRule('build/good/base/out')}); rule({outputs:['build/bad/base/out'],command:['sh','-ec','exit 7']});
 target('good',{outputs:['build/good/base/out'],after:()=>log('good.after')}); target('bad',{outputs:['build/bad/base/out'],after:()=>log('bad.after')});
 target('top',{deps:['good','bad'],outputs:[],after:()=>log('top.after')}); };`});
  bad(await f.run(['build','top','-j','2'])); const events=await f.lines('events');
  assert.equal(events.filter(e=>e==='good.after').length,1); assert.ok(!events.includes('bad.after')); assert.ok(!events.includes('top.after')); assert.ok(!events.includes('project.after'));
});

test('P1 after failure blocks dependent after but permits file consumers and independent after', {concurrency: false}, async t => {
  const f=await fixture(t,'after-failure',{'source':'after\n','jmake.js':eventPrelude+`export default ({rule,target})=>{
 rule(${copyRule('build/dep/base/out')}); rule({inputs:['build/dep/base/out'],outputs:['build/top/base/out'],command:['sh','-ec','mkdir -p build/top/base; cp build/dep/base/out build/top/base/out']}); rule(${copyRule('build/good/base/out')});
 target('dep',{outputs:['build/dep/base/out'],after:()=>{log('dep.after');throw new Error('AFTER_FAULT')}});
 target('top',{deps:['dep'],outputs:['build/top/base/out'],after:()=>log('top.after')}); target('good',{outputs:['build/good/base/out'],after:()=>log('good.after')});};`});
  bad(await f.run(['build','top','good','-j','2'])); const events=await f.lines('events');
  assert.ok(f.exists('build/top/base/out')); assert.ok(events.includes('dep.after')); assert.ok(events.includes('good.after')); assert.ok(!events.includes('top.after')); assert.ok(!events.includes('project.after'));
});

test('P1 Task calls two builds and returns separate request results, including no-op artifacts', {concurrency: false}, async t => {
  const f=await fixture(t,'task-two-builds',{'source':'task\n','jmake.js':eventPrelude+`export default ({rule,target,task})=>{
 rule(${copyRule('build/a/base/out')}); target('a',{outputs:['build/a/base/out'],artifacts:{primary:'build/a/base/out'},after:()=>log('a.after')});
 task('twice',async ctx=>{const first=await ctx.build(['a'],{jobs:2});const second=await ctx.build(['a'],{jobs:2});writeFileSync(new URL('./results.json',import.meta.url),JSON.stringify([first,second]));});};`});
  ok(await f.run(['twice'])); const results=JSON.parse(await f.text('results.json')); assert.equal(results.length,2); assert.notEqual(results[0].requestId,results[1].requestId);
  for(const r of results){assert.equal(r.status,'success');const a=r.instances.find(i=>i.name==='a');assert.equal(a.files,'success');assert.equal(a.lifecycle,'success');assert.equal(await readFile(a.artifacts.primary,'utf8'),'task\n');}
  assert.equal((await f.lines('actions')).length,1); assert.equal((await f.lines('events')).filter(e=>e==='project.after').length,2);
});

test('P1 Command conflicts report sources before handlers; missing package help does not prepare it', {concurrency: false}, async t => {
  const module = name => `import {appendFileSync} from 'node:fs';export const commands={report:{summary:'${name}',configKey:'reports',options:{name:{type:'string',required:true}},run(ctx,config){appendFileSync(ctx.paths.projectDir+'/handlers',JSON.stringify({source:'${name}',args:ctx.args,options:ctx.options,config})+'\\n');return {source:'${name}'}}}};`;
  const f=await fixture(t,'command-conflicts',{'plugin-one/package.json':'{"name":"plugin-one","version":"1.0.0","type":"module","exports":"./index.js"}', 'plugin-one/index.js':module('one'),
    'plugin-two/package.json':'{"name":"plugin-two","version":"1.0.0","type":"module","exports":"./index.js"}', 'plugin-two/index.js':module('two'),
    'jmake.js':`export const install={modules:{'plugin-one':'file:./plugin-one','plugin-two':'file:./plugin-two'}}; export default()=>{};`});
  ok(await f.run(['install']));
  let r=await f.run(['report']);bad(r);assert.match(r.stderr+r.stdout,/plugin-one/);assert.match(r.stderr+r.stdout,/plugin-two/);assert.equal(f.exists('handlers'),false);
  await f.put('jmake.js',`export const install={modules:{'plugin-one':'file:./plugin-one'}}; export default({task})=>task('report',()=>{throw new Error('TASK_MUST_NOT_RUN')});`);
  ok(await f.run(['install']));
  r=await f.run(['report']);bad(r);assert.match(r.stderr+r.stdout,/report/);assert.doesNotMatch(r.stderr+r.stdout,/TASK_MUST_NOT_RUN/);assert.equal(f.exists('handlers'),false);
  await f.put('jmake.js',`export const install={modules:{'plugin-one':'file:./plugin-one'}};export const reports={directory:'reports'};export default()=>{};`);
  r=await f.run(['report','--name','two words','--json','--','-forwarded']);ok(r);assert.deepEqual(JSON.parse(r.stdout),{source:'one'});
  const handlers=(await f.lines('handlers')).map(line=>JSON.parse(line));assert.equal(handlers.length,1);assert.equal(handlers[0].options.name,'two words');assert.deepEqual(handlers[0].args,['-forwarded']);assert.deepEqual(handlers[0].config,{directory:'reports'});
  await f.put('jmake.js',`export default({task})=>task('build',()=>{throw new Error('TASK_MUST_NOT_RUN')});`);
  r=await f.run(['build','--plan']);bad(r);assert.match(r.stderr+r.stdout,/build/);assert.doesNotMatch(r.stderr+r.stdout,/TASK_MUST_NOT_RUN/);
  await f.put('jmake.js',`export const install={modules:{'unprepared-plugin':'git+https://invalid.example/no-network.git'}}; export default()=>{};`);
  r=await f.run(['report','--help']);assert.match(r.stderr+r.stdout,/unprepared-plugin/);assert.match(r.stderr+r.stdout,/install/i);
  assert.equal(f.exists('node_modules/unprepared-plugin'),false); ok(await f.run(['help'])); ok(await f.run(['install','--list']));
});

test('P1 historical clean preserves sources and other targets; symlink aliases cannot delete outside files', {concurrency: false}, async t => {
  const f=await fixture(t,'clean-history',{'source':'keep\n','jmake.js':`export default({rule,target})=>{rule(${copyRule('build/a/base/out')});rule(${copyRule('build/b/base/out')});target('a',{outputs:['build/a/base/out']});target('b',{outputs:['build/b/base/out']});};`});
  ok(await f.run(['build','a','b','-j','2'])); const b=await f.mtime('build/b/base/out');
  await f.put('jmake.js',`export default({rule,target})=>{rule(${copyRule('build/b/base/out')});target('b',{outputs:['build/b/base/out']});};`);
  ok(await f.run(['clean','a'])); assert.equal(f.exists('build/a/base/out'),false); assert.equal(await f.mtime('build/b/base/out'),b); assert.equal(await f.text('source'),'keep\n');
  await rm(path.join(f.root,'build/b/base'),{recursive:true}); await mkdir(path.join(f.root,'outside')); await f.put('outside/out','external\n');
  await symlink(path.join(f.root,'outside'),path.join(f.root,'build/b/base'));
  bad(await f.run(['clean','b'])); assert.equal(await f.text('outside/out'),'external\n');
});

test('P1 SIGINT returns 130, stops writers, then recovers without rerunning successful independent edge', {concurrency: false}, async t => {
  const f=await fixture(t,'cancel-recovery',{'source':'recovered\n','slow':'','jmake.js':eventPrelude+`export default({rule,target})=>{
 rule(${copyRule('build/stable/base/out')});
 rule({inputs:['source'],outputs:['build/slow/base/a','build/slow/base/b'],command:['sh','-ec','mkdir -p build/slow/base; echo partial > build/slow/base/a; echo started > started; if test -e slow; then sleep 30; fi; cp source build/slow/base/a; cp source build/slow/base/b; echo finished > writer-finished']});
 target('stable',{outputs:['build/stable/base/out'],after:()=>log('stable.after')});target('slow',{outputs:['build/slow/base/a','build/slow/base/b'],after:()=>log('slow.after')});};`});
  ok(await f.run(['build','stable','-j','2'])); const stable=await f.mtime('build/stable/base/out');
  const active=f.start(['build','stable','slow','-j','2']);
  const deadline=Date.now()+6000; while(!f.exists('started')&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));
  if(!f.exists('started')){try{process.kill(-active.child.pid,'SIGKILL');}catch{} const r=await active.done;assert.fail('writer did not start: '+r.stderr);}
  active.child.kill('SIGINT'); const cancelled=await active.done; assert.equal(cancelled.code,130, cancelled.stderr); assert.equal(f.exists('writer-finished'),false);
  await rm(path.join(f.root,'slow')); ok(await f.run(['build','stable','slow','-j','2']));
  assert.equal(await f.mtime('build/stable/base/out'),stable); assert.equal(await f.text('build/slow/base/a'),'recovered\n'); assert.equal(await f.text('build/slow/base/b'),'recovered\n');
  assert.equal((await f.lines('events')).filter(e=>e==='slow.after').length,1);
});

test('P1 external rule library preserves argv, cwd/env and order-only inputs', {concurrency: false}, async t => {
  const expected = ['two words', `quote'"`, '$HOME; literal'];
  const f=await fixture(t,'external-library',{'source':'source\n','order':'order\n',
    'tool cwd/worker.mjs':`import {writeFileSync,mkdirSync,appendFileSync} from 'node:fs';import path from 'node:path';const [output,...args]=process.argv.slice(2);mkdirSync(path.dirname(output),{recursive:true});writeFileSync(output,JSON.stringify({args,cwd:process.cwd(),env:process.env.JMAKE_FIXTURE_VALUE}));appendFileSync(new URL('../actions',import.meta.url),'tool\\n');`,
    'rule-library/index.mjs':`import path from 'node:path';export function declare(api,root){const output=path.join(root,'build/a/base/received.json');api.rule({inputs:['source','tool cwd/worker.mjs'],orderOnly:['order'],outputs:[output],cwd:'tool cwd',env:{JMAKE_FIXTURE_VALUE:'explicit value'},command:[process.execPath,'worker.mjs',output,${expected.map(x=>JSON.stringify(x)).join(',')}]});api.target('a',{outputs:[output]});}`,
    'jmake.js':`import {fileURLToPath} from 'node:url';import {declare} from './rule-library/index.mjs';export default api=>declare(api,fileURLToPath(new URL('.',import.meta.url)));`});
  ok(await f.run(['build','a','-j','2']));
  const received=JSON.parse(await f.text('build/a/base/received.json'));
  assert.deepEqual(received.args,expected);assert.equal(received.cwd,path.join(f.root,'tool cwd'));assert.equal(received.env,'explicit value');
  const mtime=await f.mtime('build/a/base/received.json');await f.put('order','new order\n');
  ok(await f.run(['build','a','-j','2']));assert.equal(await f.mtime('build/a/base/received.json'),mtime);assert.equal((await f.lines('actions')).length,1);
  await f.put('source','new source\n');ok(await f.run(['build','a','-j','2']));assert.equal((await f.lines('actions')).length,2);
});

test('P1 graph rejects dependency cycles, duplicate producers and symlink output aliases', {concurrency: false}, async t => {
  const f=await fixture(t,'graph-diagnostics',{'source':'original\n','jmake.js':`export default({target})=>{target('a',{deps:['b'],outputs:[]});target('b',{deps:['a'],outputs:[]});};`});
  let r=await f.run(['build','a','--plan']);bad(r);assert.match(r.stderr+r.stdout,/a/);assert.match(r.stderr+r.stdout,/b/);
  await f.put('jmake.js',`export default({rule,target})=>{rule(${copyRule('build/a/base/out')});rule(${copyRule('build/a/base/out')});target('a',{outputs:['build/a/base/out']});};`);
  r=await f.run(['build','a','-j','2']);bad(r);assert.equal(f.exists('actions'),false);
  await mkdir(path.join(f.root,'build/a/base'),{recursive:true});await symlink(path.join(f.root,'source'),path.join(f.root,'build/a/base/out'));
  await f.put('jmake.js',`export default({rule,target})=>{rule(${copyRule('build/a/base/out')});target('a',{outputs:['build/a/base/out']});};`);
  r=await f.run(['build','a','-j','2']);bad(r);assert.equal(await f.text('source'),'original\n');assert.equal(f.exists('actions'),false);
});

test('P1 failed build result cannot expose a historical artifact as current success', {concurrency: false}, async t => {
  const f=await fixture(t,'failed-result-artifacts',{'source':'current\n','build/bad/base/out':'historical\n','jmake.js':eventPrelude+`export default({rule,target,task})=>{
 rule(${copyRule('build/good/base/out')});rule({outputs:['build/bad/base/out'],always:true,command:['sh','-ec','exit 9']});
 target('good',{outputs:['build/good/base/out'],artifacts:{primary:'build/good/base/out'},after:()=>log('good.after')});
 target('bad',{outputs:['build/bad/base/out'],artifacts:{primary:'build/bad/base/out'},after:()=>log('bad.after')});
 task('inspect',async ctx=>{try{await ctx.build(['good','bad'],{jobs:2});throw new Error('EXPECTED_BUILD_ERROR')}catch(error){if(!error.result)throw error;writeFileSync(new URL('./results.json',import.meta.url),JSON.stringify(error.result));}});};`});
  ok(await f.run(['inspect']));const result=JSON.parse(await f.text('results.json'));assert.equal(result.status,'failed');assert.ok(result.requestId);
  const badInstance=result.instances.find(i=>i.name==='bad'), goodInstance=result.instances.find(i=>i.name==='good');
  assert.notEqual(badInstance.files,'success');assert.notEqual(badInstance.lifecycle,'success');assert.deepEqual(badInstance.artifacts,{});
  assert.equal(goodInstance.files,'success');assert.equal(goodInstance.lifecycle,'success');assert.equal(await readFile(goodInstance.artifacts.primary,'utf8'),'current\n');
  assert.deepEqual((await f.lines('events')).filter(e=>e.endsWith('.after')),['good.after']);
});

test('P1 omitted declared depfile fails before releasing a file consumer', {concurrency: false}, async t => {
  const f=await fixture(t,'missing-depfile',{'source':'depfile\n','omit-d':'','jmake.js':`export default({rule,target})=>{
 rule({inputs:['source'],outputs:['build/a/base/out'],depfile:'build/a/base/out.d',command:['sh','-ec','mkdir -p build/a/base; cp source build/a/base/out; if ! test -e omit-d; then echo "build/a/base/out: source" > build/a/base/out.d; fi']});
 rule({inputs:['build/a/base/out'],outputs:['build/a/base/end'],command:['sh','-ec','echo consumer >> actions; cp build/a/base/out build/a/base/end']});target('a',{outputs:['build/a/base/end']});};`});
  bad(await f.run(['build','a','-j','2']));assert.equal(f.exists('build/a/base/end'),false);assert.deepEqual(await f.lines('actions'),[]);
  await rm(path.join(f.root,'omit-d'));ok(await f.run(['build','a','-j','2']));assert.equal(await f.text('build/a/base/end'),'depfile\n');assert.equal((await f.lines('actions')).length,1);
});

test('P1 interrupted outputs are invalidated before the next resolve scans files', {concurrency: false}, async t => {
  const f=await fixture(t,'recovery-before-scan',{'source':'complete\n','pause':'','jmake.js':`import {existsSync,readFileSync,writeFileSync} from 'node:fs';
 const here=rel=>new URL(rel,import.meta.url);
 export default({target})=>target('a',{resolve(){
   if(existsSync(here('check-recovery'))){const saw=existsSync(here('build/a/base/one'));writeFileSync(here('scan-state'),String(saw));if(saw)throw new Error('RECOVERY_MUST_PRECEDE_SCAN');}
   return {outputs:['build/a/base/one','build/a/base/two'],rules:[{inputs:['source'],outputs:['build/a/base/one','build/a/base/two'],command:['sh','-ec','mkdir -p build/a/base; echo torn > build/a/base/one; echo started > started; if test -e pause; then sleep 30; fi; cp source build/a/base/one; cp source build/a/base/two']}]};
 }});`});
  const active=f.start(['build','a','-j','2']);const deadline=Date.now()+6000;
  while(!f.exists('started')&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));
  if(!f.exists('started')){try{process.kill(-active.child.pid,'SIGKILL');}catch{}const r=await active.done;assert.fail('writer did not start: '+r.stderr);}
  active.child.kill('SIGKILL');const killed=await active.done;assert.equal(killed.signal,'SIGKILL');
  await rm(path.join(f.root,'pause'));await f.put('check-recovery','');
  ok(await f.run(['build','a','-j','2']));assert.equal(await f.text('scan-state'),'false');assert.equal(await f.text('build/a/base/one'),'complete\n');
});

for (const victim of ['ninja','runner','writer']) {
  test(`P1 killing ${victim} drains the writer and recovers through the formal CLI`, {concurrency: false}, async t => {
    const f=await fixture(t,`kill-${victim}`,{'source':'complete\n','pause':'','jmake.js':`export default({rule,target})=>{
      rule(${copyRule('build/stable/base/out')});
      rule({inputs:['source'],outputs:['build/a/base/one','build/a/base/two'],command:['sh','-ec','mkdir -p build/a/base; echo $$ > writer.pid; echo torn > build/a/base/one; echo started > started; if test -e pause; then sleep 30; fi; cp source build/a/base/one; cp source build/a/base/two']});
      target('a',{outputs:['build/a/base/one','build/a/base/two']});target('stable',{outputs:['build/stable/base/out']});};`});
    ok(await f.run(['build','stable','-j','2']));const stable=await f.mtime('build/stable/base/out');
    const active=f.start(['build','a','stable','-j','2']);const deadline=Date.now()+6000;
    while(!f.exists('started')&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));
    if(!f.exists('started')){try{process.kill(-active.child.pid,'SIGKILL');}catch{}const r=await active.done;assert.fail('writer did not start: '+r.stderr);}
    const writer=Number((await f.text('writer.pid')).trim());let cursor=writer;const ancestry=[];
    while(cursor>1&&cursor!==active.child.pid){
      const cmdline=(await readFile(`/proc/${cursor}/cmdline`,'utf8')).replaceAll('\0',' ');
      ancestry.push({pid:cursor,cmdline});const raw=await readFile(`/proc/${cursor}/stat`,'utf8');cursor=Number(raw.slice(raw.lastIndexOf(')')+1).trim().split(/\s+/)[1]);
    }
    const selected=victim==='writer'?ancestry[0]:ancestry.find(item=>victim==='ninja'?/(^|\/)ninja\s/.test(item.cmdline):/jmake-runner\s+--edge/.test(item.cmdline));
    assert.ok(selected,`cannot identify ${victim}: ${JSON.stringify(ancestry)}`);await f.put('observed-processes.json',JSON.stringify({victim,selected,ancestry},null,2));
    process.kill(selected.pid,'SIGKILL');bad(await active.done);assert.equal(existsSync(`/proc/${writer}`),false,'writer survived failed request');
    await rm(path.join(f.root,'pause'));ok(await f.run(['build','a','stable','-j','2']));
    assert.equal(await f.mtime('build/stable/base/out'),stable);assert.equal(await f.text('build/a/base/one'),'complete\n');assert.equal(await f.text('build/a/base/two'),'complete\n');
  });
}

test('P1 exported standalone Ninja runs from a different cwd without lifecycle hooks', {concurrency: false}, async t => {
  const f=await fixture(t,'standalone-ninja',{'source':'standalone\n','jmake.js':eventPrelude+`export default({rule,target})=>{rule(${copyRule('build/a/base/out')});target('a',{outputs:['build/a/base/out'],before:()=>log('a.before'),after:()=>log('a.after')});};`});
  const generated=await f.run(['build','a','--generate','--output','export/standalone.ninja','--json']);ok(generated);const {ninjaFile}=JSON.parse(generated.stdout);assert.equal(f.exists('actions'),false);assert.deepEqual(await f.lines('events'),[]);
  ok(await f.run(['-f',ninjaFile,'-j2'],{program:'ninja',cwd:path.join(f.root,'export')}));
  assert.equal(await f.text('build/a/base/out'),'standalone\n');assert.equal((await f.lines('actions')).length,1);assert.deepEqual(await f.lines('events'),[]);
});

test('P1 concurrent clean waits for active build and shared ownership protects other instances', {concurrency: false}, async t => {
  const f=await fixture(t,'concurrent-clean',{'source':'locked\n','hold':'','jmake.js':`export default({rule,target})=>{
    rule({inputs:['source'],outputs:['build/shared/out'],command:['sh','-ec','mkdir -p build/shared; echo partial > build/shared/out; echo started > started; while test -e hold; do sleep .02; done; cp source build/shared/out']});
    target('a',{outputs:['build/shared/out']});target('b',{outputs:['build/shared/out']});};`});
  const build=f.start(['build','a','b','-j','2']);const deadline=Date.now()+6000;
  while(!f.exists('started')&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));
  if(!f.exists('started')){try{process.kill(-build.child.pid,'SIGKILL');}catch{}const r=await build.done;assert.fail('writer did not start: '+r.stderr);}
  const clean=f.start(['clean','a']);await new Promise(resolve=>setTimeout(resolve,100));assert.equal(clean.child.exitCode,null);assert.equal(f.exists('build/shared/out'),true);
  await rm(path.join(f.root,'hold'));ok(await build.done);ok(await clean.done);assert.equal(await f.text('build/shared/out'),'locked\n');
  ok(await f.run(['clean','b']));assert.equal(f.exists('build/shared/out'),false);assert.equal(await f.text('source'),'locked\n');
});

test('P1 clean without arguments selects default targets and an empty selection deletes nothing', {concurrency: false}, async t => {
  const config = active => `export default({rule,target})=>{rule(${copyRule('build/a/base/out')});rule(${copyRule('build/b/base/out')});target('a',{default:${active},outputs:['build/a/base/out']});target('b',{default:false,outputs:['build/b/base/out']});};`;
  const f=await fixture(t,'clean-defaults',{'source':'keep\n','jmake.js':config(true)});
  ok(await f.run(['build','a','b','-j','2']));ok(await f.run(['clean']));assert.equal(f.exists('build/a/base/out'),false);assert.equal(f.exists('build/b/base/out'),true);
  ok(await f.run(['build','a','b','-j','2']));await f.put('jmake.js',config(false));ok(await f.run(['clean']));
  assert.equal(f.exists('build/a/base/out'),true);assert.equal(f.exists('build/b/base/out'),true);assert.equal(await f.text('source'),'keep\n');
});

test('P1 clean --all-profiles includes base and variants while preserving other targets', {concurrency: false}, async t => {
  const f=await fixture(t,'clean-all-profiles',{'source':'profiles\n','jmake.js':`export default({target})=>{
    const spec={resolve:ctx=>({outputs:[ctx.paths.targetDir+'/out'],rules:[{inputs:['source'],outputs:[ctx.paths.targetDir+'/out'],command:['sh','-ec','mkdir -p "$1"; cp source "$1/out"','copy',ctx.paths.targetDir]}]})};
    target('a',{...spec,defaultProfile:'debug',profiles:{debug:{}}});target('b',spec);};`});
  ok(await f.run(['build','a:','a:debug','b','-j','2']));ok(await f.run(['clean','a','--all-profiles']));
  assert.equal(f.exists('build/a/base/out'),false);assert.equal(f.exists('build/a/profiles/debug/out'),false);assert.equal(f.exists('build/b/base/out'),true);
});

test('P1 GCC depfile tracks a header path containing spaces, quote and dollar', {concurrency: false}, async t => {
  const f=await fixture(t,'depfile-special-path',{'src/source file.c':`#include "../inc/header '$.h"\nint fixture(void){return VALUE;}\n`,"inc/header '$.h":'#define VALUE 1\n',
    'jmake.js':`export default({rule,target})=>{rule({inputs:['src/source file.c'],outputs:['build/a/base/out.o'],depfile:'build/a/base/out.d',command:['gcc','-MMD','-MF','build/a/base/out.d','-c','src/source file.c','-o','build/a/base/out.o']});target('a',{outputs:['build/a/base/out.o']});};`});
  ok(await f.run(['--version'],{program:'gcc'}));ok(await f.run(['build','a','-j','2']));const original=await f.mtime('build/a/base/out.o'),bytes=await readFile(path.join(f.root,'build/a/base/out.o'));
  ok(await f.run(['build','a','-j','2']));const noop=await f.mtime('build/a/base/out.o');
  const [graph]=(await readdir(path.join(f.root,'build/.jmake'))).filter(file=>/^build-.*\.ninja$/.test(file));
  ok(await f.run(['-f',path.join(f.root,'build/.jmake',graph),'-t','deps'],{program:'ninja'}));
  await f.put("inc/header '$.h",'#define VALUE 2\n');ok(await f.run(['build','a','-j','2']));const changed=await f.mtime('build/a/base/out.o');
  await f.put('depfile-observations.json',JSON.stringify({original,noop,changed},null,2));
  assert.notEqual(changed,noop,'discovered header update did not rebuild');assert.notDeepEqual(await readFile(path.join(f.root,'build/a/base/out.o')),bytes,'header update did not affect object code');
  assert.equal(noop,original,'no-op recompiled because depfile paths were parsed incorrectly');
});

test('P1 an interrupted after effect stays unknown and a new request is separately recorded', {concurrency: false}, async t => {
  const f=await fixture(t,'after-effect-unknown',{'source':'after\n','pause-after':'','jmake.js':eventPrelude+`export default({rule,target})=>{rule(${copyRule('build/a/base/out')});target('a',{outputs:['build/a/base/out'],after:async()=>{log('effect');while(existsSync(new URL('./pause-after',import.meta.url)))await new Promise(resolve=>setTimeout(resolve,20));log('after.done');}});};`});
  const active=f.start(['build','a','-j','2']);const deadline=Date.now()+6000;
  while(!(await f.lines('events')).includes('effect')&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));
  if(!(await f.lines('events')).includes('effect')){try{process.kill(-active.child.pid,'SIGKILL');}catch{}const r=await active.done;assert.fail('after did not start: '+r.stderr);}
  active.child.kill('SIGKILL');assert.equal((await active.done).signal,'SIGKILL');
  const requestDir=path.join(f.root,'build/.jmake/requests');const [request]=await readdir(requestDir);assert.ok(request);
  const journalPath=path.join(requestDir,request,'result.json');const interrupted=JSON.parse(await readFile(journalPath,'utf8'));assert.equal(interrupted.instances['a:'].lifecycle,'unknown');
  await f.put('interrupted-journal.json',JSON.stringify(interrupted,null,2));await rm(path.join(f.root,'pause-after'));ok(await f.run(['build','a','-j','2']));
  assert.equal((await f.lines('events')).filter(e=>e==='effect').length,2);assert.equal((await f.lines('events')).filter(e=>e==='after.done').length,1);
  assert.equal(JSON.parse(await readFile(journalPath,'utf8')).instances['a:'].lifecycle,'unknown');assert.equal((await readdir(requestDir)).length,2);
});

// Deterministic fault windows use an isolated LD_PRELOAD shim, never product hooks.
// It pauses only a fixture-specific pending confirmation or recovery unlink.
const faultShim = String.raw`#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdlib.h>
#include <string.h>
#include <signal.h>
#include <fcntl.h>
#include <unistd.h>
static int stage(const char *s){const char *v=getenv("JMAKE_FAULT_STAGE");return v&&!strcmp(v,s);}
static void hit(void){const char *p=getenv("JMAKE_FAULT_MARKER");if(!p)return;int f=open(p,O_CREAT|O_TRUNC|O_WRONLY,0600);if(f>=0){write(f,"hit",3);close(f);}raise(SIGSTOP);}
int rename(const char *a,const char *b){static int(*real)(const char*,const char*);if(!real)real=dlsym(RTLD_NEXT,"rename");int match=strstr(a,"/pending/")&&strstr(b,"/confirmed/");if(match&&stage("before-confirm"))hit();int r=real(a,b);if(!r&&match&&stage("after-confirm"))hit();return r;}
static void after_unlink(const char *p,int result){const char *target=getenv("JMAKE_FAULT_TARGET");if(!result&&target&&!strcmp(p,target)&&stage("recovery-unlink"))hit();}
int unlink(const char *p){static int(*real)(const char*);if(!real)real=dlsym(RTLD_NEXT,"unlink");int r=real(p);after_unlink(p,r);return r;}
int unlinkat(int d,const char *p,int f){static int(*real)(int,const char*,int);if(!real)real=dlsym(RTLD_NEXT,"unlinkat");int r=real(d,p,f);after_unlink(p,r);return r;}
`;
async function waitForFault(f, active) {
  const deadline=Date.now()+6000;while(!f.exists('fault-hit')&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));
  if(!f.exists('fault-hit')){try{process.kill(-active.child.pid,'SIGKILL');}catch{}const result=await active.done;assert.fail('fault window was not reached: '+result.stderr);}
}
async function compileFaultShim(f) {await f.put('fault.c',faultShim);ok(await f.run(['-shared','-fPIC','fault.c','-ldl','-o','fault.so'],{program:'cc'}));}
function faultEnv(f, stage) {return {LD_PRELOAD:path.join(f.root,'fault.so'),JMAKE_FAULT_STAGE:stage,JMAKE_FAULT_MARKER:path.join(f.root,'fault-hit'),JMAKE_FAULT_TARGET:path.join(f.root,'build/a/base/one')};}

for(const window of ['before-confirm','after-confirm']) {
  test(`P1 killing the request ${window} never releases an unacknowledged consumer`, {concurrency:false}, async t=>{
    const f=await fixture(t,window,{'source':'complete\n','jmake.js':`export default({rule,target})=>{
      rule(${copyRule('build/stable/base/out')});
      rule({inputs:['source'],outputs:['build/a/base/one','build/a/base/two'],command:['sh','-ec','mkdir -p build/a/base; cp source build/a/base/one; cp source build/a/base/two']});
      rule({inputs:['build/a/base/one','build/a/base/two'],outputs:['build/a/base/end'],command:['sh','-ec','echo consumer >> consumers; cp build/a/base/two build/a/base/end']});
      target('a',{outputs:['build/a/base/end']});target('stable',{outputs:['build/stable/base/out']});};`});
    await compileFaultShim(f);ok(await f.run(['build','stable','-j','2']));const stable=await f.mtime('build/stable/base/out');
    const active=f.start(['build','a','stable','-j','2'],{env:faultEnv(f,window)});await waitForFault(f,active);
    assert.equal(f.exists('build/a/base/end'),false);assert.equal(f.exists('consumers'),false);active.child.kill('SIGKILL');assert.equal((await active.done).signal,'SIGKILL');
    ok(await f.run(['build','a','stable','-j','2']));assert.equal(await f.text('build/a/base/end'),'complete\n');assert.equal(await f.mtime('build/stable/base/out'),stable);assert.deepEqual(await f.lines('consumers'),['consumer']);
  });
}

test('P1 recovery interrupted after deleting one pending output converges on another retry', {concurrency:false}, async t=>{
  const f=await fixture(t,'recovery-twice',{'source':'complete\n','fail':'','jmake.js':`export default({rule,target})=>{
    rule({inputs:['source'],outputs:['build/a/base/one','build/a/base/two'],command:['sh','-ec','mkdir -p build/a/base; echo torn > build/a/base/one; echo torn > build/a/base/two; if test -e fail; then exit 7; fi; cp source build/a/base/one; cp source build/a/base/two']});target('a',{outputs:['build/a/base/one','build/a/base/two']});};`});
  await compileFaultShim(f);bad(await f.run(['build','a','-j','2']));await rm(path.join(f.root,'fail'));
  const active=f.start(['build','a','-j','2'],{env:faultEnv(f,'recovery-unlink')});await waitForFault(f,active);
  assert.equal(f.exists('build/a/base/one'),false);assert.equal(f.exists('build/a/base/two'),true);active.child.kill('SIGKILL');assert.equal((await active.done).signal,'SIGKILL');
  ok(await f.run(['build','a','-j','2']));assert.equal(await f.text('build/a/base/one'),'complete\n');assert.equal(await f.text('build/a/base/two'),'complete\n');
});

test('P1 packed CLI resolves its native runner from an isolated installation directory', {concurrency:false}, async t=>{
  const f=await fixture(t,'packed-cli',{'source':'packed\n','jmake.js':`export default({rule,target})=>{rule(${copyRule('build/a/base/out')});target('a',{outputs:['build/a/base/out']});};`});
  await mkdir(path.join(f.root,'package-output'));await mkdir(path.join(f.root,'installed'));
  const packed=await f.run(['pack','--ignore-scripts','--json','--pack-destination',path.join(f.root,'package-output')],{program:'npm',cwd:repo});ok(packed);
  const [metadata]=JSON.parse(packed.stdout);assert.ok(metadata.filename);
  ok(await f.run(['-xzf',path.join(f.root,'package-output',metadata.filename),'-C',path.join(f.root,'installed')],{program:'tar'}));
  const installedCLI=path.join(f.root,'installed/package/bin/jmake.mjs');
  ok(await f.run([installedCLI,'build','a','-j','2'],{program:process.execPath}));assert.equal(await f.text('build/a/base/out'),'packed\n');
  ok(await f.run([installedCLI,'version','--json'],{program:process.execPath}));
});

test('P1 GCC depfile preserves backslash-space, colon and hash header names', {concurrency:false}, async t=>{
  const names=['back\\ space.h','back\\slash.h','colon:name.h','hash#name.h'];
  const files={'src/main.c':names.map(name=>`#include "../inc/${name}"`).join('\n')+'\nint fixture(void){return V0+V1+V2+V3;}\n',
    'jmake.js':`export default({rule,target})=>{rule({inputs:['src/main.c'],outputs:['build/a/base/out.o'],depfile:'build/a/base/out.d',command:['gcc','-MMD','-MP','-MF','build/a/base/out.d','-c','src/main.c','-o','build/a/base/out.o']});target('a',{outputs:['build/a/base/out.o']});};`};
  names.forEach((name,index)=>files['inc/'+name]=`#define V${index} ${index}\n`);
  const f=await fixture(t,'depfile-make-escapes',files);const first=await f.run(['build','a','-j','2']);
  if(f.exists('build/a/base/out.d'))await f.put('observed-gcc.d',await f.text('build/a/base/out.d'));
  ok(first);const original=await f.mtime('build/a/base/out.o');ok(await f.run(['build','a','-j','2']));assert.equal(await f.mtime('build/a/base/out.o'),original);
  await f.put('inc/'+names[0],'#define V0 9\n');ok(await f.run(['build','a','-j','2']));assert.notEqual(await f.mtime('build/a/base/out.o'),original);
});
