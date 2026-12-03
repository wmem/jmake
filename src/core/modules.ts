import {beginTrace} from './trace.js';
import fs from 'node:fs/promises';
import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {withPathContext,pathContext} from './paths.js';
import {withPhase} from './phases.js';
import type {Context} from './types.js';
const preparation=new AsyncLocalStorage<ModuleManager>();
const builtinNames=['@jmake/c','@jmake/linux','@jmake/spm','@jmake/dtc'];
const builtinFiles=new Map(builtinNames.map(n=>[n,new URL(`../modules/${n.slice(7)}/index.js`,import.meta.url)]));
const plain=(v:unknown):v is Record<string,any>=>v!==null&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
async function exists(p:string){try{await fs.access(p);return true}catch{return false}}
async function json(p:string){return JSON.parse(await fs.readFile(p,'utf8'))}
async function write(p:string,value:unknown){const tmp=p+'.tmp-'+process.pid;await fs.writeFile(tmp,JSON.stringify(value,null,2)+'\n');await fs.rename(tmp,p)}
async function writeLock(file:string,text:string){const tmp=file+'.tmp-'+randomUUID();try{await fs.writeFile(tmp,text,{flag:'wx'});await fs.rename(tmp,file)}finally{await fs.rm(tmp,{force:true})}}
async function readLock(file:string):Promise<{text:string;dependencies:Record<string,string>}|undefined>{
 let text:string;try{text=await fs.readFile(file,'utf8')}catch(error:any){if(error.code==='ENOENT')return;throw error}
 let value:any;try{value=JSON.parse(text)}catch{throw new Error(`模块锁 JSON 格式错误: ${file}`)}
 const root=value?.packages?.[''];
 if(!plain(value)||![2,3].includes(value.lockfileVersion)||!plain(value.packages)||!plain(root)||root.dependencies!==undefined&&(!plain(root.dependencies)||Object.values(root.dependencies).some(v=>typeof v!=='string')))throw new Error(`模块锁格式错误: ${file}`);
 return {text,dependencies:root.dependencies??{}};
}
const sameDependencies=(a:Record<string,string>,b:Record<string,string>)=>Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([name,source])=>Object.hasOwn(b,name)&&b[name]===source);
async function noRedirects(file:string){
 let current=path.parse(file).root;
 for(const part of file.slice(current.length).split(path.sep)){current=path.join(current,part);try{if((await fs.lstat(current)).isSymbolicLink())throw new Error(`模块安装路径不能经符号链接重定向: ${current}`)}catch(error:any){if(error.code==='ENOENT')return;throw error}}
}
export class ModuleManager {
 readonly root:string; readonly lockFile:string; readonly declarations:Record<string,string>; private cache=new Map<string,any>();
 private readonly pathScope;
 constructor(readonly projectDir:string,readonly exports:Record<string,any>){
  this.projectDir=projectDir=path.resolve(projectDir);this.pathScope=pathContext(projectDir);
  this.root=path.join(projectDir,'.jmake/modules');
  this.lockFile=path.join(projectDir,'jmodules-lock.json');
  if(exports.install!==undefined&&!plain(exports.install))throw new Error('install 必须是普通对象');
  if(exports.install?.modules!==undefined&&!plain(exports.install.modules))throw new Error('install.modules 必须是普通对象');
  if(exports.install?.after!==undefined&&typeof exports.install.after!=='function')throw new Error('install.after 必须是函数');
  this.declarations={...exports.install?.modules};
  for(const [n,s] of Object.entries(this.declarations)){
   if(builtinNames.includes(n))throw new Error(`内置模块保留名不可覆盖: ${n}`);
   if(!/^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/.test(n)||n==='.'||n==='..')throw new Error(`非法模块名: ${n}`);
   if(typeof s!=='string'||!s)throw new Error(`模块 ${n} 的来源必须是非空字符串`);
  }
 }
 private sources():Record<string,string>{return Object.fromEntries(Object.entries(this.declarations).map(([n,s])=>{
  const local=s.startsWith('.')||s.startsWith('/')||s.startsWith('file:');
  return [n,local?'file:'+path.relative(this.root,path.resolve(this.projectDir,s.replace(/^file:/,''))):s];
 }))}
 private async lockStamp(){
  try{const info=await fs.lstat(this.lockFile,{bigint:true});if(info.isSymbolicLink()||!info.isFile())throw new Error(`模块锁必须是普通文件: ${this.lockFile}`);return {size:String(info.size),mtimeNs:String(info.mtimeNs),ctimeNs:String(info.ctimeNs)}}
  catch(error:any){if(error.code==='ENOENT')return null;throw error}
 }
 private async ready(allowPreparing=false){let state;try{state=await json(path.join(this.root,'ready.json'))}catch{throw new Error(`工程模块未准备，请运行 jmake -P ${this.projectDir} install`)}
  if(JSON.stringify(state.declarations)!==JSON.stringify(this.declarations))throw new Error('install.modules 声明已变化，请运行 jmake install');
  if(state.status!=='success'&&!(allowPreparing&&preparation.getStore()===this))throw new Error('模块安装尚未全部成功，请等待或重试 jmake install');
  const lock=await this.lockStamp();
  if(Object.keys(this.declarations).length&&lock===null||JSON.stringify(state.lock??null)!==JSON.stringify(lock))throw new Error('jmodules-lock.json 已变化或缺失，请运行 jmake install');
 }
 private async validateTree(n:string){
  const root=path.join(this.root,'node_modules'); const visited=new Set<string>();
  const locate=async(dep:string,from:string):Promise<string|undefined>=>{
   let cursor=from;
   while(cursor.startsWith(this.root+path.sep)||cursor===this.root){
    const candidate=path.join(cursor,'node_modules',dep,'package.json');
    if(await exists(candidate))return path.dirname(candidate);
    const parent=path.dirname(cursor);if(parent===cursor)break;cursor=parent;
   }return undefined;
  };
  const walk=async(dir:string):Promise<void>=>{
   const real=await fs.realpath(dir);if(!real.startsWith(root+path.sep))throw new Error(`模块解析越出本工程安装树: ${dir}`);
   if(visited.has(real))return;visited.add(real);const manifest=await json(path.join(real,'package.json'));
   const dependencies={...manifest.dependencies,...manifest.peerDependencies};
   for(const optional of Object.keys(manifest.optionalDependencies??{}))delete dependencies[optional];
   for(const [dep,info] of Object.entries(manifest.peerDependenciesMeta??{}))if((info as any).optional)delete dependencies[dep];
   for(const dep of Object.keys(dependencies)){const child=await locate(dep,real);if(!child)throw new Error(`模块 ${manifest.name??n} 缺少必需依赖 ${dep}；拒绝向父目录回退，请运行 jmake install`);await walk(child)}
   for(const dep of Object.keys(manifest.optionalDependencies??{})){const child=await locate(dep,real);if(child)await walk(child)}
  };
  const direct=path.join(root,n);if(!await exists(path.join(direct,'package.json')))throw new Error(`直接模块 ${n} 未安装；拒绝向父目录回退，请运行 jmake install`);await walk(direct);
 }
 async use(n:string):Promise<any>{return withPathContext(this.pathScope,()=>this.useModule(n))}
 private async useModule(n:string):Promise<any>{
  const endTrace=beginTrace('modules.use.'+n);try{
  if(path.isAbsolute(n)||n.startsWith('./')||n.startsWith('../')){
   const filename=path.resolve(this.projectDir,n),url=pathToFileURL(filename).href;
   if(this.cache.has(url))return this.cache.get(url);
   try{const value=await import(url);this.cache.set(url,value);return value}
   catch(error){throw new Error(`无法加载本地模块 ${n} (${filename}): ${String(error)}`,{cause:error})}
  }
  const builtin=builtinFiles.get(n);if(builtin){if(this.cache.has(n))return this.cache.get(n);const value=await import(builtin.href);this.cache.set(n,value);return value}
  if(!Object.hasOwn(this.declarations,n))throw new Error(`模块 ${n} 未在 install.modules 直接声明`);
  try{await this.ready(true)}catch(error){throw new Error(`模块 ${n} 未就绪: ${String(error)}`)}await this.validateTree(n);
  if(this.cache.has(n))return this.cache.get(n);
  const loader=await import(pathToFileURL(path.join(this.root,'loader.mjs')).href);
  const resolved=loader.resolve(n);const actual=await fs.realpath(fileURLToPath(resolved));
  if(!actual.startsWith(path.join(this.root,'node_modules')+path.sep))throw new Error(`模块 ${n} 入口越出工程安装树`);
  const value=await loader.load(n);this.cache.set(n,value);return value;
 }
  finally{endTrace()}
 }
 async discover():Promise<Array<{name:string;module:any}>>{
  const result=[];
  for(const [name,url] of builtinFiles)if(await exists(fileURLToPath(url)))result.push({name,module:await this.use(name)});
  for(const name of Object.keys(this.declarations))result.push({name,module:await this.use(name)});
  return result;
 }
 async list(){const modules=[];for(const [name,source] of Object.entries(this.declarations)){try{await this.ready();await this.validateTree(name);modules.push({name,source,status:'ready'})}catch(error){modules.push({name,source,status:'pending',error:String(error)})}}return {modules,installers:Object.keys(this.exports.install??{}).filter(n=>!['modules','after'].includes(n)),lock:await exists(this.lockFile)}}
 async install(ctx:Context){return withPathContext(this.pathScope,()=>withPhase('Installer',()=>preparation.run(this,()=>this.installModules(ctx))))}
 private async installModules(ctx:Context){
  for(const file of [this.lockFile,this.root,...['package.json','package-lock.json','npm-shrinkwrap.json','loader.mjs','ready.json'].map(n=>path.join(this.root,n))])await noRedirects(file);
  await fs.mkdir(this.root,{recursive:true});await fs.rm(path.join(this.root,'ready.json'),{force:true});this.cache.clear();
  const dependencies=this.sources();const manifest={name:'jmake-project-modules',private:true,type:'module',dependencies};
  const lock=await readLock(this.lockFile),workingLock=path.join(this.root,'package-lock.json');
  await write(path.join(this.root,'package.json'),manifest);
  // 工作锁只是 npm 运行所需的副本；不能用旧缓存代替工程提交的根锁。
  await fs.rm(path.join(this.root,'npm-shrinkwrap.json'),{force:true});
  if(lock)await writeLock(workingLock,lock.text);else await fs.rm(workingLock,{force:true});
  if(Object.keys(dependencies).length||lock){
   const args=ctx.update?['install',...Object.entries(dependencies).map(([n,s])=>`${n}@${s}`)]:[lock&&sameDependencies(lock.dependencies,dependencies)?'ci':'install'];
   args.push('--install-links','--no-audit','--no-fund');ctx.log(`npm ${args[0]}：准备工程私有模块`);
   await ctx.exec('npm',args,{cwd:this.root});
   const prepared=await readLock(workingLock);if(!prepared)throw new Error('npm 准备成功但没有生成模块锁');
   await noRedirects(this.lockFile);await writeLock(this.lockFile,prepared.text);
  }
  await fs.writeFile(path.join(this.root,'loader.mjs'),'export const resolve = name => import.meta.resolve(name);\nexport const load = name => import(name);\n');
  // 求值 Installer 前允许加载已经准备且逐项核验的直接包；后续失败会撤销就绪。
  const stamp=await this.lockStamp();
  await write(path.join(this.root,'ready.json'),{declarations:this.declarations,lock:stamp,status:'preparing'});
  try{
   const modules=await this.discover();const installers=new Map<string,{source:string;run:Function}>();
   for(const item of modules){if(item.module.installers===undefined)continue;if(!plain(item.module.installers))throw new Error(`${item.name} installers 必须是对象`);
    for(const [n,run] of Object.entries(item.module.installers)){
     if(['modules','after'].includes(n)||installers.has(n))throw new Error(`Installer 名称冲突: ${n} (${item.name}, ${installers.get(n)?.source??'Core'})`);
     if(typeof run!=='function')throw new Error(`${item.name} Installer ${n} 必须是函数`);installers.set(n,{source:item.name,run});
    }
   }
   for(const n of Object.keys(this.exports.install??{}))if(!['modules','after'].includes(n)&&!installers.has(n))throw new Error(`install.${n} 没有匹配的 Installer`);
   for(const [n,installer] of installers)if(Object.hasOwn(this.exports.install??{},n))await installer.run(this.exports.install[n],ctx);
   await this.exports.install?.after?.(ctx);
   if(JSON.stringify(stamp)!==JSON.stringify(await this.lockStamp()))throw new Error('jmodules-lock.json 在安装处理器执行期间变化，请重新运行 jmake install');
   await write(path.join(this.root,'ready.json'),{declarations:this.declarations,lock:stamp,status:'success'});
   return {status:'success',modules:Object.keys(this.declarations)};
  }catch(error){await fs.rm(path.join(this.root,'ready.json'),{force:true});throw error}
 }
}
