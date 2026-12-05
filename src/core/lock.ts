import { AsyncLocalStorage } from 'node:async_hooks';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { realpath, writeFile, mkdtemp, rm, mkdir, lstat,open } from 'node:fs/promises';
import {StringDecoder} from 'node:string_decoder';
import {setTimeout as delay} from 'node:timers/promises';
import {currentOutput} from './output.js';
import type {OutputHandler} from './types.js';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const runnerPath = fileURLToPath(new URL('../jmake-runner', import.meta.url));
type Session = {project:string; root?:string; child:ChildProcessWithoutNullStreams; run?:(code:number)=>void; closed:boolean; queue:Promise<void>};
const storage = new AsyncLocalStorage<Session>();
export function abortError():Error { const e=new Error('Operation cancelled'); e.name='AbortError'; return e; }
export async function withProjectLock<T>(projectDir:string, fn:()=>Promise<T>|T, signal?:AbortSignal):Promise<T> {
 return acquireLock(projectDir,undefined,fn,signal);
}
/** 仅用于显式隔离上下文；共享工程锁防止普通构建/清理与隔离构建交错。 */
export async function withIsolatedBuildLock<T>(projectDir:string,buildRoot:string,fn:()=>Promise<T>|T,signal?:AbortSignal):Promise<T> {
 return acquireLock(projectDir,path.resolve(buildRoot),fn,signal);
}
/** 文件图只能复用当前隔离根，不能借共享锁写另一个图的状态。 */
export async function withGraphLock<T>(projectDir:string,buildRoot:string,fn:()=>Promise<T>|T,signal?:AbortSignal):Promise<T> {
 const inherited=storage.getStore(),project=await realpath(projectDir);
 if(inherited?.project===project&&inherited.root!==undefined) {
  if(inherited.root!==path.resolve(buildRoot))throw Error('隔离构建不能访问其他构建根的图状态');
  signal?.throwIfAborted();return fn();
 }
 return withProjectLock(project,fn,signal);
}
async function acquireLock<T>(projectDir:string,root:string|undefined,fn:()=>Promise<T>|T,signal?:AbortSignal):Promise<T> {
 const project=await realpath(projectDir);
 const inherited=storage.getStore();
 if(inherited?.project===project) {
  if(inherited.root!==undefined&&inherited.root!==root)throw Error('隔离构建中不能升级工程独占锁或切换隔离根');
  if(signal?.aborted) throw abortError();return fn();
 }
 if(signal?.aborted) throw abortError();
 const state=path.join(project,'.jmake');
 try {await mkdir(state);}catch(error:any){if(error.code!=='EEXIST')throw error;}
 if(!(await lstat(state)).isDirectory())throw Error(`工程状态路径必须是实际目录，不能使用符号链接: ${state}`);
 if(signal?.aborted)throw abortError();
 let args=['--lock',path.join(state,'project.lock'),String(process.pid)];
 if(root!==undefined) {
  const relative=path.relative(project,root);
  if(!relative||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))throw Error('隔离构建根必须位于工程内');
  const directory=path.join(state,'build-locks',relative);
  await mkdir(directory,{recursive:true});
  if(await realpath(directory)!==directory)throw Error('隔离锁目录不能包含符号链接');
  args=['--lock-scope',path.join(state,'project.lock'),path.join(directory,'build.lock'),String(process.pid)];
 }
 const child=spawn(runnerPath,args,{stdio:['pipe','pipe','pipe']});
 const session:Session={project,...(root===undefined?{}:{root}),child,closed:false,queue:Promise.resolve()};
 // Cancellation may close the guardian before the final protocol write.
 child.stdin.on('error',()=>{if(!session.closed)child.kill('SIGTERM')});
 child.stderr.pipe(process.stderr,{end:false});
 let readyResolve!:()=>void, readyReject!:(e:Error)=>void;
 const ready=new Promise<void>((resolve,reject)=>{readyResolve=resolve;readyReject=reject;});
 const closed=new Promise<void>(resolve=>child.once('close',()=>{session.closed=true;session.run?.(130);resolve();readyReject(abortError());}));
 child.once('error',readyReject);
 let buffer=''; child.stdout.setEncoding('utf8'); child.stdout.on('data',(data:string)=>{
  buffer+=data; let newline:number;
  while((newline=buffer.indexOf('\n'))>=0) {const line=buffer.slice(0,newline);buffer=buffer.slice(newline+1);
   if(line==='READY') readyResolve(); else if(line.startsWith('DONE ')) {const done=session.run;session.run=undefined;done?.(Number(line.slice(5)));}}
 });
 const abort=()=>{child.kill('SIGTERM');}; signal?.addEventListener('abort',abort,{once:true});
 try {await ready;if(signal?.aborted) throw abortError();return await storage.run(session,fn);}
 finally {signal?.removeEventListener('abort',abort);if(!session.closed&&!child.stdin.destroyed&&child.stdin.writable) child.stdin.end('CLOSE\n');await closed;}
}
/** Wait before recovering pending records or replacing graph state inside a Hook. */
export async function waitForLockedCommandIdle():Promise<void> {await storage.getStore()?.queue;}
/** Internal request execution under the same native guardian that owns flock. */
export async function runLockedCommand(argv:string[],signal?:AbortSignal,onOutput?:OutputHandler):Promise<number> {
 const session=storage.getStore();if(!session) throw Error('Execution requires project lock');
 const output=onOutput??currentOutput();
 if(output!==undefined&&typeof output!=='function')throw Error('onOutput 必须是函数');
 const queued=session.queue.then(async()=>{
  if(signal?.aborted||session.closed) return 130;
  const dir=await mkdtemp(path.join(tmpdir(),'jmake-run-'));
  const files=output?[path.join(dir,'stdout'),path.join(dir,'stderr')]:[];
  for(const file of files)await writeFile(file,'',{mode:0o600});
  const spec=path.join(dir,'argv'); await writeFile(spec,[...files,...argv].join('\0')+'\0',{mode:0o600});
  const readers=await Promise.all(files.map(async(file,index)=>({file:await open(file,'r'),decoder:new StringDecoder('utf8'),channel:index===0?'stdout' as const:'stderr' as const,position:0})));
  let outputError:unknown;
  const emit=(channel:'stdout'|'stderr',text:string)=>{if(!text||outputError)return;try{output!(channel,text);}catch(error){outputError=error instanceof Error?error:new Error('输出回调失败：'+String(error));session.child.kill('SIGTERM');}};
  const flush=async()=>{for(const reader of readers){const buffer=Buffer.allocUnsafe(64*1024);for(;;){const {bytesRead}=await reader.file.read(buffer,0,buffer.length,reader.position);if(!bytesRead)break;reader.position+=bytesRead;emit(reader.channel,reader.decoder.write(buffer.subarray(0,bytesRead)));}}};
  const abort=()=>session.child.kill('SIGTERM');signal?.addEventListener('abort',abort,{once:true});
  try {
   if(signal?.aborted||session.closed)return 130;
   let done=false;
   const completed=new Promise<number>(resolve=>{session.run=code=>{done=true;resolve(code)};session.child.stdin.write((output?'RUN_LOG ':'RUN ')+spec+'\n');});
   if(output)while(!done){try{await flush();}catch(error){outputError??=error;session.child.kill('SIGTERM');}if(!done)await delay(10);}
   const code=await completed;
   // DONE 在原生 guardian 回收全部写入进程后发出，此时读到 EOF 才结束本次输出。
   if(output){await flush();for(const reader of readers)emit(reader.channel,reader.decoder.end());}
   if(outputError)throw outputError;
   return code;
  }
  finally {signal?.removeEventListener('abort',abort);for(const reader of readers)await reader.file.close();await rm(dir,{recursive:true,force:true});}
 });
 session.queue=queued.then(()=>{},()=>{});return queued;
}
