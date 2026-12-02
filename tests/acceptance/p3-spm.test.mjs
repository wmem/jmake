import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
const repo=path.resolve(import.meta.dirname,'../..'),cli=path.join(repo,'bin/jmake.mjs');
// Keep legacy assertions against the actual read-only checkout when this suite
// runs from an isolated worktree rather than the original tools layout.
const oldXspm=process.env.JMAKE_OLD_XSPM??path.resolve(repo,'../../xmake/xspm');
function git(dir,...args){return execFileSync('git',['-C',dir,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()}
async function source(root,name,files){const dir=path.join(root,name);await fs.mkdir(dir);git(dir,'init','-b','main');for(const [p,v] of Object.entries(files)){await fs.mkdir(path.dirname(path.join(dir,p)),{recursive:true});await fs.writeFile(path.join(dir,p),v)}git(dir,'add','.');git(dir,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture');return dir}
const run=(dir,args)=>spawnSync(process.execPath,[cli,'-P',dir,...args],{encoding:'utf8'});
const ok=r=>assert.equal(r.status,0,r.stdout+'\n'+r.stderr);
test('P3 spm真实递归Git和Lua：首次失败不写锁，修复子先父后，普通锁恢复与显式更新',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-spm-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const child=await source(root,'child',{'file':'v1','xspm.lua':`function on_install(ctx)\n local f=io.open(path.join(ctx.projectdir,"events"), "a"); f:write("child\\n"); f:close()\nend\n`});
 const parent=await source(root,'parent',{'xspm.json':JSON.stringify({version:1,dependencies:{child:child+'#main'}}),'xspm.lua':`function on_install(ctx)\n assert(not os.isfile(path.join(ctx.projectdir,"fail")), "parent injected failure")\n local f=io.open(path.join(ctx.projectdir,"events"), "a"); f:write("parent\\n"); f:close()\nend\n`});
 const project=path.join(root,'project');await fs.mkdir(project);const config={version:1,dependencies:{parent:parent+'#main'}};
 await fs.writeFile(path.join(project,'jmake.js'),`export const install={spm:${JSON.stringify(config)}};export default()=>{throw Error('install不得default')}`);
 await fs.writeFile(path.join(project,'fail'),'');const failed=run(project,['install']);assert.notEqual(failed.status,0);assert.match(failed.stderr+failed.stdout,/parent injected failure/);await assert.rejects(fs.access(path.join(project,'xspm-lock.json')));
 let state=JSON.parse(await fs.readFile(path.join(project,'.xspm/state/packages.json')));assert.equal(state.packages['deps/parent/deps/child'].initialized,true);assert.equal(state.packages['deps/parent'],undefined);
 await fs.rm(path.join(project,'fail'));ok(run(project,['install']));const lock=await fs.readFile(path.join(project,'xspm-lock.json'),'utf8');assert.equal(JSON.parse(lock).version,1);assert.equal(JSON.parse(lock).packages['deps/parent'].commit,git(parent,'rev-parse','HEAD'));
 assert.equal(await fs.readFile(path.join(project,'events'),'utf8'),'child\nparent\n');
 const oldTool=path.join(root,'old-spm');await fs.mkdir(oldTool);
 const archive=execFileSync('git',['-C',oldXspm,'archive','HEAD']);execFileSync('tar',['-x','-C',oldTool],{input:archive});
 await fs.writeFile(path.join(project,'xspm.json'),JSON.stringify(config));await fs.writeFile(path.join(project,'xmake.lua'),'includes('+JSON.stringify(path.join(oldTool,'xmake.lua'))+')\n');
 const oldStatus=spawnSync('xmake',['xspm','--status'],{cwd:project,encoding:'utf8',env:{...process.env,XMAKE_GLOBALDIR:path.join(root,'xmake-global')}});ok(oldStatus);assert.match(oldStatus.stdout,/ok/);

 const old=git(path.join(project,'deps/parent/deps/child'),'rev-parse','HEAD');await fs.writeFile(path.join(child,'file'),'v2');git(child,'add','.');git(child,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','v2');
 ok(run(project,['install']));assert.equal(git(path.join(project,'deps/parent/deps/child'),'rev-parse','HEAD'),old);assert.equal(await fs.readFile(path.join(project,'xspm-lock.json'),'utf8'),lock);
 ok(run(project,['install','--update']));assert.equal(git(path.join(project,'deps/parent/deps/child'),'rev-parse','HEAD'),git(child,'rev-parse','HEAD'));assert.notEqual(await fs.readFile(path.join(project,'xspm-lock.json'),'utf8'),lock);
});
test('P3 spm locked source offline, dirty protection and no-Lua installation without Xmake',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-spm-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const origin=await source(root,'origin',{source:'good'}),project=path.join(root,'project');await fs.mkdir(project);
 await fs.writeFile(path.join(project,'jmake.js'),`export const install={spm:{dependencies:{sample:${JSON.stringify(origin+'#main')}}}}`);
 ok(run(project,['install']));const lock=await fs.readFile(path.join(project,'xspm-lock.json'),'utf8');await fs.rename(origin,origin+'-offline');ok(run(project,['install']));assert.equal(await fs.readFile(path.join(project,'xspm-lock.json'),'utf8'),lock);
 await fs.writeFile(path.join(project,'deps/sample/source'),'dirty');const failed=run(project,['install']);assert.notEqual(failed.status,0);assert.match(failed.stderr,/本地修改/);assert.equal(await fs.readFile(path.join(project,'deps/sample/source'),'utf8'),'dirty');
});
test('P3 spm API：开发分支额外提交保护、no-dev保留、选择更新、status/clean/prune',async t=>{
 const {syncDependencies}=await import('../../dist/modules/spm/index.js');
 const {createContext}=await import('../../dist/core/context.js');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-spm-api-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const origin=await source(root,'origin',{source:'v1'}),dev=await source(root,'dev',{source:'dev'}),project=path.join(root,'project');await fs.mkdir(project);
 const config={package:'working',dependencies:{sample:origin+'#main'},devDependencies:{dev:dev+'#main'}};
 const ctx=createContext({paths:{projectDir:project,buildRoot:path.join(project,'build')},target(){throw Error('not used')},use(){throw Error('not used')},build(){throw Error('not used')},managed(){throw Error('not used')},phase:'install'});
 await syncDependencies(config,ctx,{xmake:'/no-such-xmake'});assert.equal(git(path.join(project,'deps/sample'),'branch','--show-current'),'working');
 const snapshot=await fs.readFile(path.join(project,'xspm-lock.json'),'utf8');const state=await fs.readFile(path.join(project,'.xspm/state/packages.json'),'utf8');
 const status=await syncDependencies(config,ctx,{action:'status'});assert.equal(status.status,'success');assert.equal(await fs.readFile(path.join(project,'xspm-lock.json'),'utf8'),snapshot);assert.equal(await fs.readFile(path.join(project,'.xspm/state/packages.json'),'utf8'),state);
 await fs.writeFile(path.join(project,'deps/sample/local'),'mine');git(path.join(project,'deps/sample'),'add','.');git(path.join(project,'deps/sample'),'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','local');const local=git(path.join(project,'deps/sample'),'rev-parse','HEAD');
 await assert.rejects(syncDependencies(config,ctx,{update:true,force:true}),/额外|分叉/);assert.equal(git(path.join(project,'deps/sample'),'rev-parse','HEAD'),local);assert.equal(await fs.readFile(path.join(project,'xspm-lock.json'),'utf8'),snapshot);
 // 本测试自己创建的本地提交恢复到旧锁，然后验证原clean/no-dev行为。
 git(path.join(project,'deps/sample'),'reset','--hard',JSON.parse(snapshot).packages['deps/sample'].commit);
 await syncDependencies(config,ctx,{noDev:true});assert.equal(await fs.readFile(path.join(project,'xspm-lock.json'),'utf8'),snapshot);
 await syncDependencies(config,ctx,{action:'clean',noDev:true});await assert.rejects(fs.access(path.join(project,'deps/sample')));await fs.access(path.join(project,'deps/dev'));assert.equal(await fs.readFile(path.join(project,'xspm-lock.json'),'utf8'),snapshot);
 await syncDependencies(config,ctx);await syncDependencies({package:'working',dependencies:{}},ctx,{action:'prune',noDev:true});await assert.rejects(fs.access(path.join(project,'deps/sample')));await fs.access(path.join(project,'deps/dev'));
 const pruned=JSON.parse(await fs.readFile(path.join(project,'xspm-lock.json'),'utf8'));assert.equal(pruned.packages['deps/sample'],undefined);assert.equal(pruned.packages['deps/dev'].dev,true);
});
