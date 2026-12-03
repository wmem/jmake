import {access,copyFile,lstat,mkdir,readFile,rename,rm,stat,utimes,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {constants} from 'node:os';
import {pathToFileURL} from 'node:url';
import {trackCommandInputs} from './dependencies.js';

export interface LinuxPlan {
 version:2; mode:'generated'|'makefile';
 kernelInputs:string[]; targetDir:string; moduleDir:string; kernelDir:string; release:string; arch:string;
 sources:string[]; makefileText:string;
 makeExecutable:string; makeArgs:string[]; cwd:string; outputDir:string;
 env:Record<string,string>; modules:string[]; outputs:string[]; abiFile:string;
}
const exists=async(file:string)=>access(file).then(()=>true,()=>false);
async function atomic(file:string,text:string) {
 await mkdir(path.dirname(file),{recursive:true});
 const temp=file+'.tmp-'+process.pid;
 await writeFile(temp,text);
 await rename(temp,file);
}
async function writeChanged(file:string,text:string) {
 if(await readFile(file,'utf8').catch(()=>undefined)!==text) await atomic(file,text);
}
async function noLinks(file:string) {
 let part=path.parse(file).root;
 for(const segment of file.slice(part.length).split(path.sep)) {
  part=path.join(part,segment);
  try {
   if((await lstat(part)).isSymbolicLink()) throw Error('Refusing redirected module path: '+part);
  }catch(error:any) {
   if(error.code==='ENOENT') return;
   throw error;
  }
 }
}
async function signature(file:string) {
 const value=await stat(file,{bigint:true});
 return {mtime:String(value.mtimeNs),size:String(value.size)};
}
async function publish(source:string,destination:string) {
 if(source===destination)return;
 const original=await signature(source),current=await signature(destination).catch(()=>undefined);
 if(original.mtime===current?.mtime&&original.size===current?.size)return;
 await copyFile(source,destination);
 const info=await stat(source);
 await utimes(destination,info.atime,info.mtime);
}
async function execute(plan:LinuxPlan) {
 if(plan.version!==2||!['generated','makefile'].includes(plan.mode)||plan.moduleDir!==path.join(plan.targetDir,'kbuild')||!path.isAbsolute(plan.targetDir)) {
  throw Error('Invalid module plan');
 }
 await noLinks(plan.moduleDir);
 const inflight=path.join(plan.moduleDir,'.jmake-inflight');
 const kernelFile=path.join(plan.moduleDir,'.jmake-kernel.json');
 if(plan.mode==='generated') {
  const state=JSON.stringify({
   version:3,kernelDir:plan.kernelDir,release:plan.release,arch:plan.arch,sources:plan.sources,
   inputs:await Promise.all(plan.kernelInputs.map(async file=>[file,await signature(file)]))
  });
  const previous=await readFile(kernelFile,'utf8').catch(()=>undefined);
  if(await exists(inflight)||(previous!==undefined&&previous!==state)) {
   await rm(plan.moduleDir,{recursive:true,force:true});
  }
  await mkdir(plan.moduleDir,{recursive:true});
  await writeChanged(path.join(plan.moduleDir,'Makefile'),plan.makefileText);
  await atomic(kernelFile,state);
 }else{
  await mkdir(plan.moduleDir,{recursive:true});
 }
 await writeFile(inflight,String(process.pid)+'\n');
 const env={...process.env,...plan.env};
 for(const key of ['MAKEFLAGS','MFLAGS','KBUILD_OUTPUT','KBUILD_EXTMOD']) delete env[key];
 // 构建前也处理已有记录，旧版本产物升级后无需先手动清理。
 await trackCommandInputs(plan.outputDir,plan.kernelDir,env);
 process.stderr.write('jmake linux: '+JSON.stringify([plan.makeExecutable,...plan.makeArgs])+'\n');
 const code=await new Promise<number>((resolve,reject)=>{
  const child=spawn(plan.makeExecutable,plan.makeArgs,{cwd:plan.cwd,env,stdio:'inherit'});
  child.once('error',reject);
  child.once('close',(code,signal)=>resolve(signal?128+(constants.signals[signal]??1):code??1));
 });
 if(code!==0) throw Error('Module make failed with exit '+code);
 await trackCommandInputs(plan.outputDir,plan.kernelDir,env);
 const modules=[];
 for(const name of plan.modules) {
  const source=path.join(plan.outputDir,name+'.ko');
  if(!(await lstat(source)).isFile())throw Error('Missing regular module output: '+source);
  const bytes=await readFile(source);
  const vermagic=bytes.toString('latin1').match(/vermagic=([^\0]+)/)?.[1];
  if(!vermagic||(vermagic!==plan.release&&!vermagic.startsWith(plan.release+' '))) {
   throw Error(`Module ${name} vermagic does not match prepared kernel ${plan.release}: ${vermagic}`);
  }
  if(bytes.length<20||bytes[0]!==0x7f||bytes.toString('ascii',1,4)!=='ELF') {
   throw Error('Not an ELF kernel module: '+source);
  }
  const machine=bytes[5]===1?bytes.readUInt16LE(18):bytes.readUInt16BE(18);
  modules.push({name,ko:path.join(plan.moduleDir,name+'.ko'),vermagic,elfMachine:machine});
 }
 const symbols=path.join(plan.outputDir,'Module.symvers');
 if(!(await lstat(symbols)).isFile())throw Error('Missing regular symbol output: '+symbols);
 for(const module of modules)await publish(path.join(plan.outputDir,module.name+'.ko'),module.ko);
 await publish(symbols,path.join(plan.moduleDir,'Module.symvers'));
 await writeChanged(plan.abiFile,JSON.stringify({kernelDir:plan.kernelDir,release:plan.release,arch:plan.arch,modules},null,2)+'\n');
 await rm(inflight);
}
async function main() {
 const mode=process.argv[2];
 if(mode==='--manifest') {
  const output=process.argv[3];
  const text=Buffer.from(process.argv.slice(4).join(''),'base64').toString('utf8');
  JSON.parse(text);
  await writeChanged(output,text);
 }else if(mode==='--build'){
  await execute(JSON.parse(await readFile(process.argv[3],'utf8')));
 }else{
  throw Error('Invalid Linux helper invocation');
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
 main().catch(error=>{process.stderr.write(String(error)+'\n');process.exitCode=1;});
}
