import {AsyncLocalStorage} from 'node:async_hooks';
import {readFile} from 'node:fs/promises';
import {availableParallelism} from 'node:os';
import path from 'node:path';
import {parseEnv} from 'node:util';

const requestJobs=new AsyncLocalStorage<number>();
function positiveJobs(value:unknown,source:string,environment=false):number {
 const jobs=environment&&typeof value==='string'&&/^[1-9][0-9]*$/.test(value.trim())?Number(value.trim()):value;
 if(typeof jobs!=='number'||!Number.isSafeInteger(jobs)||jobs<1)throw Error(`${source} must be a positive safe integer（必须是正安全整数）`);
 return jobs;
}
/** 显式请求覆盖同时作用于外层 Ninja 和内部 Linux Make，不限制嵌套总并发。 */
export function withBuildJobs<T>(jobs:number|undefined,run:()=>T):T {
 return jobs===undefined?run():requestJobs.run(positiveJobs(jobs,'jobs'),run);
}
export const currentBuildJobs=()=>requestJobs.getStore();

/** 按需读取所选工程的并行度；不向 process.env 注入 .env 内容。 */
export async function buildJobs(projectDir:string,configured?:number):Promise<number> {
 const requested=currentBuildJobs();
 if(requested!==undefined)return requested;
 if(configured!==undefined)return positiveJobs(configured,'jobs');
 let value=process.env.JMAKE_JOBS,source='进程环境变量 JMAKE_JOBS';
 if(value===undefined){
  const file=path.join(projectDir,'.env');source=file+' 中的 JMAKE_JOBS';
  try{value=parseEnv(await readFile(file,'utf8')).JMAKE_JOBS;}
  catch(error:any){if(error.code!=='ENOENT')throw Error(`无法读取工程并行度配置 ${file}`,{cause:error});}
 }
 return value===undefined?availableParallelism():positiveJobs(value,source,true);
}
