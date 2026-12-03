import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {prepareDTC,dtcRules,dtcTarget,evaluate,query,prepareGeneration,commands} from '../../dist/modules/dtc/index.js';
import {cleanGraph} from '../../dist/core/graph.js';
import {withPhase} from '../../dist/core/phases.js';
const repo=path.resolve(import.meta.dirname,'../..'),cli=path.join(repo,'bin/jmake.mjs');
const ok=result=>assert.equal(result.status,0,result.stdout+'\n'+result.stderr);
const bad=(result,pattern)=>{assert.equal(result.status,1,result.stdout+'\n'+result.stderr);assert.match(result.stderr,pattern);};
const exists=file=>fs.stat(file).then(()=>true,()=>false);
const mtime=async file=>String((await fs.stat(file,{bigint:true})).mtimeNs);
const data=value=>`export default {enable:true,match:'*.tpl',value:${JSON.stringify(value)}};`;
async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-dtc-groups-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const put=async(file,text)=>{await fs.mkdir(path.dirname(path.join(root,file)),{recursive:true});await fs.writeFile(path.join(root,file),text);};
 await put('package.json','{"type":"module"}');await put('app.mjs',data(1));await put('boot.mjs',data(2));await put('value.tpl','{{ value }}');
 const groups={app:{data:'app.mjs',tpl:[{files:['value.tpl'],out:'build/app/value.h'}],debugDataOut:'build/app/data.json',debugMatchOut:'build/app/match.json'},boot:{data:'boot.mjs',tpl:[{files:['value.tpl'],out:'build/boot/value.h'}]}};
 const config=async(value=groups,targets='')=>put('jmake.js',`import {appendFileSync} from 'node:fs';export const dtc=${JSON.stringify(value)};export const beforeBuild=()=>appendFileSync(new URL('./hooks',import.meta.url),'before');export const afterBuild=()=>appendFileSync(new URL('./hooks',import.meta.url),'after');export default async api=>{${targets}};`);
 const run=args=>spawnSync(process.execPath,[cli,'-P',root,...args],{encoding:'utf8',maxBuffer:16*1024*1024});
 await config();return {root,put,groups,config,run,file:file=>path.join(root,file)};
}

test('DTC CLI 单组/全部组查询和计划保持固定分组结构、只读且不执行 Hook',async t=>{
 const f=await fixture(t);
 for(const [args,names]of [[['app'],['app']],[[],['app','boot']]]){
  const query=f.run(['dtc',...args,'--query','value','--json']);ok(query);const values=JSON.parse(query.stdout).groups;assert.deepEqual(Object.keys(values),names);assert.equal(values.app,1);if(!args.length)assert.equal(values.boot,2);
  const plan=f.run(['dtc',...args,'--plan','--json']);ok(plan);const p=JSON.parse(plan.stdout);assert.deepEqual(Object.keys(p.groups),names);assert.equal(p.rules.length,names.length);assert.deepEqual(p.rules,p.groups.app.rules.concat(args.length?[]:p.groups.boot.rules));
 }
 assert.equal(await exists(f.file('build')),false);assert.equal(await exists(f.file('.jmake')),false);assert.equal(await exists(f.file('hooks')),false);
 const one=f.run(['dtc','app','--json']);ok(one);assert.deepEqual(Object.keys(JSON.parse(one.stdout).groups),['app']);assert.equal(await fs.readFile(f.file('build/app/value.h'),'utf8'),'1');assert.equal(await exists(f.file('build/boot')),false);
 const all=f.run(['dtc','--json']);ok(all);assert.deepEqual(Object.keys(JSON.parse(all.stdout).groups),['app','boot']);assert.equal(await fs.readFile(f.file('build/boot/value.h'),'utf8'),'2');assert.equal(await exists(f.file('hooks')),false);
});

test('生成 API 单组选择、独立 Worker、全部组与低层单组 API 各自保持职责',async t=>{
 const f=await fixture(t);await f.put('common.mjs','dtc_get_root().calls=(dtc_get_root().calls??0)+1;');
 await f.put('app.mjs',"import './common.mjs';"+data(1));await f.put('boot.mjs',"import './common.mjs';"+data(2));
 const options={projectDir:f.root},prepared=await prepareDTC(f.groups,options);assert.deepEqual(Object.keys(prepared.groups),['app','boot']);assert.equal(prepared.groups.app.tree.calls,1);assert.equal(prepared.groups.boot.tree.calls,1);assert.equal(prepared.rules.length,2);
 assert.deepEqual(prepared.rules,await dtcRules(f.groups,options));const selected=await prepareDTC(f.groups,{...options,group:'boot'});assert.deepEqual(Object.keys(selected.groups),['boot']);assert.deepEqual(selected.rules,[prepared.rules[1]]);
 assert.equal((await evaluate(f.groups.app,options)).value,1);assert.equal(await query(f.groups.boot,'value',options),2);assert.equal((await prepareGeneration(f.groups.app,options)).files[0].content,'1');assert.equal(await exists(f.file('build')),false);
 await f.put('boot.mjs',"throw Error('UNSELECTED_BOOT');");assert.equal((await prepareDTC(f.groups,{...options,group:'app'})).groups.app.tree.value,1);
 for(const flags of [[],['--query','value'],['--plan']])ok(f.run(['dtc','app',...flags,'--json']));
 const spec=dtcTarget(async ctx=>{assert.equal(ctx.profile,'debug');return f.groups;},{group:'app'});const result=await spec.resolve({profile:'debug',paths:{projectDir:f.root},signal:new AbortController().signal});assert.deepEqual(result.outputs,prepared.groups.app.outputs);assert.equal(result.artifacts.primary,prepared.groups.app.outputs[0]);assert.equal(result.artifacts.output2,prepared.groups.app.outputs[1]);
});

