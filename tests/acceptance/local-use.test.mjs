import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {ModuleManager} from '../../dist/core/modules.js';

const cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
async function area(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-local-use-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 return root;
}
async function put(root,name,content){const file=path.join(root,name);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,content)}
function run(root,args){return spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',env:{...process.env,NODE_PATH:''}})}

test('relative use returns the native namespace, resolves nested imports and shares canonical module identity',async t=>{
 const root=await area(t);
 await put(root,'package.json','{"type":"module"}');
 await put(root,'helpers/value.mjs','export const value=42;');
 await put(root,'helpers/local # %.js',`export {value} from './value.mjs'; export default 'default export';`);
 const modules=new ModuleManager(root,{});
 const first=await modules.use('./helpers/local # %.js');
 assert.equal(first.value,42);assert.equal(first.default,'default export');
 assert.strictEqual(await modules.use('./helpers/../helpers/local # %.js'),first);
 await assert.rejects(fs.access(path.join(root,'.jmake')));
});

test('relative use is scoped to the selected project, including parent-relative paths',async t=>{
 const root=await area(t);
 await put(root,'package.json','{"type":"module"}');
 await put(root,'shared.js','export const value="shared";');
 for(const name of ['one','two']){
  await put(root,name+'/helper.js',`export const value=${JSON.stringify(name)};`);
  const manager=new ModuleManager(path.join(root,name),{});
  assert.equal((await manager.use('./helper.js')).value,name);
  assert.equal((await manager.use('../shared.js')).value,'shared');
 }
});

test('CLI -P loads local factories without install and ctx.use uses the same project directory',async t=>{
 const root=await area(t),project=path.join(root,'project with spaces');
 await put(project,'package.json','{"type":"module"}');
 await put(project,'input.txt','local factory\n');
 await put(project,'config/local.js',`export const value='local-context';
 export function configure({rule,target}) {
  rule({inputs:['input.txt'],outputs:['build/copied.txt'],command:[${JSON.stringify(process.execPath)},'-e',"require('node:fs').copyFileSync('input.txt','build/copied.txt')"]});
  target('copy',{outputs:['build/copied.txt']});
 }
 export const commands={unexpected:{run(){throw Error('local modules are not implicitly discovered')}}};`);
 await put(project,'jmake.js',`export default async api=>{
  const local=await api.use('./config/local.js');local.configure(api);
  api.task('probe',async ctx=>ctx.log((await ctx.use('./config/local.js')).value));
 };`);
 for(const args of [['build','--list','--json'],['build','copy','--plan','--json'],['build','copy','--json'],['probe','--json']]){
  const result=run(root,['-P',project,...args]);assert.equal(result.status,0,result.stdout+result.stderr);
  if(args[0]==='probe')assert.match(result.stderr,/local-context/);
 }
 assert.equal(await fs.readFile(path.join(project,'build/copied.txt'),'utf8'),'local factory\n');
 const unknown=run(root,['-P',project,'unexpected','--json']);assert.notEqual(unknown.status,0);assert.doesNotMatch(unknown.stderr,/implicitly discovered/);
 await assert.rejects(fs.access(path.join(project,'.jmake/modules')));
});

for(const [name,content,diagnostic] of [
 ['missing.js',null,/ERR_MODULE_NOT_FOUND|Cannot find module/],
 ['broken.js','export const = ;',/SyntaxError/],
 ['throws.js',"throw new Error('local fixture failure');",/local fixture failure/],
])test('local use gives the requested and resolved path for '+name,async t=>{
 const root=await area(t);await put(root,'package.json','{"type":"module"}');
 if(content!==null)await put(root,name,content);
 await put(root,'jmake.js',`export default async({use})=>{await use(${JSON.stringify('./'+name)})};`);
 const result=run(root,['build','--list','--json']);assert.equal(result.status,1);
 const message=JSON.parse(result.stdout).error;
 assert.match(message,/无法加载本地模块/);assert(message.includes('./'+name));assert(message.includes(path.join(root,name)));assert.match(message,diagnostic);
});

test('adding local use does not enable undeclared packages or implicit installation',async t=>{
 const root=await area(t),manager=new ModuleManager(root,{});
 await put(root,'node_modules/undeclared/package.json','{"name":"undeclared","type":"module","exports":"./index.js"}');
 await put(root,'node_modules/undeclared/index.js','export const value=1;');
 await assert.rejects(manager.use('undeclared'),/未在 install.modules 直接声明/);
 const discovered=await manager.discover();assert(discovered.every(item=>item.name.startsWith('@jmake/')));
 await assert.rejects(fs.access(path.join(root,'.jmake/modules')));
});
