import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync,execFileSync} from 'node:child_process';
import {ModuleManager} from '../../dist/core/modules.js';
import {execute} from '../../dist/core/context.js';
const cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
const ok=r=>assert.equal(r.status,0,r.stdout+'\n'+r.stderr);
const git=(root,...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const run=(root,args)=>spawnSync(process.execPath,[cli,'-P',root,...args],{encoding:'utf8'});
const context=projectDir=>({paths:{projectDir},signal:new AbortController().signal,log(){},update:false,exec:(program,args,options)=>execute(program,args,options)});
const config={install:{modules:{probe:'./tool'}}};
async function fixture(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-jmodules-lock-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 await fs.mkdir(path.join(root,'tool'));await fs.writeFile(path.join(root,'tool/package.json'),JSON.stringify({name:'probe',version:'1.0.0',type:'module',exports:'./index.js'}));
 await fs.writeFile(path.join(root,'tool/index.js'),`export const value='local';export const commands={probe:{run:()=>({value})}};`);
 await fs.writeFile(path.join(root,'jmake.js'),`export const install=${JSON.stringify(config.install)};`);
 return root;
}

test('jmodules 根锁可提交 Git，忽略私有目录后 fresh clone 按锁恢复且不污染根 Node 工程',async t=>{
 const root=await fixture(t),project=path.join(root,'project');await fs.mkdir(project);
 for(const name of ['tool','jmake.js'])await fs.cp(path.join(root,name),path.join(project,name),{recursive:true});
 const nodeManifest='{"name":"consumer","version":"9.0.0","type":"module"}\n',nodeLock='{"name":"consumer","lockfileVersion":3,"packages":{}}\n';
 await fs.writeFile(path.join(project,'package.json'),nodeManifest);await fs.writeFile(path.join(project,'package-lock.json'),nodeLock);
 await fs.writeFile(path.join(project,'.gitignore'),'.jmake/\n.jmake-lock\n');git(project,'init','-b','main');
 ok(run(project,['install']));const lock=await fs.readFile(path.join(project,'jmodules-lock.json'),'utf8'),data=JSON.parse(lock);
 assert.equal(data.lockfileVersion,3);assert.equal(data.packages[''].dependencies.probe,'file:../../tool');
 assert.equal(await fs.readFile(path.join(project,'package.json'),'utf8'),nodeManifest);assert.equal(await fs.readFile(path.join(project,'package-lock.json'),'utf8'),nodeLock);
 assert.equal(spawnSync('git',['-C',project,'check-ignore','--no-index','jmodules-lock.json']).status,1);git(project,'add','.');
 assert.equal(git(project,'ls-files','.jmake'),'');assert.equal(git(project,'ls-files','jmodules-lock.json'),'jmodules-lock.json');
 git(project,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','固定工程模块锁');
 const fresh=path.join(root,'fresh');execFileSync('git',['clone','--quiet',project,fresh]);await assert.rejects(fs.access(path.join(fresh,'.jmake')));
 const listed=JSON.parse(run(fresh,['install','--list','--json']).stdout);assert.equal(listed.lock,true);assert.equal(listed.modules[0].status,'pending');await assert.rejects(fs.access(path.join(fresh,'.jmake')));
 const result=run(fresh,['install']);ok(result);assert.match(result.stdout+result.stderr,/npm ci/);assert.deepEqual(JSON.parse(run(fresh,['probe','--json']).stdout),{value:'local'});
 assert.equal(await fs.readFile(path.join(fresh,'jmodules-lock.json'),'utf8'),lock);assert.equal(git(fresh,'status','--porcelain'),'');
});

test('模块根锁覆盖工作副本，变化或缺失撤销就绪，旧私有锁不能作为恢复入口',async t=>{
 const root=await fixture(t);ok(run(root,['install']));const lock=await fs.readFile(path.join(root,'jmodules-lock.json'),'utf8');
 await fs.writeFile(path.join(root,'.jmake/modules/package-lock.json'),'错误缓存');await fs.writeFile(path.join(root,'.jmake/modules/npm-shrinkwrap.json'),'错误优先锁');
 ok(run(root,['install']));assert.equal(await fs.readFile(path.join(root,'jmodules-lock.json'),'utf8'),lock);await assert.rejects(fs.access(path.join(root,'.jmake/modules/npm-shrinkwrap.json')));
 await fs.appendFile(path.join(root,'jmodules-lock.json'),'\n');const pending=run(root,['probe','--json']);assert.notEqual(pending.status,0);assert.match(pending.stderr,/jmodules-lock.json.*变化/);
 const before=await fs.stat(path.join(root,'jmodules-lock.json'),{bigint:true});const listing=JSON.parse(run(root,['install','--list','--json']).stdout);assert.equal(listing.modules[0].status,'pending');assert.equal((await fs.stat(path.join(root,'jmodules-lock.json'),{bigint:true})).mtimeNs,before.mtimeNs);
 ok(run(root,['install']));ok(run(root,['probe','--json']));await fs.rm(path.join(root,'jmodules-lock.json'));
 assert.notEqual(run(root,['probe','--json']).status,0);assert.equal(JSON.parse(run(root,['install','--list','--json']).stdout).lock,false);
 const installed=run(root,['install']);ok(installed);assert.match(installed.stdout+installed.stderr,/npm install/);await fs.access(path.join(root,'jmodules-lock.json'));
});

test('模块 npm 失败保留根锁，Installer 失败保留已准备锁并撤销 ready',async t=>{
 const root=await fixture(t),manager=new ModuleManager(root,config),ctx=context(root);await manager.install(ctx);
 const lock=await fs.readFile(path.join(root,'jmodules-lock.json'),'utf8');
 await assert.rejects(manager.install({...ctx,async exec(){await fs.writeFile(path.join(root,'.jmake/modules/package-lock.json'),'不完整的新锁');throw Error('NPM_INJECTED');}}),/NPM_INJECTED/);
 assert.equal(await fs.readFile(path.join(root,'jmodules-lock.json'),'utf8'),lock);await assert.rejects(fs.access(path.join(root,'.jmake/modules/ready.json')));
 await manager.install(ctx);
 await assert.rejects(new ModuleManager(root,{install:{...config.install,after(){throw Error('INSTALLER_INJECTED');}}}).install(ctx),/INSTALLER_INJECTED/);
 assert.equal(await fs.readFile(path.join(root,'jmodules-lock.json'),'utf8'),lock);await assert.rejects(fs.access(path.join(root,'.jmake/modules/ready.json')));
 await assert.rejects(new ModuleManager(root,{install:{...config.install,after:()=>fs.appendFile(path.join(root,'jmodules-lock.json'),'\n')}}).install(ctx),/安装处理器执行期间变化/);
 await assert.rejects(fs.access(path.join(root,'.jmake/modules/ready.json')));
});

test('模块根锁拒绝损坏或重定向，不借用缓存锁；空声明与依赖移除保持一致',async t=>{
 const root=await fixture(t),file=path.join(root,'jmodules-lock.json');ok(run(root,['install']));const lock=await fs.readFile(file,'utf8');
 for(const text of ['bad JSON','{}',JSON.stringify({lockfileVersion:3,packages:{'':{dependencies:[]}}})]){
  await fs.writeFile(file,text);const result=run(root,['install']);assert.notEqual(result.status,0);assert.match(result.stderr,/模块锁/);assert.equal(await fs.readFile(file,'utf8'),text);
 }
 await fs.writeFile(file,lock);const external=path.join(root,'external-lock');await fs.writeFile(external,lock);await fs.rm(file);await fs.symlink(external,file);
 const redirected=run(root,['install']);assert.notEqual(redirected.status,0);assert.match(redirected.stderr,/符号链接/);assert.equal(await fs.readFile(external,'utf8'),lock);
 await fs.rm(file);await fs.writeFile(file,lock);
 await new ModuleManager(root,{install:{modules:{}}}).install(context(root));assert.deepEqual(JSON.parse(await fs.readFile(file)).packages[''].dependencies??{},{});await assert.rejects(fs.access(path.join(root,'.jmake/modules/node_modules/probe')));
 const empty=path.join(root,'empty');await fs.mkdir(empty);await new ModuleManager(empty,{}).install(context(empty));await assert.rejects(fs.access(path.join(empty,'jmodules-lock.json')));
});