test('非法名称、未知/多余参数、空配置和旧扁平生成接口在执行前明确拒绝',async t=>{
 const f=await fixture(t);await f.put('app.mjs',"throw Error('SHOULD_NOT_EVALUATE');");
 for(const [args,pattern]of [[['missing'],/未知 DTC 组 missing.*app.*boot/],[['app','boot'],/最多指定一个/],[['*'],/非法 DTC 组名/],[['../app'],/非法 DTC 组名/],[['app:debug'],/非法 DTC 组名/]])bad(f.run(['dtc',...args]),pattern);
 for(const group of ['',null,3,[],{},'../app'])await assert.rejects(prepareDTC(f.groups,{projectDir:f.root,group}),/非法 DTC 组名/);
 for(const groups of [{},[],null,f.groups.app]){await f.config(groups);bad(f.run(['dtc']),/命名|分组|至少包含/);await assert.rejects(dtcRules(groups,{projectDir:f.root}),/命名|分组|至少包含/);}
 assert.equal(await exists(f.file('build')),false);
});

test('全部组先准备再写入，后续组模板错误不会发布前一组',async t=>{
 const f=await fixture(t);await f.put('bad.tpl','{{ missing.field }}');f.groups.boot.tpl[0].files=['bad.tpl'];await f.config();bad(f.run(['dtc']),/DTC 组 boot.*bad.tpl/);assert.equal(await exists(f.file('build/app')),false);assert.equal(await exists(f.file('build/boot')),false);
});

test('跨组普通/调试输出按规范路径判重并报告组名，查询仍只读数据',async t=>{
 const f=await fixture(t);f.groups.boot.tpl[0].out='build/app/../app/value.h';await f.config();
 for(const args of [[],['--plan']])bad(f.run(['dtc',...args]),/重复输出.*value.h.*app.*boot/);
 await assert.rejects(dtcRules(f.groups,{projectDir:f.root}),/重复输出.*app.*boot/);ok(f.run(['dtc','--query','value','--json']));assert.equal(await exists(f.file('build')),false);
 f.groups.boot.tpl[0].out='build/app/data.json';await f.config();bad(f.run(['dtc']),/重复输出.*data.json.*app.*boot/);
});

test('不同组即使配置完全相同，也不能跨请求接管同一输出',async t=>{
 const f=await fixture(t);f.groups.boot=structuredClone(f.groups.app);await f.config();ok(f.run(['dtc','app']));const ownership=await fs.readFile(f.file('build/.jmake/ownership.json'),'utf8'),stamp=await mtime(f.file('build/app/value.h'));
 bad(f.run(['dtc','boot']),/producer conflict/);assert.equal(await fs.readFile(f.file('build/.jmake/ownership.json'),'utf8'),ownership);assert.equal(await mtime(f.file('build/app/value.h')),stamp);
});

test('全部组先检查历史冲突，后续组被其他 Target 占用时前一组不写入',async t=>{
 const f=await fixture(t);await f.config(f.groups,"api.target('external',{outputs:['build/boot/value.h'],rules:[{outputs:['build/boot/value.h'],command:[process.execPath,'-e',\"require('fs').writeFileSync('build/boot/value.h','external')\"]}]});");
 ok(f.run(['dtc','app']));ok(f.run(['build','external']));const owners=await fs.readFile(f.file('build/.jmake/ownership.json'),'utf8');await f.put('app.mjs',data(3));bad(f.run(['dtc']),/producer conflict.*boot/);assert.equal(await fs.readFile(f.file('build/app/value.h'),'utf8'),'1');assert.equal(await fs.readFile(f.file('build/.jmake/ownership.json'),'utf8'),owners);ok(f.run(['dtc','app']));assert.equal(await fs.readFile(f.file('build/app/value.h'),'utf8'),'3');
});

