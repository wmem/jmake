import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
const repo=path.resolve(import.meta.dirname,'../..'),cli=path.join(repo,'bin/jmake.mjs');
function git(dir,...args){return execFileSync('git',['-C',dir,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()}
async function source(root,name,files){const dir=path.join(root,name);await fs.mkdir(dir);git(dir,'init','-b','main');for(const [p,v] of Object.entries(files)){await fs.mkdir(path.dirname(path.join(dir,p)),{recursive:true});await fs.writeFile(path.join(dir,p),v)}git(dir,'add','.');git(dir,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture');return dir}
const run=(dir,args)=>spawnSync(process.execPath,[cli,'-P',dir,...args],{encoding:'utf8'});
const ok=r=>assert.equal(r.status,0,r.stdout+'\n'+r.stderr);
test('P3 spm真实递归Git和JS：首次失败不写锁，修复子先父后，普通锁恢复与显式更新',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-spm-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const child=await source(root,'child',{'file':'v1','jmake.js':`import {appendFileSync} from 'node:fs';export const install={spm:{init:ctx=>appendFileSync(ctx.paths.projectDir+'/events','child\\n')}};export default()=>{throw Error('不得执行子仓default')};`});
 const parent=await source(root,'parent',{'jmake.js':`import {appendFileSync,existsSync} from 'node:fs';export const install={spm:{dependencies:{child:${JSON.stringify(child+'#main')}},init:ctx=>{if(existsSync(ctx.paths.projectDir+'/fail'))throw Error('parent injected failure');appendFileSync(ctx.paths.projectDir+'/events','parent\\n')}}};`});
 const project=path.join(root,'project');await fs.mkdir(project);const config={version:1,dependencies:{parent:parent+'#main'}};
 await fs.writeFile(path.join(project,'jmake.js'),`export const install={spm:${JSON.stringify(config)}};export default()=>{throw Error('install不得default')}`);
 await fs.writeFile(path.join(project,'fail'),'');const failed=run(project,['install']);assert.notEqual(failed.status,0);assert.match(failed.stderr+failed.stdout,/parent injected failure/);await assert.rejects(fs.access(path.join(project,'spm-lock.json')));
 let state=JSON.parse(await fs.readFile(path.join(project,'.jmake/spm/state.json')));assert.equal(state.packages['deps/parent/deps/child'].initialized,true);assert.equal(state.packages['deps/parent'],undefined);
 await fs.rm(path.join(project,'fail'));ok(run(project,['install']));const lock=await fs.readFile(path.join(project,'spm-lock.json'),'utf8');assert.equal(JSON.parse(lock).version,1);assert.equal(JSON.parse(lock).packages['deps/parent'].commit,git(parent,'rev-parse','HEAD'));
 assert.equal(await fs.readFile(path.join(project,'events'),'utf8'),'child\nparent\n');

 const old=git(path.join(project,'deps/parent/deps/child'),'rev-parse','HEAD');await fs.writeFile(path.join(child,'file'),'v2');git(child,'add','.');git(child,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','v2');
 ok(run(project,['install']));assert.equal(git(path.join(project,'deps/parent/deps/child'),'rev-parse','HEAD'),old);assert.equal(await fs.readFile(path.join(project,'spm-lock.json'),'utf8'),lock);
 ok(run(project,['install','--update']));assert.equal(git(path.join(project,'deps/parent/deps/child'),'rev-parse','HEAD'),git(child,'rev-parse','HEAD'));assert.notEqual(await fs.readFile(path.join(project,'spm-lock.json'),'utf8'),lock);
});
test('P3 spm locked source offline, dirty protection and JS-only installation',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-spm-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const origin=await source(root,'origin',{source:'good'}),project=path.join(root,'project');await fs.mkdir(project);
 await fs.writeFile(path.join(project,'jmake.js'),`export const install={spm:{dependencies:{sample:${JSON.stringify(origin+'#main')}}}}`);
 ok(run(project,['install']));const lock=await fs.readFile(path.join(project,'spm-lock.json'),'utf8');await fs.rename(origin,origin+'-offline');ok(run(project,['install']));assert.equal(await fs.readFile(path.join(project,'spm-lock.json'),'utf8'),lock);
 await fs.writeFile(path.join(project,'deps/sample/source'),'dirty');const failed=run(project,['install']);assert.notEqual(failed.status,0);assert.match(failed.stderr,/本地修改/);assert.equal(await fs.readFile(path.join(project,'deps/sample/source'),'utf8'),'dirty');
});
test('P3 spm API：开发分支额外提交保护、no-dev保留、选择更新、status/clean/prune',async t=>{
 const {syncDependencies}=await import('../../dist/modules/spm/index.js');
 const {createContext}=await import('../../dist/core/context.js');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-spm-api-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const origin=await source(root,'origin',{source:'v1'}),dev=await source(root,'dev',{source:'dev'}),project=path.join(root,'project');await fs.mkdir(project);
 const config={branch:'working',dependencies:{sample:origin+'#main'},devDependencies:{dev:dev+'#main'}};
 const ctx=createContext({paths:{projectDir:project,buildRoot:path.join(project,'build')},target(){throw Error('not used')},use(){throw Error('not used')},build(){throw Error('not used')},managed(){throw Error('not used')},phase:'install'});
 await syncDependencies(config,ctx);assert.equal(git(path.join(project,'deps/sample'),'branch','--show-current'),'working');
 const snapshot=await fs.readFile(path.join(project,'spm-lock.json'),'utf8');const state=await fs.readFile(path.join(project,'.jmake/spm/state.json'),'utf8');
 const status=await syncDependencies(config,ctx,{action:'status'});assert.equal(status.status,'success');assert.equal(await fs.readFile(path.join(project,'spm-lock.json'),'utf8'),snapshot);assert.equal(await fs.readFile(path.join(project,'.jmake/spm/state.json'),'utf8'),state);
 await fs.writeFile(path.join(project,'deps/sample/local'),'mine');git(path.join(project,'deps/sample'),'add','.');git(path.join(project,'deps/sample'),'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','local');const local=git(path.join(project,'deps/sample'),'rev-parse','HEAD');
 await assert.rejects(syncDependencies(config,ctx,{update:true,force:true}),/额外|分叉/);assert.equal(git(path.join(project,'deps/sample'),'rev-parse','HEAD'),local);assert.equal(await fs.readFile(path.join(project,'spm-lock.json'),'utf8'),snapshot);
 // 本测试自己创建的本地提交恢复到旧锁，然后验证原clean/no-dev行为。
 git(path.join(project,'deps/sample'),'reset','--hard',JSON.parse(snapshot).packages['deps/sample'].commit);
 await syncDependencies(config,ctx,{noDev:true});assert.equal(await fs.readFile(path.join(project,'spm-lock.json'),'utf8'),snapshot);
 await syncDependencies(config,ctx,{action:'clean',noDev:true});await assert.rejects(fs.access(path.join(project,'deps/sample')));await fs.access(path.join(project,'deps/dev'));assert.equal(await fs.readFile(path.join(project,'spm-lock.json'),'utf8'),snapshot);
 await syncDependencies(config,ctx);await syncDependencies({branch:'working',dependencies:{}},ctx,{action:'prune',noDev:true});await assert.rejects(fs.access(path.join(project,'deps/sample')));await fs.access(path.join(project,'deps/dev'));
 const pruned=JSON.parse(await fs.readFile(path.join(project,'spm-lock.json'),'utf8'));assert.equal(pruned.packages['deps/sample'],undefined);assert.equal(pruned.packages['deps/dev'].dev,true);
});

test('SPM 只使用 JS 配置和新锁，不读取旧清单、旧锁或 Lua 脚本',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-spm-js-only-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const origin=await source(root,'origin',{'source':'good','xspm.json':'invalid old manifest','xspm.lua':'error("旧脚本不得执行")'}),project=path.join(root,'project');await fs.mkdir(project);
 await fs.writeFile(path.join(project,'xspm.json'),'invalid old root');await fs.writeFile(path.join(project,'xspm-lock.json'),'invalid old lock');
 await fs.writeFile(path.join(project,'jmake.js'),`export const install={spm:{dependencies:{sample:{git:${JSON.stringify(origin)},ref:'main'}}}};`);
 ok(run(project,['install']));assert.equal(await fs.readFile(path.join(project,'xspm-lock.json'),'utf8'),'invalid old lock');assert.equal(await fs.readFile(path.join(project,'deps/sample/source'),'utf8'),'good');await fs.access(path.join(project,'spm-lock.json'));await assert.rejects(fs.access(path.join(project,'.xspm')));
 for(const config of [{package:'old'},{dependencies:{sample:{source:origin+'#main'}}},{dependencies:{sample:{url:origin,ref:'main'}}}]){
  await fs.writeFile(path.join(project,'jmake.js'),`export const install={spm:${JSON.stringify(config)}};`);assert.notEqual(run(project,['install']).status,0);
 }
 // 子仓函数字段也必须在序列化前校验，不能被 JSON 静默省略。
 await fs.writeFile(path.join(origin,'jmake.js'),'export const install={spm:{unknownInit(){}}};');git(origin,'add','.');git(origin,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','无效配置负例');
 await fs.writeFile(path.join(project,'jmake.js'),`export const install={spm:{dependencies:{sample:${JSON.stringify(origin+'#main')}}}};`);
 const invalid=run(project,['install','--update']);assert.notEqual(invalid.status,0);assert.match(invalid.stderr,/unknownInit/);
 // 上一次 checkout 到无效配置后，也能从来源的新提交修复，不要求手动清理工作区。
 await fs.writeFile(path.join(origin,'jmake.js'),'export const install={spm:{}};');git(origin,'add','.');git(origin,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','修复无效配置');
 ok(run(project,['install','--update']));
});

test('SPM 同进程更新后读取新的 JS 配置及其 import，不复用旧初始化函数',async t=>{
 const {syncDependencies}=await import('../../dist/modules/spm/index.js'),{createContext}=await import('../../dist/core/context.js');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-spm-config-update-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const origin=await source(root,'origin',{'package.json':'{"type":"module"}','init.mjs':"export const value='one';",'jmake.js':"import {appendFileSync} from 'node:fs';import {value} from './init.mjs';export const install={modules:{uninstalled:'package-that-must-not-install'},spm:{init:ctx=>appendFileSync(ctx.paths.projectDir+'/events',value+'\\n')}};export default()=>{throw Error('default不得运行')};"}),project=path.join(root,'project');await fs.mkdir(project);
 const ctx=createContext({paths:{projectDir:project,buildRoot:path.join(project,'build')},phase:'install',target(){throw Error('not used')},use(){throw Error('not used')},build(){throw Error('not used')},managed(){throw Error('not used')}}),config={dependencies:{sample:origin+'#main'}};
 await syncDependencies(config,ctx);await fs.writeFile(path.join(origin,'init.mjs'),"export const value='two';");git(origin,'add','.');git(origin,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','更新初始化');
 await syncDependencies(config,ctx,{update:true});assert.equal(await fs.readFile(path.join(project,'events'),'utf8'),'one\ntwo\n');await assert.rejects(fs.access(path.join(project,'deps/sample/.jmake/modules')));
});

test('根 spm-lock.json 可在忽略 .jmake 的工程提交，fresh clone 仍恢复锁定提交',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-spm-root-lock-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const origin=await source(root,'origin',{source:'v1','jmake.js':`import {writeFileSync} from 'node:fs';export const install={spm:{init:ctx=>writeFileSync(ctx.paths.projectDir+'/.jmake/prepared',ctx.commit)}};`});
 const pinned=git(origin,'rev-parse','HEAD');
 const project=await source(root,'project',{'.gitignore':'.jmake/\n.jmake-lock\ndeps/\n','jmake.js':`export const install={spm:{dependencies:{sample:${JSON.stringify(origin+'#main')}}}};`});
 ok(run(project,['install']));const lock=await fs.readFile(path.join(project,'spm-lock.json'),'utf8');
 assert.equal(git(project,'check-ignore','.jmake/spm/state.json'),'.jmake/spm/state.json');
 assert.equal(spawnSync('git',['-C',project,'check-ignore','--no-index','spm-lock.json']).status,1);
 git(project,'add','spm-lock.json');assert.equal(git(project,'ls-files','spm-lock.json'),'spm-lock.json');assert.equal(git(project,'ls-files','.jmake'),'');
 git(project,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','提交根目录依赖锁');
 await fs.writeFile(path.join(origin,'source'),'v2');git(origin,'add','.');git(origin,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','移动依赖分支');
 const latest=git(origin,'rev-parse','HEAD');assert.notEqual(latest,pinned);
 const fresh=path.join(root,'fresh');execFileSync('git',['clone','--quiet',project,fresh],{stdio:['ignore','pipe','pipe']});
 await assert.rejects(fs.access(path.join(fresh,'.jmake')));ok(run(fresh,['install']));
 assert.equal(git(path.join(fresh,'deps/sample'),'rev-parse','HEAD'),pinned);assert.equal(await fs.readFile(path.join(fresh,'spm-lock.json'),'utf8'),lock);
 assert.equal(await fs.readFile(path.join(fresh,'.jmake/prepared'),'utf8'),pinned);assert.equal(git(fresh,'status','--porcelain'),'');
 ok(run(fresh,['install','--update']));assert.equal(git(path.join(fresh,'deps/sample'),'rev-parse','HEAD'),latest);
 assert.equal(git(fresh,'status','--porcelain'),'M spm-lock.json');await assert.rejects(fs.access(path.join(fresh,'.jmake/spm/lock.json')));
});

test('SPM 忽略旧 .jmake 锁，拒绝新锁重定向及依赖占用锁路径',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-spm-lock-paths-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const origin=await source(root,'origin',{source:'good'});
 const fixture=async(name,entry=origin+'#main')=>{const dir=path.join(root,name);await fs.mkdir(dir);await fs.writeFile(path.join(dir,'jmake.js'),`export const install={spm:{dependencies:{sample:${JSON.stringify(entry)}}}};`);return dir;};
 const old=await fixture('old');await fs.mkdir(path.join(old,'.jmake/spm'),{recursive:true});await fs.writeFile(path.join(old,'.jmake/spm/lock.json'),'旧路径不得读取');
 ok(run(old,['install']));assert.equal(await fs.readFile(path.join(old,'.jmake/spm/lock.json'),'utf8'),'旧路径不得读取');assert.equal(JSON.parse(await fs.readFile(path.join(old,'spm-lock.json'))).version,1);
 const linked=await fixture('linked'),external=path.join(root,'external-lock.json');await fs.writeFile(external,'外部内容不得读取或覆盖');await fs.symlink(external,path.join(linked,'spm-lock.json'));
 const refused=run(linked,['install']);assert.notEqual(refused.status,0);assert.match(refused.stderr,/拒绝重定向路径/);assert.equal(await fs.readFile(external,'utf8'),'外部内容不得读取或覆盖');await assert.rejects(fs.access(path.join(linked,'deps')));
 for(const [name,installPath] of [['exact','spm-lock.json'],['nested','spm-lock.json/child']]){
  const project=await fixture(name,{git:origin,ref:'main',path:installPath});const result=run(project,['install']);assert.notEqual(result.status,0);assert.match(result.stderr,/依赖路径与成功锁冲突/);await assert.rejects(fs.access(path.join(project,'spm-lock.json')));
 }
});
