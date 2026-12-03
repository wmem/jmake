import path from 'node:path';
import type {DTCConfig,DTCGroups} from './types.js';

export function groupName(name:unknown):asserts name is string {
 if(typeof name!=='string'||!/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(name))throw Error(`非法 DTC 组名：${String(name)}`);
}
export function selectGroups(groups:DTCGroups,group?:string):Array<[string,DTCConfig]> {
 if(!groups||typeof groups!=='object'||Array.isArray(groups)||![Object.prototype,null].includes(Object.getPrototypeOf(groups)))throw Error('dtc 必须是非空命名分组对象，例如 {app: {data, tpl}}');
 const names=Object.keys(groups);if(!names.length)throw Error('dtc 必须至少包含一个命名组');
 for(const name of names)groupName(name);
 if(group!==undefined){groupName(group);if(!Object.hasOwn(groups,group))throw Error(`未知 DTC 组 ${group}；可用组：${names.join(', ')}`);}
 return (group===undefined?names:[group]).map(name=>{
  const config=groups[name];
  if(!config||typeof config!=='object'||Array.isArray(config)||typeof config.data!=='string'||!config.data)throw Error(`DTC 组 ${name} 必须提供非空 data；旧扁平配置请迁移为命名分组 {组名: {data, tpl}}`);
  return [name,config];
 });
}
export function checkGroupOutputs(groups:Iterable<[string,readonly string[]]>,projectDir:string):void {
 const owners=new Map<string,string>();
 for(const [name,outputs]of groups)for(const file of outputs){
  const output=path.resolve(projectDir,file),previous=owners.get(output);
  if(previous!==undefined)throw Error(`DTC 重复输出 ${output}；组 ${previous} 与 ${name}`);
  owners.set(output,name);
 }
}
export async function inGroup<T>(name:string,run:()=>Promise<T>,signal?:AbortSignal):Promise<T> {
 try{return await run();}catch(error){if(signal?.aborted)throw error;throw Error(`DTC 组 ${name}：${error instanceof Error?error.message:String(error)}`,{cause:error});}
}
