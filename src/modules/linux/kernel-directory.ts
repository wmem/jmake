import {readFile,realpath,stat} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {parseEnv} from 'node:util';

/** 构建时按需选择目录；选中的配置无效时立即报错，不换用其他内核。 */
export async function kernelDirectory(configured:unknown,requested:unknown,projectDir:string):Promise<string> {
 let value=configured,source='Target/Profile kernelDir';
 if(value===undefined){value=requested;source='parameters.linux.kernelDir';}
 if(value===undefined){value=process.env.JMAKE_KERNEL_DIR;source='进程环境变量 JMAKE_KERNEL_DIR';}
 if(value===undefined){
  const file=path.join(projectDir,'.env');source=file+' 中的 JMAKE_KERNEL_DIR';
  try{value=parseEnv(await readFile(file,'utf8')).JMAKE_KERNEL_DIR;}
  catch(error:any){if(error.code!=='ENOENT')throw Error(`无法读取内核目录配置 ${file}：${error.message}`,{cause:error});}
 }
 if(value===undefined){
  if(os.platform()!=='linux')throw Error('默认当前运行内核目录只适用于 Linux，请配置 kernelDir 或 JMAKE_KERNEL_DIR');
  value=path.join('/lib/modules',os.release(),'build');source='当前运行内核默认目录';
 }
 if(typeof value!=='string'||!value.trim()||value.includes('\0'))throw Error(`${source} 必须是非空内核目录`);
 const directory=path.resolve(projectDir,value);
 try{
  const resolved=await realpath(directory);if(!(await stat(resolved)).isDirectory())throw Error('不是目录');return resolved;
 }catch(error){throw Error(`无法使用内核目录 ${directory}（来自 ${source}）：${error instanceof Error?error.message:String(error)}`,{cause:error});}
}
