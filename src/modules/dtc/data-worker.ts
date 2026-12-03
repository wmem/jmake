import {withPathContext} from '../../core/paths.js';
import {beginTrace,traceCount,flushTrace} from '../../core/trace.js';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire,registerHooks} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {getCallSites} from 'node:util';
import {parentPort,workerData} from 'node:worker_threads';
import {mergeInto} from './reference/merge.js';
import {getPath} from './reference/get-path.js';
import {replacePath} from './reference/replace-path.js';
import {removePath} from './reference/remove-path.js';
import {updatePath} from './reference/update-path.js';
import {updateRoot} from './reference/update-root.js';
import {applyObjectMetadata} from './reference/object-meta.js';
const executed=beginTrace('dtc.worker.execute');traceCount('dtc.worker.execute');
const root:Record<string,any>={},observed=new Set<string>(),active:string[]=[],merged=new Set<string>();
const require=createRequire(import.meta.url),self=fileURLToPath(import.meta.url);
registerHooks({resolve(specifier,context,next){const result=next(specifier,context);if(result.url.startsWith('file:'))observed.add(fs.realpathSync(fileURLToPath(result.url)));return result}});
function include(file:string){
 const end=beginTrace('dtc.worker.include');traceCount('dtc.worker.include');
 try {
 file=fs.realpathSync(file);
 if(active.includes(file))throw Error(`DTC include cycle: ${[...active,file].join(' → ')}`);
 if(merged.has(file))return;
 active.push(file);observed.add(file);
 try{const mod=require(file);if(mod.default!==undefined)mergeInto(root,mod.default);merged.add(file)}
 catch(error){throw new Error(`DTC ${file}: ${String(error)}`,{cause:error})}
 finally{active.pop()}
 }finally{end()}
}
Object.assign(globalThis,{
 dtc_get:(p:string)=>getPath(root,p),dtc_get_root:()=>root,
 dtc_replace:(p:string,v:any)=>replacePath(root,p,v),dtc_remove:(p:string)=>removePath(root,p),
 dtc_update:(p:string,v:any)=>updatePath(root,p,v),dtc_update_root:(v:any)=>updateRoot(root,v),
 dtc_include:(relative:string)=>{
  if(typeof relative!=='string'||!relative)throw Error('dtc_include 需要非空文件路径');
  const caller=getCallSites(64).map(s=>s.scriptName).find(s=>(s.startsWith('file:')||s.startsWith('/'))&&(s.startsWith('file:')?fileURLToPath(s):s)!==self);
  if(!caller)throw Error('DTC 无法定位 include 发起文件');
  const base=caller.startsWith('file:')?caller:pathToFileURL(caller).href;
  include(relative.startsWith('file:')?fileURLToPath(new URL(relative)):path.resolve(path.dirname(fileURLToPath(base)),relative));
 }
});
function serializable(value:any,field:string,ancestors:Set<any>){
 if(value===null||typeof value==='string'||typeof value==='boolean')return;
 if(typeof value==='number'&&Number.isFinite(value))return;
 if(typeof value!=='object'||!Array.isArray(value)&&Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null)throw Error(`DTC 非可序列化字段 ${field}: ${typeof value}`);
 if(ancestors.has(value))throw Error(`DTC 循环数据字段 ${field}`);
 ancestors.add(value);
 if(Array.isArray(value))for(let i=0;i<value.length;i++)serializable(value[i],`${field}[${i}]`,ancestors);
 else for(const key of Reflect.ownKeys(value)){if(typeof key==='symbol')throw Error(`DTC 非可序列化 symbol 字段 ${field}`);serializable(value[key],field+'.'+key,ancestors)}
 ancestors.delete(value);
}
try{
 withPathContext(workerData.pathContext,()=>include(path.resolve(workerData.projectDir,workerData.data)));
 const validated=beginTrace('dtc.worker.validate');try{serializable(root,'root',new Set())}finally{validated()}
 if(workerData.metadata!==false){const end=beginTrace('dtc.worker.metadata');try{applyObjectMetadata(root)}finally{end()}}
 traceCount('dtc.worker.observedFiles',observed.size);
 executed();flushTrace();parentPort!.postMessage({tree:root,files:[...observed].sort()});
}catch(error){
 let cause:any=error,code='';while(cause){code=cause.code??code;cause=cause.cause}
 executed();flushTrace();parentPort!.postMessage({error:code==='ERR_REQUIRE_ASYNC_MODULE'?`DTC 数据依赖图首版不支持 top-level await (${code})：${String(error)}`:String(error)});
}finally{executed();flushTrace()}
