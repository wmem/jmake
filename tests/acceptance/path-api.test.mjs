import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {spawnSync,execFileSync} from 'node:child_process';
import {loadProject} from '../../dist/core/config.js';
import {withPathContext} from '../../dist/core/paths.js';
import {ModuleManager} from '../../dist/core/modules.js';
import {evaluate} from '../../dist/modules/dtc/index.js';
const repo=path.resolve(import.meta.dirname,'../..'),cli=path.join(repo,'bin/jmake.mjs');
const quote=JSON.stringify;
const ok=r=>assert.equal(r.status,0,r.stdout+'\n'+r.stderr);
async function fixture(t){const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-path-中文 # %-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));await put(root,'package.json','{"type":"module"}');const project=path.join(root,'project'),start=path.join(root,'start');await fs.mkdir(project);await fs.mkdir(start);return {root,project,start};}
async function put(root,file,text){const dest=path.join(root,file);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,text);}
const run=(cwd,project,args)=>spawnSync(process.execPath,[cli,'-P',project,...args],{cwd,encoding:'utf8'});

test('顶层、静态 import、绝对 use 与延迟回调均可使用路径 API，真实 C 构建接受脚本绝对通配符',async t=>{
 const {root,project,start}=await fixture(t),shared=path.join(root,'shared # % 中文');
 await put(shared,'src/main.c','#include "value.h"\nint main(void){return VALUE==42?0:1;}\n');await put(shared,'src/omit.c','#error 应被 exclude 排除\n');await put(shared,'include/value.h','#define VALUE 42\n');
 await put(shared,'nested/where.mjs','export const where=()=>jmake.scriptDir();');
 await put(shared,'targets.mjs',`import {where} from './nested/where.mjs';
 export const top={project:jmake.projectDir(),script:jmake.scriptDir(),cwd:jmake.cwd(),nested:where()};
 export async function register(api){await Promise.resolve();const {binary}=await api.use('@jmake/c');
 api.target('app',binary({files:[jmake.scriptPath('src/*.c')],exclude:[jmake.scriptPath('src/omit.c')],includes:[jmake.scriptPath('include')],after:ctx=>{if(jmake.projectDir()!==ctx.paths.projectDir)throw Error('Hook 工程错误')}}));}
 export const commands={unwanted:{run(){throw Error('不得隐式注册')}}};`);
 await fs.mkdir(path.join(project,'changed'));await fs.mkdir(path.join(project,'sub'));
 await put(project,'jmake.js',`import {top,register} from ${quote(pathToFileURL(path.join(shared,'targets.mjs')).href)};
 const entry={project:jmake.projectDir(),script:jmake.scriptDir(),cwd:jmake.cwd()};
 await Promise.resolve();process.chdir(jmake.scriptPath('changed'));
 export default async api=>{const local=await api.use(${quote(path.join(shared,'targets.mjs'))});if(local.top!==top)throw Error('缓存身份错误');await register(api);
 api.task('where',{async run(ctx){const a=await ctx.exec(process.execPath,['-p','process.cwd()'],{cwd:'sub',stdio:'pipe'});const b=await ctx.exec(process.execPath,['-p','process.cwd()'],{cwd:${quote(start)},stdio:'pipe'});return {entry,top,live:{project:jmake.projectDir(),cwd:jmake.cwd()},relativeExec:a.stdout.trim(),absoluteExec:b.stdout.trim()}}});};`);
 const probe=run(start,project,['where','--json']);ok(probe);assert.deepEqual(JSON.parse(probe.stdout),{entry:{project,script:project,cwd:start},top:{project,script:shared,cwd:start,nested:path.join(shared,'nested')},live:{project,cwd:start},relativeExec:path.join(project,'sub'),absoluteExec:start});
 const query=run(start,project,['build','app','--plan','--json']);ok(query);await assert.rejects(fs.access(path.join(project,'build')));assert.match(query.stdout,/shared/);
 const built=run(start,project,['build','app','--json']);ok(built);assert.equal(spawnSync(path.join(project,'build/app/base/app')).status,0);
 const binary=path.join(project,'build/app/base/app'),stamp=(await fs.stat(binary,{bigint:true})).mtimeNs;const noop=run(start,project,['build','app','--json']);ok(noop);assert.equal((await fs.stat(binary,{bigint:true})).mtimeNs,stamp);
 const manager=new ModuleManager(project,{}),local=await manager.use(path.join(shared,'targets.mjs'));assert.strictEqual(await manager.use('../shared # % 中文/targets.mjs'),local);
});

