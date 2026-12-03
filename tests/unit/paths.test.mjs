import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {jmake as api} from '../../dist/index.js';
import {pathContext,withPathContext,currentPathContext} from '../../dist/core/paths.js';
import {Registry} from '../../dist/core/registry.js';
import {ModuleManager} from '../../dist/core/modules.js';

const startup=process.cwd(),script=import.meta.dirname;
test('路径 API 区分三种基准，保留绝对路径和通配符，不要求文件存在',()=>{
 const scope={projectDir:path.resolve('/tmp/工程 # %'),cwd:startup};
 withPathContext(scope,()=>{
  assert.strictEqual(globalThis.jmake,api);assert.equal(api.projectDir(),scope.projectDir);assert.equal(api.cwd(),startup);assert.equal(api.scriptDir(),script);
  assert.equal(api.projectPath('src/**/*.c'),path.join(scope.projectDir,'src/**/*.c'));
  assert.equal(api.scriptPath('../fixtures'),path.resolve(script,'../fixtures'));
  assert.equal(api.cwdPath('missing/file'),path.join(startup,'missing/file'));
  for(const fn of [api.projectPath,api.scriptPath,api.cwdPath]){
   assert.equal(fn('/tmp/shared/../absolute.c'),'/tmp/absolute.c');assert.throws(()=>fn(null),/字符串/);assert.throws(()=>fn('x\0y'),/NUL/);
  }
  assert.equal(api.projectPath(''),scope.projectDir);
  assert.throws(()=>{globalThis.jmake={}},TypeError);assert.throws(()=>{api.cwd=()=>''},TypeError);
 });
 assert.equal(currentPathContext(),undefined);assert.throws(()=>api.projectDir(),/没有工程上下文/);assert.throws(()=>api.cwd(),/没有工程上下文/);
});

test('异步并发、嵌套工程及异常恢复不串用目录；借出的函数读取当前调用上下文',async()=>{
 const paths=await Promise.all(['one','two'].map((name,index)=>withPathContext({projectDir:path.resolve('/tmp',name),cwd:path.resolve('/tmp/start',name)},async()=>{
  const project=api.projectDir();await new Promise(resolve=>setTimeout(resolve,index?1:15));
  assert.equal(api.projectDir(),project);
  assert.throws(()=>withPathContext({projectDir:'/tmp/nested',cwd:'/tmp/nested-start'},()=>{assert.equal(api.projectDir(),'/tmp/nested');throw Error('嵌套失败')}),/嵌套失败/);
  assert.equal(api.projectDir(),project);assert.equal(pathContext('/tmp/next').cwd,api.cwd());
  return [api.projectDir(),api.cwd()];
 })));
 assert.deepEqual(paths,[['/tmp/one','/tmp/start/one'],['/tmp/two','/tmp/start/two']]);assert.equal(currentPathContext(),undefined);
});

test('程序化 Registry 与 ModuleManager 的延迟回调按各自工程执行',async()=>{
 const registries=['one','two'].map(name=>{
  const project=path.resolve('/tmp/registry',name),modules=new ModuleManager(project,{});
  const registry=new Registry(project,{async default({target}){
   await Promise.resolve();assert.equal(api.projectDir(),project);
   target('test',{async dependencies(){await Promise.resolve();assert.equal(api.projectDir(),project);return []},async resolve(){await Promise.resolve();return {outputs:[api.projectPath('build/result')],metadata:{project:api.projectDir()}}}});
  }},n=>modules.use(n));return registry;
 });
 const result=await Promise.all(registries.map(async registry=>{await registry.configure();return registry.resolve(await registry.select())}));
 for(const plan of result)assert.equal(plan.instances[0].metadata.project,plan.projectDir);
 assert.equal(currentPathContext(),undefined);
});

test('发行类型入口同时声明全局与具名路径 API，并拒绝错误类型和方法覆盖',()=>{
 const root=path.resolve(import.meta.dirname,'../..');
 const result=spawnSync(process.execPath,[path.join(root,'node_modules/typescript/bin/tsc'),'--noEmit','--strict','--target','ES2022','--module','NodeNext','--moduleResolution','NodeNext',path.join(root,'tests/fixtures/path-api-types.mts')],{encoding:'utf8'});
 assert.equal(result.status,0,result.stdout+'\n'+result.stderr);
});
