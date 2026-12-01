import path from 'node:path';
import {Worker} from 'node:worker_threads';
import type {DTCConfig,DataOptions,DataResult} from './types.js';
export async function evaluateDetailed(config:DTCConfig|string,options:DataOptions={}):Promise<DataResult>{
 const data=typeof config==='string'?config:config?.data;
 if(typeof data!=='string'||!data)throw Error('dtc.data 必须是非空数据脚本路径');
 options.signal?.throwIfAborted();
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./data-worker.js',import.meta.url),{workerData:{projectDir:path.resolve(options.projectDir??process.cwd()),data,metadata:options.metadata??(typeof config==='string'?true:config.metadata)}});
  let finished=false;
  const cleanup=()=>options.signal?.removeEventListener('abort',abort);
  const abort=()=>{if(finished)return;finished=true;cleanup();void worker.terminate();reject(options.signal?.reason??Error('DTC cancelled'))};
  worker.once('message',answer=>{if(finished)return;finished=true;cleanup();void worker.terminate();answer.error?reject(Error(answer.error)):resolve(answer)});
  worker.once('error',error=>{if(finished)return;finished=true;cleanup();reject(error)});
  worker.once('exit',code=>{if(!finished){finished=true;cleanup();reject(Error(`DTC Worker 未返回数据（exit ${code}）`))}});
  options.signal?.addEventListener('abort',abort,{once:true});if(options.signal?.aborted)abort();
 });
}
export async function evaluate(config:DTCConfig|string,options:DataOptions={}){return (await evaluateDetailed(config,options)).tree}
export async function query(config:DTCConfig|string,dotted:string,options:DataOptions={}){
 const tree=await evaluate(config,options);if(dotted==='.'||dotted==='root')return tree;
 const {getPath}=await import('./reference/get-path.js');return getPath(tree,dotted.replace(/^root\./,''));
}