test('命令和 Target 共用规则，首次 C 构建、增量/旧输入成员和分组清理保留正确引用',async t=>{
 const f=await fixture(t);await f.put('value.tpl','#define VALUE {{ value }}\n');await f.put('main.c','#include "value.h"\n#include <stdio.h>\nint main(void){printf("%d\\n",VALUE);return 0;}\n');
 const targets="const {dtcTarget}=await api.use('@jmake/dtc');const {binary}=await api.use('@jmake/c');api.target('app-generated',{...dtcTarget(dtc,{group:'app'}),default:false});api.target('app',binary({deps:['app-generated'],files:['main.c'],includes:['build/app'],headers:['build/app/value.h']}));";await f.config(f.groups,targets);
 ok(f.run(['build','app','-j','4','--json']));assert.equal(await exists(f.file('build/boot')),false);const executable=f.file('build/app/base/app');assert.equal(spawnSync(executable,{encoding:'utf8'}).stdout,'1\n');
 const stamp=await mtime(f.file('build/app/value.h'));ok(f.run(['dtc','app']));assert.equal(await mtime(f.file('build/app/value.h')),stamp);const hooks=await fs.readFile(f.file('hooks'),'utf8');ok(f.run(['dtc','boot']));const bootStamp=await mtime(f.file('build/boot/value.h'));assert.equal(await fs.readFile(f.file('hooks'),'utf8'),hooks);
 await f.put('app.mjs',data(3));ok(f.run(['dtc','app']));ok(f.run(['build','app','--json']));assert.equal(spawnSync(executable,{encoding:'utf8'}).stdout,'3\n');assert.equal(await mtime(f.file('build/boot/value.h')),bootStamp);
 const before=await mtime(executable);await f.put('older','input');await fs.utimes(f.file('older'),1,1);f.groups.app.inputs=['older'];await f.config(f.groups,targets);ok(f.run(['dtc','app']));ok(f.run(['build','app']));assert.equal(await mtime(executable),before);
 ok(f.run(['clean','app']));ok(f.run(['clean','app-generated']));assert.equal(await exists(f.file('build/app/value.h')),true);
 await cleanGraph(f.root,'build',['dtc-command/app']);assert.equal(await exists(f.file('build/app/value.h')),false);assert.equal(await exists(f.file('build/app/data.json')),false);assert.equal(await mtime(f.file('build/boot/value.h')),bootStamp);
});

test('组执行失败保留前面成功的组、停止后续组，修复后可恢复',async t=>{
 const f=await fixture(t);await f.put('counter','0');await f.put('allowed.mjs','export default {extra:true};');await f.put('runtime.mjs','export default {extra:true};');
 await f.put('boot.mjs',`import {readFileSync,writeFileSync} from 'node:fs';const file=new URL('./counter',import.meta.url),count=Number(readFileSync(file,'utf8'));writeFileSync(file,String(count+1));dtc_include(count===0?'./allowed.mjs':'./runtime.mjs');${data(2)}`);
 f.groups.boot.inputs=['counter'];f.groups.last={...structuredClone(f.groups.app),tpl:[{files:['value.tpl'],out:'build/last/value.h'}],debugDataOut:undefined,debugMatchOut:undefined};await f.config();const failure=f.run(['dtc']);bad(failure,/boot/);assert.match(failure.stderr,/dtc\["boot"\]\.inputs/);assert.equal(await fs.readFile(f.file('build/app/value.h'),'utf8'),'1');assert.equal(await exists(f.file('build/boot/value.h')),false);assert.equal(await exists(f.file('build/last')),false);
 const stamp=await mtime(f.file('build/app/value.h'));await f.put('counter','0');f.groups.boot.inputs.push('runtime.mjs');await f.config();ok(f.run(['dtc']));assert.equal(await mtime(f.file('build/app/value.h')),stamp);assert.equal(await fs.readFile(f.file('build/boot/value.h'),'utf8'),'2');assert.equal(await fs.readFile(f.file('build/last/value.h'),'utf8'),'1');
});

test('分组 API 安全处理特殊对象键，并保留取消原因和生成 API 类型边界',async t=>{
 const f=await fixture(t),groups=Object.fromEntries([['__proto__',f.groups.app]]);const prepared=await prepareDTC(groups,{projectDir:f.root});assert.equal(Object.getPrototypeOf(prepared.groups),Object.prototype);assert.equal(prepared.groups.__proto__.tree.value,1);
 const reason=Error('取消分组准备'),controller=new AbortController();controller.abort(reason);await assert.rejects(prepareDTC(f.groups,{projectDir:f.root,signal:controller.signal}),error=>error===reason);
 const result=spawnSync(process.execPath,[path.join(repo,'node_modules/typescript/bin/tsc'),'--noEmit','--strict','--target','ES2022','--module','NodeNext','--moduleResolution','NodeNext',path.join(repo,'tests/fixtures/dtc-groups-types.mts')],{encoding:'utf8'});ok(result);
});

test('分组命令在配置/规划阶段拒绝写入，恢复和取锁也不会提前执行',async t=>{
 const f=await fixture(t);let entered=false;const ctx={args:[],options:{},paths:{projectDir:f.root,buildRoot:f.file('build')},signal:new AbortController().signal,withProjectLock(){entered=true;throw Error('不应取锁');}};
 for(const phase of ['planning','configuration'])await assert.rejects(withPhase(phase,()=>commands.dtc.run(ctx,f.groups)),/Managed writes are not allowed/);
 assert.equal(entered,false);assert.equal(await exists(f.file('.jmake')),false);assert.equal(await exists(f.file('build')),false);
});
