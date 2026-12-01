import {access,glob,readFile,readdir,realpath,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {Context,Hook,Ref,Resolved,Rule,TargetSpec} from '../../core/types.js';
import type {LinuxPlan} from './runner.js';

export interface KernelModuleOptions {
 kernelDir:string; name?:string; modules?:string[]; arch?:string; crossCompile?:string;
 sourceDir?:string; exclude?:string[]; kbuild?:string|boolean; files?:string[]; includes?:string[];
 defines?:string[]|Record<string,string|number|boolean>; cflags?:string[];
 makeVars?:Record<string,string|number>; make?:string; env?:Record<string,string>;
 extraSymbols?:string[]; symbolDeps?:Ref[]; deps?:Ref[]; dependencies?:(ctx:Context)=>Ref[]|Promise<Ref[]>;
 default?:boolean; defaultProfile?:string; profiles?:Record<string,Partial<KernelModuleOptions>>;
 before?:Hook; after?:Hook; [key:string]:any;
}
const helper=fileURLToPath(new URL('./runner.js',import.meta.url));
const exists=async(p:string)=>access(p).then(()=>true,()=>false);
const absolute=(root:string,p:string)=>path.resolve(root,p);
const safeName=(name:string)=>{if(!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) throw Error('Invalid kernel module name: '+name);return name;};
function makePath(file:string) {if(!/^[\p{L}\p{N}_./+@-]+$/u.test(file)) throw Error('Kbuild cannot safely represent this path: '+file);return file;}
function flag(value:string) {if(/[\0\r\n]/.test(value)) throw Error('Invalid Kbuild flag');return "'"+value.replaceAll('$',()=> '$$').replaceAll('$$(src)','$(src)').replaceAll('#','\\#').replaceAll("'","'\\''")+"'";}
function merged(ctx:Context,options:KernelModuleOptions):KernelModuleOptions {
 const base=ctx.spec??options,profile=ctx.profile===null||ctx.profile===undefined?{}:base.profiles?.[ctx.profile]??{};
 const value={...base,...profile} as KernelModuleOptions;
 for(const key of ['files','includes','cflags','extraSymbols','symbolDeps','deps','exclude']) if(base[key]||profile[key]) value[key]=[...(base[key]??[]),...(profile[key]??[])];
 value.makeVars={...base.makeVars,...profile.makeVars};value.env={...base.env,...profile.env};
 const asList=(v:any):string[]=>Array.isArray(v)?v:Object.entries(v??{}).filter(([,item])=>item!==false).map(([key,item])=>item===true?key:key+'='+item);
 const definitions=new Map<string,string>();for(const item of [...asList(base.defines),...asList(profile.defines)]) definitions.set(item.split('=')[0],item);value.defines=[...definitions.values()];return value;
}
async function executable(program:string,cwd:string,env:Record<string,string>) {
 const candidates=program.includes('/')?[absolute(cwd,program)]:(env.PATH??process.env.PATH??'').split(path.delimiter).map(dir=>path.resolve(cwd,dir,program));
 for(const candidate of candidates) try{await access(candidate,1);if((await stat(candidate)).isFile()) return await realpath(candidate);}catch{}
 throw Error('Kbuild executable not found: '+program);
}
const ignoredDirs=new Set(['.git','.svn','.jmake','.cache','node_modules']);
function generated(name:string) {return /(?:\.o|\.ko|\.cmd|\.mod|\.mod\.c|\.symvers)$/.test(name)||['Module.symvers','modules.order','.jmake-inflight','.jmake-staged.json','.jmake-kernel.json','.jmake-lock'].includes(name);}
async function scan(root:string,buildRoot:string,excluded:string[]) {
 const files:Array<{source:string;relative:string}>=[];
 async function walk(dir:string,relative:string,ancestors:Set<string>) {
  const actual=await realpath(dir);if(ancestors.has(actual)) throw Error('Source-directory symlink cycle: '+dir);const stack=new Set(ancestors).add(actual);
  for(const entry of await readdir(dir,{withFileTypes:true})) {
   const source=path.join(dir,entry.name),member=path.join(relative,entry.name);
   if(source===buildRoot||source.startsWith(buildRoot+path.sep)) continue;
   const s=entry.isSymbolicLink()?await stat(source):entry;
   if(excluded.some(pattern=>path.matchesGlob(member,pattern)||(s.isDirectory()&&path.matchesGlob(path.join(member,'.jmake-probe'),pattern)))) continue;
   if(s.isDirectory()) {if(!ignoredDirs.has(entry.name)) await walk(source,member,stack);}
   else if(s.isFile()&&!generated(entry.name)) files.push({source:await realpath(source),relative:member});
  }
 }
 await walk(root,'',new Set());return files.sort((a,b)=>a.relative.localeCompare(b.relative));
}
async function preparedKernel(root:string,requestedArch?:string) {
 const required=['Makefile','.config','include/config/kernel.release','include/config/auto.conf','include/generated/autoconf.h','Module.symvers'];const inputs=[];
 for(const file of required) {const name=path.join(root,file);if(!(await stat(name).catch(()=>undefined))?.isFile()) throw Error('Kernel tree is not prepared; missing '+name);inputs.push(await realpath(name));}
 const release=(await readFile(path.join(root,'include/config/kernel.release'),'utf8')).trim(),config=await readFile(path.join(root,'.config'),'utf8');
 if(!release||!/^CONFIG_MODULES=y$/m.test(config)) throw Error('Kernel tree must have CONFIG_MODULES=y and a real kernel.release');
 const detected=/^CONFIG_UML=y$/m.test(config)?'um':/^CONFIG_X86_64=y$/m.test(config)?'x86_64':/^CONFIG_ARM64=y$/m.test(config)?'arm64':/^CONFIG_ARM=y$/m.test(config)?'arm':/^CONFIG_RISCV=y$/m.test(config)?'riscv':undefined;
 const arch=requestedArch??detected;if(!arch||!/^[A-Za-z0-9_]+$/.test(arch)) throw Error('Specify the prepared kernel architecture with arch');
 if(detected&&arch!==detected&&!(arch==='x86'&&detected==='x86_64')) throw Error(`Requested ARCH=${arch} does not match prepared kernel ARCH=${detected}`);
 return {release,arch,inputs};
}
async function resolveModule(ctx:Context,options:KernelModuleOptions):Promise<Resolved> {
 const config=merged(ctx,options),project=ctx.paths.projectDir;
 if(!ctx.paths.targetDir) throw Error('kernelModule requires an instance targetDir');
 if(typeof config.kernelDir!=='string'||!config.kernelDir) throw Error('kernelModule requires kernelDir for the actual prepared target kernel');
 const kernelDir=makePath(await realpath(absolute(project,config.kernelDir))),sourceRoot=await realpath(absolute(project,config.sourceDir??'.'));
 const targetDir=makePath(ctx.paths.targetDir),moduleDir=path.join(targetDir,'kbuild');if(sourceRoot===targetDir||sourceRoot.startsWith(targetDir+path.sep)) throw Error('Module sourceDir must not be inside its targetDir');
 const kernel=await preparedKernel(kernelDir,config.arch),modules=(config.modules??[config.name??ctx.name!]).map(safeName);
 if(!modules.length||new Set(modules).size!==modules.length) throw Error('Declare unique module names');
 let existingKbuild:string|undefined;
 if(config.kbuild!==false&&(config.kbuild!==undefined||config.files===undefined)) {
  const candidates=typeof config.kbuild==='string'?[absolute(sourceRoot,config.kbuild)]:[path.join(sourceRoot,'Kbuild'),path.join(sourceRoot,'Makefile')];
  for(const file of candidates) if(await exists(file)) {existingKbuild=await realpath(file);break;}
  if(config.kbuild&&!existingKbuild) throw Error('Declared Kbuild does not exist in '+sourceRoot);
 }
 const sources=await scan(sourceRoot,ctx.paths.buildRoot,config.exclude??['**/build/**','**/dist/**','**/out/**']);
 let body='';
 if(!existingKbuild) {
  if(modules.length!==1) throw Error('Generated Kbuild supports one module; use existing Kbuild for modules[]');
  const selected=new Set<string>();for(const pattern of config.files??['**/*.c']) {if(!/[?*{}[\]]/.test(pattern)&&!await exists(absolute(sourceRoot,pattern))) throw Error('Declared kernel source is missing: '+pattern);for await(const file of glob(pattern,{cwd:sourceRoot})) {const relative=path.normalize(file);if(sources.some(member=>member.relative===relative)) selected.add(relative);}}
  if(!selected.size) throw Error('Generated kernelModule files matched no sources');
  const objects=[];for(const relative of [...selected].sort()) {makePath(relative);if(!/\.(?:c|S|s)$/.test(relative)) throw Error('Unsupported Kbuild source: '+relative);
   let member=relative;if(relative===modules[0]+'.c') {member='_jmake_'+modules[0]+'_main.c';if(sources.some(s=>s.relative===member)) throw Error('Reserved generated staging name: '+member);sources.push({source:sources.find(s=>s.relative===relative)!.source,relative:member});}
   objects.push(member.replace(/\.(?:c|S|s)$/,'.o'));
  }
  body=`obj-m += ${modules[0]}.o\n${modules[0]}-y := ${objects.join(' ')}\n`;
 }
 const flags=[...(config.includes??[]).map(include=>{const file=absolute(sourceRoot,include),relative=path.relative(sourceRoot,file);return '-I'+(!relative.startsWith('..'+path.sep)&&relative!=='..'?'$(src)/'+relative:file);})];
 const definitions=Array.isArray(config.defines)?config.defines:Object.entries(config.defines??{}).filter(([,value])=>value!==false).map(([key,value])=>value===true?key:key+'='+value);
 for(const definition of definitions) {if(!/^[A-Za-z_][A-Za-z0-9_]*(?:=.*)?$/.test(definition)) throw Error('Invalid kernel define: '+definition);flags.push('-D'+definition);}
 flags.push(...config.cflags??[]);if(flags.length) body+='ccflags-y += '+flags.map(flag).join(' ')+'\n';
 const symbols=(config.extraSymbols??[]).map(file=>absolute(project,file));
 for(const ref of config.symbolDeps??[]) {const dependency=ctx.target(ref),info=dependency.metadata.linux;
  if(!dependency.artifacts.symvers||!info) throw Error('Symbol dependency has no kernelModule symvers role: '+JSON.stringify(ref));
  if(info.release!==kernel.release||info.arch!==kernel.arch||info.kernelDir!==kernelDir) throw Error('Kernel symbol dependency ABI does not match: '+dependency.key);
  symbols.push(dependency.artifacts.symvers);
 }
 const makeExecutable=await executable(config.make??'make',project,config.env??{}),makeVars={...config.makeVars};
 for(const key of Object.keys(makeVars)) if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)||['M','MO','O','KBUILD_EXTMOD','KBUILD_EXTMOD_OUTPUT','KBUILD_OUTPUT','KBUILD_SRC','MAKEFLAGS','MFLAGS','MAKE','srctree','objtree','src','obj'].includes(key)) throw Error('Reserved or invalid Kbuild makeVar: '+key);
 if(makeVars.ARCH!==undefined&&String(makeVars.ARCH)!==kernel.arch) throw Error('makeVars.ARCH conflicts with prepared arch');delete makeVars.ARCH;
 if(makeVars.KBUILD_EXTRA_SYMBOLS!==undefined) throw Error('Use extraSymbols or symbolDeps instead of makeVars.KBUILD_EXTRA_SYMBOLS');
 if(config.crossCompile) makeVars.CROSS_COMPILE=config.crossCompile;
 const makeArgs=['-j1','-C',kernelDir,'M='+moduleDir,'ARCH='+kernel.arch,...Object.entries(makeVars).map(([key,value])=>key+'='+value),...(symbols.length?['KBUILD_EXTRA_SYMBOLS='+symbols.map(makePath).join(' ')]:[]),'modules'];
 const symvers=path.join(moduleDir,'Module.symvers'),ko=modules.map(name=>path.join(moduleDir,name+'.ko')),abiFile=path.join(moduleDir,'.jmake-abi.json'),outputs=[...ko,symvers,abiFile];
 const manifest:LinuxPlan={version:1,kernelInputs:kernel.inputs,sourceRoot,targetDir,moduleDir,kernelDir,release:kernel.release,arch:kernel.arch,sources,kbuild:body,existingKbuild,makeExecutable,makeArgs,env:config.env??{},modules,outputs,abiFile};
 const manifestFile=path.join(targetDir,'linux-plan.json'),encoded=Buffer.from(JSON.stringify(manifest)+'\n').toString('base64'),chunks=encoded.match(/.{1,24000}/g)??[];
 const inputs=[manifestFile,helper,makeExecutable,...kernel.inputs,...new Set(sources.map(member=>member.source)),...(existingKbuild?[existingKbuild]:[]),...symbols];
 // All outputs, including mirror/staging and Kbuild invocation, are created by public Rules.
 const rules:Rule[]=[{outputs:[manifestFile],inputs:[helper],command:[process.execPath,helper,'--manifest',manifestFile,...chunks],restat:true,description:'Plan kernel module '+modules.join(', ')},{inputs,outputs,command:[process.execPath,helper,'--build',manifestFile],always:true,restat:true,env:config.env,description:`Kbuild ${modules.join(', ')} (${kernel.release}, ARCH=${kernel.arch}, -j1)`}];
 const artifacts:Record<string,string>={primary:ko[0],ko:ko[0],symvers,abi:abiFile};for(let i=0;i<modules.length;i++) artifacts[modules[i]+'.ko']=ko[i];
 return {outputs,artifacts,rules,metadata:{...config.metadata,linux:{kernelDir,release:kernel.release,arch:kernel.arch,moduleDir,modules,ko,symvers,abi:abiFile,innerJobs:1,mode:existingKbuild?'existing':'generated'}}};
}
/** Describe an isolated external Kbuild module through the public Target/Rule API. */
export function kernelModule(options:KernelModuleOptions):TargetSpec {
 return {...options,dependencies:async(ctx:Context)=>{const config=merged(ctx,options);const dynamic=options.dependencies?await options.dependencies(ctx):[];return [...config.deps??[],...config.symbolDeps??[],...dynamic];},resolve:(ctx:Context)=>resolveModule(ctx,options)};
}
