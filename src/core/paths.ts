import {AsyncLocalStorage} from 'node:async_hooks';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {getCallSites} from 'node:util';

export interface JmakePathAPI {
 projectDir():string;
 scriptDir():string;
 cwd():string;
 projectPath(value:string):string;
 scriptPath(value:string):string;
 cwdPath(value:string):string;
}
export interface JmakeAPI extends JmakePathAPI {use(name:string):Promise<any>}
export interface PathContext {readonly projectDir:string;readonly cwd:string}
declare global {var jmake:Readonly<JmakeAPI>}

const contexts=new AsyncLocalStorage<PathContext>();
const self=fileURLToPath(import.meta.url);
export function currentPathContext():PathContext|undefined{return contexts.getStore()}
export function pathContext(projectDir:string):PathContext {
 return Object.freeze({projectDir:path.resolve(projectDir),cwd:contexts.getStore()?.cwd??process.cwd()});
}
function active():PathContext {
 const context=contexts.getStore();
 if(!context)throw Error('jmake 路径 API 当前没有工程上下文');
 return context;
}
function scriptDir():string {
 // 使用真实执行文件，避免 source map 将发行包路径替换成未安装的 TS 源文件。
 for(const site of getCallSites(200,{sourceMap:false})) {
  const name=site.scriptName;
  const file=name.startsWith('file:')?fileURLToPath(name):path.isAbsolute(name)?name:undefined;
  if(file&&file!==self)return path.dirname(file);
 }
 throw Error('jmake.scriptDir 无法定位调用脚本，请从文件脚本中调用');
}
function resolve(value:string,base:()=>string):string {
 if(typeof value!=='string'||value.includes('\0'))throw Error('jmake 路径必须是无 NUL 的字符串');
 return path.isAbsolute(value)?path.normalize(value):path.resolve(base(),value);
}
export const jmake:Readonly<JmakeAPI>=Object.freeze({
 use:async(name:string)=>(await import('./builtins.js')).useBuiltin(name),
 projectDir:()=>active().projectDir,scriptDir,cwd:()=>active().cwd,
 projectPath:(value:string)=>resolve(value,()=>active().projectDir),
 scriptPath:(value:string)=>resolve(value,scriptDir),
 cwdPath:(value:string)=>resolve(value,()=>active().cwd)
});
export function withPathContext<T>(context:PathContext,fn:()=>T):T {
 if(!Object.hasOwn(globalThis,'jmake'))Object.defineProperty(globalThis,'jmake',{value:jmake,writable:false,configurable:false,enumerable:false});
 else if(globalThis.jmake!==jmake)throw Error('全局 jmake 名称已被占用，无法注入路径 API');
 if(!context||!path.isAbsolute(context.projectDir)||!path.isAbsolute(context.cwd))throw Error('jmake 路径上下文需要绝对 projectDir 和 cwd');
 return contexts.run(Object.freeze({projectDir:context.projectDir,cwd:context.cwd}),fn);
}
// DTC 可显式覆盖解析基准；独立调用时仍使用 Node 当前工作目录。
export function defaultProjectDir(explicit?:string):string {
 return path.resolve(explicit??contexts.getStore()?.projectDir??process.cwd());
}
