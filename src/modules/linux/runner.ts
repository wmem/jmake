import {access,copyFile,lstat,mkdir,readFile,rename,rm,stat,utimes,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {constants} from 'node:os';
import {pathToFileURL} from 'node:url';
export interface LinuxPlan {
 version:1; kernelInputs:string[]; sourceRoot:string; targetDir:string; moduleDir:string; kernelDir:string; release:string; arch:string;
 sources:Array<{source:string;relative:string}>; kbuild:string; existingKbuild?:string;
 makeExecutable:string; makeArgs:string[]; env:Record<string,string>; modules:string[]; outputs:string[]; abiFile:string;
}
const exists=async(p:string)=>access(p).then(()=>true,()=>false);
async function atomic(file:string,text:string) {await mkdir(path.dirname(file),{recursive:true});const temp=file+'.tmp-'+process.pid;await writeFile(temp,text);await rename(temp,file);}
async function writeChanged(file:string,text:string) {if(await readFile(file,'utf8').catch(()=>undefined)!==text) await atomic(file,text);}
async function noLinks(file:string) {
 let part=path.parse(file).root;for(const segment of file.slice(part.length).split(path.sep)) {part=path.join(part,segment);try{if((await lstat(part)).isSymbolicLink()) throw Error('Refusing redirected module path: '+part);}catch(error:any){if(error.code==='ENOENT') return;throw error;}}
}
function destination(plan:LinuxPlan,relative:string) {
 const result=path.resolve(plan.moduleDir,relative);if(!relative||!result.startsWith(plan.moduleDir+path.sep)) throw Error('Unsafe staged member: '+relative);return result;
}
async function signature(file:string) {const s=await stat(file,{bigint:true});return {mtime:String(s.mtimeNs),size:String(s.size)};}
async function execute(plan:LinuxPlan) {
 if(plan.version!==1||plan.moduleDir!==path.join(plan.targetDir,'kbuild')||!path.isAbsolute(plan.targetDir)) throw Error('Invalid module plan');
 await noLinks(plan.moduleDir);
 const inflight=path.join(plan.moduleDir,'.jmake-inflight'),indexFile=path.join(plan.moduleDir,'.jmake-staged.json'),kernelFile=path.join(plan.moduleDir,'.jmake-kernel.json');
 let previous:Record<string,any>=JSON.parse(await readFile(indexFile,'utf8').catch(()=>'{}'));
 const kernelState=JSON.stringify({kernelDir:plan.kernelDir,release:plan.release,arch:plan.arch,inputs:await Promise.all(plan.kernelInputs.map(async file=>[file,await signature(file)]))});
 const priorKernel=await readFile(kernelFile,'utf8').catch(()=>undefined);
 const membership=JSON.stringify(plan.sources.map(s=>[s.relative,s.source]).sort()),oldMembership=JSON.stringify(Object.entries(previous).map(([relative,value])=>[relative,value.source]).sort());
 // A killed make cannot certify internal .o/.cmd files. Membership changes also
 // invalidate Kbuild's cached knowledge of previously nonexistent inputs.
 if(await exists(inflight)||(priorKernel!==undefined&&priorKernel!==kernelState)||(Object.keys(previous).length>0&&oldMembership!==membership)) {await rm(plan.moduleDir,{recursive:true,force:true});previous={};}
 await mkdir(plan.moduleDir,{recursive:true});await writeFile(inflight,String(process.pid)+'\n');
 const next:Record<string,any>={};const desired=new Set(plan.sources.map(source=>source.relative));
 for(const relative of Object.keys(previous)) if(!desired.has(relative)) {const file=destination(plan,relative);await noLinks(file);await rm(file,{force:true});}
 for(const member of plan.sources) {
  const file=destination(plan,member.relative);await noLinks(file);const original=await signature(member.source),old=previous[member.relative];
  const current=await signature(file).catch(()=>undefined);
  if(!old||old.source!==member.source||old.mtime!==original.mtime||old.size!==original.size||old.destMtime!==current?.mtime||old.destSize!==current?.size) {
   await mkdir(path.dirname(file),{recursive:true});await copyFile(member.source,file);const sourceStat=await stat(member.source);await utimes(file,sourceStat.atime,sourceStat.mtime);
  }
  const copied=await signature(file);next[member.relative]={source:member.source,...original,destMtime:copied.mtime,destSize:copied.size};
 }
 let kbuild=plan.kbuild;
 if(plan.existingKbuild) kbuild=(await readFile(plan.existingKbuild,'utf8'))+'\n'+kbuild;
 await writeChanged(path.join(plan.moduleDir,'Kbuild'),kbuild);
 if(next.Kbuild) {const final=await signature(path.join(plan.moduleDir,'Kbuild'));next.Kbuild.destMtime=final.mtime;next.Kbuild.destSize=final.size;}
 await atomic(indexFile,JSON.stringify(next)+'\n');await atomic(kernelFile,kernelState);
 const env={...process.env,...plan.env};for(const key of ['MAKEFLAGS','MFLAGS','KBUILD_OUTPUT','KBUILD_EXTMOD']) delete env[key];
 process.stderr.write('jmake linux: '+JSON.stringify([plan.makeExecutable,...plan.makeArgs])+'\n');
 const code=await new Promise<number>((resolve,reject)=>{
  const child=spawn(plan.makeExecutable,plan.makeArgs,{cwd:plan.moduleDir,env,stdio:'inherit'});child.once('error',reject);child.once('close',(code,signal)=>resolve(signal?128+(constants.signals[signal]??1):code??1));
 });
 if(code!==0) throw Error(`Kbuild failed with exit ${code}`);
 const modules=[];
 for(const name of plan.modules) {
  const file=path.join(plan.moduleDir,name+'.ko'),bytes=await readFile(file);const vermagic=bytes.toString('latin1').match(/vermagic=([^\0]+)/)?.[1];
  if(!vermagic||(vermagic!==plan.release&&!vermagic.startsWith(plan.release+' '))) throw Error(`Module ${name} vermagic does not match prepared kernel ${plan.release}: ${vermagic}`);
  if(bytes[0]!==0x7f||bytes.toString('ascii',1,4)!=='ELF') throw Error('Not an ELF kernel module: '+file);
  const machine=bytes[5]===1?bytes.readUInt16LE(18):bytes.readUInt16BE(18);modules.push({name,ko:file,vermagic,elfMachine:machine});
 }
 for(const file of plan.outputs.filter(file=>file!==plan.abiFile)) if(!(await lstat(file)).isFile()) throw Error('Missing regular module output: '+file);
 await writeChanged(plan.abiFile,JSON.stringify({kernelDir:plan.kernelDir,release:plan.release,arch:plan.arch,modules},null,2)+'\n');
 await rm(inflight);
}
async function main() {
 const mode=process.argv[2];
 if(mode==='--manifest') {const output=process.argv[3];const text=Buffer.from(process.argv.slice(4).join(''),'base64').toString('utf8');JSON.parse(text);await writeChanged(output,text);}
 else if(mode==='--build') await execute(JSON.parse(await readFile(process.argv[3],'utf8')));
 else throw Error('Invalid Linux helper invocation');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) main().catch(error=>{process.stderr.write(String(error)+'\n');process.exitCode=1;});
