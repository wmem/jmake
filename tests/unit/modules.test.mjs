import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {ModuleManager} from '../../dist/core/modules.js';
import {execute} from '../../dist/core/context.js';
const context=projectDir=>({paths:{projectDir},signal:new AbortController().signal,log:()=>{},update:false,exec:(program,args,options)=>execute(program,args,options)});
test('真实 npm 本地副本、显式重备、删除直接/间接包拒绝父回退',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-modules-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const tool=path.join(dir,'tool'),leaf=path.join(dir,'leaf'),project=path.join(dir,'project');
 for(const p of [tool,leaf,project])await fs.mkdir(p);
 await fs.writeFile(path.join(leaf,'package.json'),JSON.stringify({name:'leaf',version:'1.0.0',type:'module',exports:'./index.js'}));await fs.writeFile(path.join(leaf,'index.js'),`export const value='v1';`);
 await fs.writeFile(path.join(tool,'package.json'),JSON.stringify({name:'probe',version:'1.0.0',type:'module',exports:'./index.js',dependencies:{leaf:'file:../leaf'}}));await fs.writeFile(path.join(tool,'index.js'),`export {value} from 'leaf';`);
 const config={install:{modules:{probe:'../tool'}}};const manager=new ModuleManager(project,config);
 await assert.rejects(manager.use('probe'),/install/);await manager.install(context(project));assert.equal((await manager.use('probe')).value,'v1');
 assert.equal((await fs.lstat(path.join(project,'.jmake/modules/node_modules/probe'))).isSymbolicLink(),false);
 const parentLeaf=path.join(project,'node_modules/leaf');await fs.mkdir(parentLeaf,{recursive:true});await fs.writeFile(path.join(parentLeaf,'package.json'),JSON.stringify({name:'leaf',version:'9.0.0',type:'module',exports:'./index.js'}));await fs.writeFile(path.join(parentLeaf,'index.js'),`export const value='PARENT';`);
 // npm 可在 probe 子目录或安装根提升 leaf，两种布局都查清再删。
 const candidates=[path.join(project,'.jmake/modules/node_modules/probe/node_modules/leaf'),path.join(project,'.jmake/modules/node_modules/leaf')];for(const p of candidates)await fs.rm(p,{recursive:true,force:true});
 await assert.rejects(new ModuleManager(project,config).use('probe'),/leaf/);
 await fs.rm(path.join(project,'.jmake/modules/node_modules/probe'),{recursive:true,force:true});
 await assert.rejects(new ModuleManager(project,config).use('probe'),/直接模块/);
 const listing=await new ModuleManager(project,config).list();assert.equal(listing.modules[0].status,'pending');
 await manager.install(context(project));assert.equal((await new ModuleManager(project,config).list()).modules[0].status,'ready');assert.equal(await fs.stat(path.join(project,'package.json')).catch(()=>null),null);
});
test('安装不调 default，Installer 串行、失败撤销就绪',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-install-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));let after=0;
 const manager=new ModuleManager(dir,{default(){throw Error('不允许 default')},install:{after(){after++;throw Error('after故障')}}});
 await assert.rejects(manager.install(context(dir)),/after故障/);assert.equal(after,1);await assert.rejects(fs.access(path.join(dir,'.jmake/modules/ready.json')));
 await assert.rejects(new ModuleManager(dir,{install:{unknown:{}}}).install(context(dir)),/没有匹配/);
 assert.throws(()=>new ModuleManager(dir,{install:{modules:{'@jmake/c':'evil'}}}),/保留名/);
});
