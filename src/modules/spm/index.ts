// JS 配置驱动的 Git 源码安装、递归初始化与工作区保护。
import {pathContext} from '../../core/paths.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {withProjectLock} from '../../index.js';
import type {Context} from '../../core/types.js';
import {configKeys,type InitContext} from './package.js';
export type {InitContext};
const packageRunner=fileURLToPath(new URL('./package.js',import.meta.url));
export interface Manifest {version?:1;branch?:string;installDir?:string;dependencies?:Record<string,string|{git:string;ref:string;path?:string}>;devDependencies?:Manifest['dependencies'];init?:(ctx:InitContext)=>void|Promise<void>}
export interface Options {update?:boolean;selector?:string;noDev?:boolean;force?:boolean;action?:'sync'|'list'|'status'|'clean'|'prune'|'reinit'}
interface Entry {name:string;source:string;ref:string;commit:string;dev?:boolean;initialized?:boolean}
interface Document {version:1;packages:Record<string,Entry>}
interface Node {name:string;source:string;ref:string;origin:string;repo:string;key:string;logical:string;dev:boolean}
const exists=async(p:string)=>{try{await fs.access(p);return true}catch{return false}};
const object=(v:any)=>v&&typeof v==='object'&&!Array.isArray(v);
const under=(p:string,root:string)=>p===root||p.startsWith(root+'/');
function relative(value:string,label:string){if(typeof value!=='string'||!value||/^[A-Za-z]:[\\/]/.test(value)||path.isAbsolute(value)||value.replaceAll('\\','/').split('/').includes('..'))throw Error(`${label} 必须是不越界的相对路径`);const result=path.posix.normalize(value.replaceAll('\\','/'));if(result==='.'||result.startsWith('../'))throw Error(`${label} 无有效路径`);return result}
async function noLinks(p:string){let part=path.parse(p).root;for(const component of p.slice(part.length).split(path.sep)){part=path.join(part,component);const s=await fs.lstat(part).catch((e:any)=>{if(e.code!=='ENOENT')throw e;return undefined});if(s?.isSymbolicLink())throw Error(`spm 拒绝重定向路径 ${part}`)}}
async function read(p:string,fallback:any){try{return JSON.parse(await fs.readFile(p,'utf8'))}catch(e:any){if(e.code==='ENOENT')return fallback;throw e}}
async function save(p:string,v:Document){await fs.mkdir(path.dirname(p),{recursive:true});const tmp=p+'.'+randomUUID()+'.tmp';await fs.writeFile(tmp,JSON.stringify(v,null,2)+'\n');await fs.rename(tmp,p)}
function document(v:any,label:string):Document {if(!object(v)||v.version!==1||!object(v.packages))throw Error(`${label} 格式错误`);return v}
function manifest(v:any):Manifest {if(!object(v)||v.version!==undefined&&v.version!==1)throw Error('spm 配置必须是 version=1 的对象');for(const key of Object.keys(v))if(!configKeys.includes(key))throw Error('未知 install.spm 配置字段 '+key);if(v.init!==undefined&&typeof v.init!=='function')throw Error('install.spm.init 必须是函数');for(const key of ['dependencies','devDependencies'])if(v[key]!==undefined&&!object(v[key]))throw Error(`spm ${key} 必须是对象`);for(const name of Object.keys(v.devDependencies??{}))if(Object.hasOwn(v.dependencies??{},name))throw Error(`spm 普通/开发依赖重名 ${name}`);relative(v.installDir??'deps','installDir');return v}
const sourceAt=(source:string,base:string)=>/^[a-z][\w+.-]*:\/\//i.test(source)||/^[^/\\]+:/.test(source)?source:path.resolve(base,source);
function dependencies(data:Manifest,base:string,parent:string,development:boolean,includeDev:boolean):Node[]{
 const all:Node[]=[];
 for(const [field,isDev] of [['dependencies',false],['devDependencies',true]] as const)for(const [name,value] of Object.entries(data[field]??{})){
  if(!name||name==='.'||name==='..'||/[\/\\]/.test(name))throw Error(`非法 spm 依赖名 ${name}`);
  let source:string|undefined,ref:string|undefined,rel:string|undefined;
  if(typeof value==='string'){const full=value;const cut=full.lastIndexOf('#');if(cut<1||cut===full.length-1)throw Error(`spm ${name} 来源须为 Git#ref`);source=full.slice(0,cut);ref=full.slice(cut+1)}else{if(!object(value)||Object.keys(value).some(key=>!['git','ref','path'].includes(key)))throw Error(`spm ${name} 依赖必须为 Git#ref 或 {git,ref,path?}`);source=value.git;ref=value.ref}
  if(typeof source!=='string'||!source||typeof ref!=='string'||!ref||ref.startsWith('-'))throw Error(`spm ${name} 来源/ref 无效`);
  rel=relative(typeof value==='object'&&value.path!==undefined?value.path:path.join(data.installDir??'deps',name),`${name}.path`);
  const repo=path.resolve(base,rel);all.push({name,source,ref,origin:sourceAt(source,base),repo,key:'',logical:parent?parent+'/'+name:name,dev:development||isDev});
 }
 for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)if(all[i].repo===all[j].repo||all[i].dev!==all[j].dev&&(under(all[i].repo,all[j].repo)||under(all[j].repo,all[i].repo)))throw Error(`spm 依赖路径重叠 ${all[i].name}/${all[j].name}`);
 return all.filter(n=>includeDev||!Object.hasOwn(data.devDependencies??{},n.name)).sort((a,b)=>a.name.localeCompare(b.name,'en'));
}
async function execute(config:Manifest,ctx:Context,options:Options={}){
 for(const key of Object.keys(options))if(!['update','selector','noDev','force','action'].includes(key))throw Error('未知 spm 选项 '+key);
 const root=path.resolve(ctx.paths.projectDir),lockFile=path.join(root,'spm-lock.json'),stateFile=path.join(root,'.jmake/spm/state.json');
 await noLinks(lockFile);
 await noLinks(path.join(root,'.jmake/spm'));
 const scope=JSON.stringify(pathContext(root));
 const configs=new Map<string,{manifest:Manifest;hasInit:boolean}>();
 const packageConfig=async(repo:string)=>{
  let config=configs.get(repo);if(!config){const result=await ctx.exec(process.execPath,[packageRunner,'--describe',repo,scope],{stdio:'pipe'});if(result.stderr)ctx.log(result.stderr.trimEnd());const data=JSON.parse(result.stdout);config={manifest:manifest(data.manifest),hasInit:data.hasInit};configs.set(repo,config);}return config;
 };
 const data=manifest(config),lockRaw=await read(lockFile,null),lock=lockRaw?document(lockRaw,'锁'):null,state=document(await read(stateFile,{version:1,packages:{}}),'状态');
 const desired=new Map<string,Node>(),order:Node[]=[],resolved:Record<string,Entry>={};const update=options.update??ctx.update??false;let matched=false;
 const git=async(repo:string,args:string[],allow=false)=>{const r=await ctx.exec('git',['-C',repo,...args],{stdio:'pipe',allowFailure:allow});return {ok:r.code===0,out:r.stdout.trim(),error:r.stderr}};
 const must=async(repo:string,...args:string[])=>{const r=await git(repo,args);return r.out};
 if(data.branch!==undefined){if(!data.branch||data.branch==='HEAD'||data.branch.startsWith('-'))throw Error('spm branch 须为合法分支');await must(root,'check-ref-format','refs/heads/'+data.branch)}
 const roots=dependencies(data,root,'',false,true);const isDev=(key:string,entry?:Entry)=>{const current=roots.find(n=>under(key,path.relative(root,n.repo)));return current?current.dev:!!entry?.dev};
 for(const [key,entry] of Object.entries(state.packages))if(isDev(key,entry))entry.dev=true;else delete entry.dev;
 const register=(node:Node)=>{if(under(node.repo,lockFile))throw Error(`spm 依赖路径与成功锁冲突 ${node.repo}`);node.key=relative(path.relative(root,node.repo),'安装路径');if(desired.has(node.key))throw Error(`spm 路径碰撞 ${node.key}`);desired.set(node.key,node);order.push(node)};
 const children=async(repo:string)=>{
  try{return dependencies((await packageConfig(repo)).manifest,repo,'',false,false)}
  catch{
   // 上次配置错误不能阻塞 checkout 修复。Git 预检仍保护已登记子仓，切换后严格校验新配置。
   return Object.keys({...lock?.packages,...state.packages}).map(key=>({repo:path.resolve(root,relative(key,'状态路径'))})).filter(child=>child.repo!==repo&&under(child.repo,repo));
  }
 };
 const dirty=async(repo:string)=>{const exclusions=(await children(repo)).flatMap(n=>{const rel=path.relative(repo,n.repo);return [':(exclude)'+rel,':(exclude)'+rel+'/**']});return must(repo,'status','--porcelain','--untracked-files=all','--','.',...exclusions)};
 const inspect=async(n:Node,force:boolean,defer=false)=>{
  await noLinks(n.repo);if((await must(n.repo,'rev-parse','--show-toplevel'))!==n.repo)throw Error(`spm ${n.key} 不是独立 Git 根`);
  if(sourceAt(await must(n.repo,'remote','get-url','origin'),n.repo)!==n.origin)throw Error(`spm ${n.key} origin 不匹配`);
  if(await dirty(n.repo)){if(!force)throw Error(`spm ${n.key} 有本地修改`);if(!defer){await must(n.repo,'reset','--hard','HEAD');await must(n.repo,'clean','-fd',...(await children(n.repo)).flatMap(c=>['-e',path.relative(n.repo,c.repo)+'/']))}}
 };
 const initialize=async(n:Node,commit:string,force=false)=>{
  const old=state.packages[n.key];if(!force&&old?.initialized&&old.source===n.source&&old.commit===commit){if(n.dev)old.dev=true;else delete old.dev;return}
  if((await packageConfig(n.repo)).hasInit){
   const info={name:n.name,source:n.source,ref:n.ref,commit,paths:{projectDir:root,packageDir:n.repo}};
   const result=await ctx.exec(process.execPath,[packageRunner,'--init',n.repo,JSON.stringify(info),scope],{cwd:n.repo,stdio:'pipe'});
   if(result.stdout)ctx.log(result.stdout.trimEnd());if(result.stderr)ctx.log(result.stderr.trimEnd());
  }
  state.packages[n.key]={name:n.name,source:n.source,ref:n.ref,commit,initialized:true,...n.dev?{dev:true}:{}};await save(stateFile,state);
 };
 const select=(n:Node)=>!options.selector||[n.name,n.key,n.logical].includes(options.selector);
 const collect=async(m:Manifest,base:string,parent:string,development:boolean,depth=0):Promise<void>=>{
  if(depth>64)throw Error('spm 递归超过64层');
  for(const n of dependencies(m,base,parent,development,depth===0&&!options.noDev)){register(n);if(await exists(n.repo)){await noLinks(n.repo);await collect((await packageConfig(n.repo)).manifest,n.repo,n.logical,n.dev,depth+1)}}
 };
 const action=options.action??'sync';
 if(['list','status','clean','prune','reinit'].includes(action)){
  await collect(data,root,'',false);
  if(action==='list'||action==='status'){
   const result=[];for(const n of order){let status='missing',commit='';if(await exists(n.repo)){try{await inspect(n,false);commit=await must(n.repo,'rev-parse','HEAD');const prior=lock?.packages[n.key];status=lock&&!prior?'lock-missing':prior&&(prior.name!==n.name||prior.source!==n.source||prior.ref!==n.ref)?'lock-mismatch':prior&&prior.commit!==commit?'commit-mismatch':data.branch&&(await git(n.repo,['symbolic-ref','-q','--short','HEAD'],true)).out!==data.branch?'branch-mismatch':!state.packages[n.key]?.initialized||state.packages[n.key]?.commit!==commit||state.packages[n.key]?.source!==n.source?'init-required':prior?'ok':'unlocked'}catch(error){status=String(error)}}result.push({...n,status,commit})}return {status:action==='status'&&result.some(n=>!['ok','unlocked'].includes(n.status))?'failed':'success',packages:result};
  }
  if(action==='reinit'){for(const n of order)if(select(n)){matched=true;await inspect(n,!!options.force);await initialize(n,await must(n.repo,'rev-parse','HEAD'),true)}if(options.selector&&!matched)throw Error(`spm 未找到 ${options.selector}`);return {status:'success'}}
  const all=Object.entries(state.packages).map(([key,entry])=>({key:relative(key,'状态路径'),entry})).sort((a,b)=>b.key.length-a.key.length);
  const selectedRoots=options.selector?all.filter(n=>[n.key,n.entry.name].includes(options.selector!)&&!(options.noDev&&isDev(n.key,n.entry))).map(n=>n.key):[];
  if(options.selector&&!selectedRoots.length)throw Error(`spm 未安装 ${options.selector}`);
  const selected=all.filter(n=>!(options.noDev&&isDev(n.key,n.entry))&&(action==='prune'?!desired.has(n.key):!options.selector||selectedRoots.some(r=>under(n.key,r))));
  for(const n of selected){
   const repo=path.join(root,n.key);await noLinks(repo);
   if(options.noDev&&all.some(d=>isDev(d.key,d.entry)&&under(d.key,n.key)))throw Error(`spm ${n.key} 含受保护开发子树`);
   if(options.noDev&&roots.some(d=>d.dev&&under(path.relative(root,d.repo),n.key)))throw Error(`spm ${n.key} 含声明的开发子树`);
   if(action==='prune'&&[...desired.keys()].some(k=>k!==n.key&&under(k,n.key)))throw Error(`spm ${n.key} 含仍声明子树`);
   if(await exists(repo)){const isGit=await git(repo,['rev-parse','--show-toplevel'],true);if(!isGit.ok||isGit.out!==repo){if(!options.force)throw Error(`spm ${n.key} 已非独立Git工作区`)}else if(!options.force&&await dirty(repo))throw Error(`spm ${n.key} 有本地修改，拒绝删除`)}
  }
  for(const n of selected){await fs.rm(path.join(root,n.key),{recursive:true,force:true});delete state.packages[n.key]}await save(stateFile,state);
  if(action==='prune'&&lock){for(const [key,entry] of Object.entries(lock.packages))if(!desired.has(key)&&!(options.noDev&&isDev(key,entry)))delete lock.packages[key];await save(lockFile,lock)}
  return {status:'success',removed:selected.map(n=>n.key)};
 }
 const walk=async(m:Manifest,base:string,parent:string,stack:string[],development:boolean,refreshParent=false,depth=0):Promise<void>=>{
  if(depth>64)throw Error('spm 递归超过64层');
  for(const n of dependencies(m,base,parent,development,depth===0&&!options.noDev)){
   register(n);await noLinks(n.repo);if(stack.includes(n.origin))throw Error(`spm 递归环 ${[...stack,n.origin].join(' -> ')}`);
   const previous=lock?.packages[n.key];const refresh=refreshParent||update&&(!options.selector||select(n));if(options.selector&&select(n))matched=true;
   if(lock&&!refresh&&(!previous||previous.name!==n.name||previous.source!==n.source||previous.ref!==n.ref))throw Error(`spm 锁不匹配 ${n.key}；请显式 update`);
   const created=!await exists(n.repo);if(created){await fs.mkdir(path.dirname(n.repo),{recursive:true});await must(root,'clone','--origin','origin',n.origin,n.repo);delete state.packages[n.key];await save(stateFile,state)}else await inspect(n,!!options.force,!!data.branch);
   let commit:string;
   if(previous&&!refresh){commit=previous.commit;if(!/^[a-f0-9]{40,64}$/.test(commit))throw Error(`spm 锁提交无效 ${n.key}`);if(!(await git(n.repo,['cat-file','-e',commit+'^{commit}'],true)).ok){await git(n.repo,['fetch','origin',commit],true);if(!(await git(n.repo,['cat-file','-e',commit+'^{commit}'],true)).ok)await must(n.repo,'fetch','--force','--tags','origin');await must(n.repo,'cat-file','-e',commit+'^{commit}')}}
   else if(options.selector&&!refresh&&!created)commit=await must(n.repo,'rev-parse','HEAD');
   else{const fetched=await git(n.repo,['fetch','--force','--tags','origin',n.ref],true);if(!fetched.ok){if(!/^[a-f0-9]{4,64}$/i.test(n.ref))throw Error(`spm ref 不存在 ${n.ref}: ${fetched.error}`);await must(n.repo,'fetch','--force','--tags','origin');commit=await must(n.repo,'rev-parse','--verify',n.ref+'^{commit}')}else commit=await must(n.repo,'rev-parse','--verify','FETCH_HEAD^{commit}')}
   const head=await must(n.repo,'rev-parse','HEAD');
   if(data.branch){
    const protect=async(tip:string)=>{if(!tip||tip===commit||[previous,state.packages[n.key]].some(e=>e?.source===n.source&&e.commit===tip)||(await git(n.repo,['merge-base','--is-ancestor',tip,commit],true)).ok)return;throw Error(`spm ${n.key} 有额外/分叉提交 ${tip}，force 不丢弃提交`)};
    if(!created){await protect(head);const branch=await git(n.repo,['show-ref','--verify','--hash','refs/heads/'+data.branch],true);if(branch.ok)await protect(branch.out)}await inspect(n,!!options.force);await must(n.repo,'checkout','--no-track','-B',data.branch,commit);
   }else await must(n.repo,'checkout','--detach',commit);
   resolved[n.key]={name:n.name,source:n.source,ref:n.ref,commit,...n.dev?{dev:true}:{}};
   configs.delete(n.repo);
   await walk((await packageConfig(n.repo)).manifest,n.repo,n.logical,[...stack,n.origin],n.dev,refresh,depth+1);
   await initialize(n,commit);
  }
 };
 await walk(data,root,'',[],false);
 if(options.selector&&!matched)throw Error(`spm update 未找到 ${options.selector}`);
 if(options.noDev)for(const [key,entry] of Object.entries(lock?.packages??{}))if(isDev(key,entry))resolved[key]={...entry,dev:true};
 // 首次全部 spm 初始化成功才发布成功锁；失败保留此前成功锁。
 if(!lock||update)await save(lockFile,{version:1,packages:resolved});await save(stateFile,state);
 return {status:'success',packages:resolved};
}
export async function syncDependencies(config:Manifest,ctx:Context,options:Options={}){
 if(options.action==='list'||options.action==='status')return execute(config,ctx,options);
 return withProjectLock(ctx.paths.projectDir,()=>execute(config,ctx,options),ctx.signal);
}
export const installers={spm:(config:Manifest,ctx:Context)=>syncDependencies(config,ctx)};