test('DTC 默认按 -P 工程解析，Worker 与生成进程保留启动 cwd，include 仍相对所属脚本',async t=>{
 const {root,project,start}=await fixture(t);
 await put(project,'data/root.mjs',`dtc_include(jmake.scriptPath('nested/child.mjs'));export default {enable:true,match:'value.tpl',project:jmake.projectDir(),cwd:jmake.cwd(),script:jmake.scriptDir()};`);
 await put(project,'data/nested/child.mjs',`dtc_include('./leaf.mjs');export default {child:jmake.scriptDir()};`);
 await put(project,'data/nested/leaf.mjs','export default {leaf:42};');
 await put(project,'value.tpl','{{ project }}|{{ cwd }}|{{ script }}|{{ child }}|{{ leaf }}');
 await put(project,'jmake.js',`const root=jmake.projectDir();export const dtc={app:{data:'data/root.mjs',tpl:[{files:['value.tpl'],out:'build/value.h'}]}};
 export default async api=>{const d=await api.use('@jmake/dtc');const tree=await d.evaluate(dtc.app);if(tree.project!==root||tree.leaf!==42)throw Error('DTC 默认工程错误');const explicit=await d.evaluate('root.mjs',{projectDir:jmake.projectPath('data')});if(explicit.project!==root)throw Error('显式数据基准不应覆盖主工程');const prepared=await d.prepareDTC(dtc);api.target('generated',{outputs:prepared.groups.app.outputs,rules:prepared.rules});};`);
 const query=run(start,project,['dtc','app','--query','cwd','--json']);ok(query);assert.equal(JSON.parse(query.stdout).groups.app,start);await assert.rejects(fs.access(path.join(project,'build')));
 const expected=cwd=>[project,cwd,path.join(project,'data'),path.join(project,'data/nested'),42].join('|');
 ok(run(start,project,['build','generated','--json']));assert.equal(await fs.readFile(path.join(project,'build/value.h'),'utf8'),expected(start));
 const stamp=(await fs.stat(path.join(project,'build/value.h'))).mtimeMs;ok(run(start,project,['build','generated','--json']));assert.equal((await fs.stat(path.join(project,'build/value.h'))).mtimeMs,stamp);
 ok(run(root,project,['dtc','app','--json']));assert.equal(await fs.readFile(path.join(project,'build/value.h'),'utf8'),expected(root));
 // 独立 API 无工程上下文时仍可显式传入解析基准。
 const tree=await evaluate('data/root.mjs',{projectDir:project});assert.equal(tree.project,project);assert.equal(tree.cwd,process.cwd());assert.equal(tree.child,path.join(project,'data/nested'));const fallback=await evaluate(path.join(project,'data/root.mjs'));assert.equal(fallback.project,process.cwd());assert.equal(fallback.cwd,process.cwd());
});

function git(directory,...args){return execFileSync('git',['-C',directory,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}
test('SPM 包顶层及 init 保留主工程和启动目录，scriptDir 与 init 相对子进程目录属于包',async t=>{
 const {root,project,start}=await fixture(t),source=path.join(root,'source');await fs.mkdir(source);git(source,'init','-b','main');
 await put(source,'sub/marker','42');
 await put(source,'jmake.js',`import {writeFileSync} from 'node:fs';const top={project:jmake.projectDir(),cwd:jmake.cwd(),script:jmake.scriptDir()};
 export const install={spm:{async init(ctx){const result=await ctx.exec(process.execPath,['-p','process.cwd()'],{cwd:'sub',stdio:'pipe'});writeFileSync(jmake.projectPath('initialized.json'),JSON.stringify({top,project:jmake.projectDir(),cwd:jmake.cwd(),script:jmake.scriptDir(),exec:result.stdout.trim(),package:ctx.paths.packageDir}));}}};
 export default()=>{throw Error('不得执行包 default')};`);
 git(source,'add','.');git(source,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','路径测试数据');
 await put(project,'jmake.js',`export const install={spm:{dependencies:{sample:${quote(source+'#main')}}}};`);
 ok(run(start,project,['install','--json']));const pkg=path.join(project,'deps/sample');
 assert.deepEqual(JSON.parse(await fs.readFile(path.join(project,'initialized.json'),'utf8')),{top:{project,cwd:start,script:pkg},project,cwd:start,script:pkg,exec:path.join(pkg,'sub'),package:pkg});
});

test('绝对输出仍须遵守受管构建目录限制',async t=>{
 const {root,project,start}=await fixture(t),outside=path.join(root,'outside.txt');
 await put(project,'jmake.js',`export default({target})=>target('bad',{outputs:[${quote(outside)}],rules:[{outputs:[${quote(outside)}],command:[process.execPath,'-e','process.exit(0)']}]});`);
 const result=run(start,project,['build','bad','--plan','--json']);assert.equal(result.status,1);assert.match(result.stderr,/outside|buildRoot|build root/);await assert.rejects(fs.access(outside));
});

test('直接加载工程时也在顶层 import 前注入，程序化本地 use 支持绝对路径',async t=>{
 const {project}=await fixture(t);await put(project,'helper.mjs','export const top=jmake.projectDir();export const script=jmake.scriptDir();');
 await put(project,'jmake.js',`import {top,script} from './helper.mjs';export const paths={project:jmake.projectDir(),top,script};`);
 assert.deepEqual((await withPathContext({projectDir:'/tmp/another-project',cwd:process.cwd()},()=>loadProject(project))).exports.paths,{project,top:project,script:project});const m=new ModuleManager(project,{});assert.equal((await m.use(path.join(project,'helper.mjs'))).top,project);
});
