import {access,glob,readFile,realpath,stat} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import type {Context,Hook,Ref,Resolved,Rule,TargetSpec} from '../../core/types.js';
import type {LinuxPlan} from './runner.js';
import {legacyProducers} from '../../core/producer.js';
import {kernelDirectory} from './kernel-directory.js';
import {buildJobs} from '../../core/jobs.js';

export interface KernelModuleOptions {
 /** 显式配置固定内核；省略时在构建时从请求、JMAKE_KERNEL_DIR、工程 .env 或当前运行内核选择。 */
 kernelDir?:string;
 name?:string; modules?:string[]; arch?:string; crossCompile?:string;
 /** files 与 makefile 二选一，所有相对路径均以工程根目录为基准。 */
 files?:string[]; includes?:string[]; makefile?:string; outputDir?:string;
 defines?:string[]|Record<string,string|number|boolean>; cflags?:string[]; ldflags?:string[];
 /** 单次 Kbuild 的并行任务数，默认为 1。 */
 jobs?:number; makeVars?:Record<string,string|number>; make?:string; env?:Record<string,string>;
 extraSymbols?:string[]; symbolDeps?:Ref[]; deps?:Ref[]; dependencies?:(ctx:Context)=>Ref[]|Promise<Ref[]>;
 default?:boolean; defaultProfile?:string; profiles?:Record<string,Partial<KernelModuleOptions>>;
 before?:Hook; after?:Hook; metadata?:Record<string,any>;
}
const helper=fileURLToPath(new URL('./runner.js',import.meta.url));
const absolute=(root:string,p:string)=>path.resolve(root,p);
const safeName=(name:string)=>{if(!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) throw Error('Invalid kernel module name: '+name);return name;};
function makePath(file:string) {if(!/^[\p{L}\p{N}_./+@-]+$/u.test(file)) throw Error('Kbuild cannot safely represent this path: '+file);return file;}
function flag(value:string) {if(/[\0\r\n]/.test(value)) throw Error('Invalid Kbuild flag');return "'"+value.replaceAll('$',()=> '$$').replaceAll('$$(src)','$(src)').replaceAll('#','\\#').replaceAll("'","'\\''")+"'";}
function merged(ctx:Context,options:KernelModuleOptions):KernelModuleOptions {
 const base=ctx.spec??options,profile=ctx.profile===null||ctx.profile===undefined?{}:base.profiles?.[ctx.profile]??{};
 const value={...base,...profile} as KernelModuleOptions;
 for(const key of ['files','includes','cflags','ldflags','extraSymbols','symbolDeps','deps'] as const) if(base[key]||profile[key]) value[key]=[...(base[key]??[]),...(profile[key]??[])];
 value.makeVars={...base.makeVars,...profile.makeVars};value.env={...base.env,...profile.env};
 const request=ctx.parameters?.linux;
 if(request!==undefined){
  if(!request||typeof request!=='object'||Array.isArray(request))throw Error('parameters.linux must be an object');
  for(const key of Object.keys(request))if(!['kernelDir','arch','crossCompile','extraSymbols','extraSymbolsByTarget','variant'].includes(key))throw Error('Unknown parameters.linux field: '+key);
  if(request.variant!==undefined&&(typeof request.variant!=='string'||!request.variant||Buffer.byteLength(request.variant)>160||!/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(request.variant)))throw Error('parameters.linux.variant must be a safe nonempty identifier (at most 160 bytes)');
  for(const key of ['arch','crossCompile'] as const)if(request[key]!==undefined){if(typeof request[key]!=='string')throw Error('parameters.linux.'+key+' must be a string');value[key]=request[key];}
  if(request.extraSymbols!==undefined){if(!Array.isArray(request.extraSymbols)||request.extraSymbols.some((file:any)=>typeof file!=='string'))throw Error('parameters.linux.extraSymbols must be a string array');value.extraSymbols=[...value.extraSymbols??[],...request.extraSymbols];}
  if(request.extraSymbolsByTarget!==undefined){
   const scoped=request.extraSymbolsByTarget;
   if(!scoped||typeof scoped!=='object'||Array.isArray(scoped)||Object.values(scoped).some((files:any)=>!Array.isArray(files)||files.some((file:any)=>typeof file!=='string')))throw Error('parameters.linux.extraSymbolsByTarget must map target names to symbol arrays');
   const exact=ctx.name+':'+(ctx.profile??''),fallback=(ctx.profile??null)===(ctx.spec?.defaultProfile??null)?ctx.name:undefined;
   const selected=Object.hasOwn(scoped,exact)?scoped[exact]:fallback&&Object.hasOwn(scoped,fallback)?scoped[fallback]:[];
   value.extraSymbols=[...value.extraSymbols??[],...selected];
  }
 }
 const asList=(v:any):string[]=>Array.isArray(v)?v:Object.entries(v??{}).filter(([,item])=>item!==false).map(([key,item])=>item===true?key:key+'='+item);
 const definitions=new Map<string,string>();for(const item of [...asList(base.defines),...asList(profile.defines)]) definitions.set(item.split('=')[0],item);value.defines=[...definitions.values()];return value;
}
async function executable(program:string,cwd:string,env:Record<string,string>) {
 const candidates=program.includes('/')?[absolute(cwd,program)]:(env.PATH??process.env.PATH??'').split(path.delimiter).map(dir=>path.resolve(cwd,dir,program));
 for(const candidate of candidates) try{await access(candidate,1);if((await stat(candidate)).isFile()) return await realpath(candidate);}catch{}
 throw Error('Kbuild executable not found: '+program);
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
 const jobs=await buildJobs(project,config.jobs);
 if(!Number.isSafeInteger(jobs)||jobs<1) throw Error('kernelModule jobs must be a positive safe integer');
 if(!ctx.paths.targetDir) throw Error('kernelModule requires an instance targetDir');
 const kernelDir=makePath(await kernelDirectory(config.kernelDir,ctx.parameters?.linux?.kernelDir,project));
 // 仅编码内核路径身份：不同请求内核使用独立工作目录，不做文件内容变更检测。
 const variant=ctx.parameters?.linux?createHash('sha256').update(kernelDir).digest('hex').slice(0,16):undefined;
 const kernelTargetDir=variant?path.join(ctx.paths.targetDir,'kernels',variant):ctx.paths.targetDir;
 const requestVariant=ctx.parameters?.linux?.variant;
 const targetDir=makePath(requestVariant?path.join(kernelTargetDir,'variants',requestVariant):kernelTargetDir),moduleDir=path.join(targetDir,'kbuild');
 const kernel=await preparedKernel(kernelDir,config.arch),modules=(config.modules??[config.name??ctx.name!]).map(safeName);
 if(!modules.length||new Set(modules).size!==modules.length) throw Error('Declare unique module names');

 const mode=config.makefile===undefined?'generated':'makefile';
 let makefile:string|undefined;
 const sources:string[]=[];
 const objects:string[]=[];
 let body='';
 if(mode==='makefile'){
  if(config.files!==undefined)throw Error('Choose files or makefile for kernelModule');
  if(typeof config.makefile!=='string'||!config.makefile) throw Error('makefile must be a nonempty path');
  makefile=await realpath(absolute(project,config.makefile));
  if(!(await stat(makefile)).isFile()) throw Error('makefile must name a regular file');
 }else{
  if(modules.length!==1) throw Error('Generated kernelModule supports one module; use makefile for modules[]');
  if(!Array.isArray(config.files)||!config.files.length) throw Error('kernelModule requires files or makefile');
  const selected=new Set<string>();
  for(const pattern of config.files){
   if(!/[?*{}[\]]/.test(pattern)){
    const file=absolute(project,pattern);
    if(!(await stat(file).catch(()=>undefined))?.isFile()) throw Error('Declared kernel source is missing or not a file: '+pattern);
    selected.add(makePath(await realpath(file)));
   }else{
    for await(const file of glob(pattern,{cwd:project})){
     const location=absolute(project,file);
     if((await stat(location)).isFile()) selected.add(makePath(await realpath(location)));
    }
   }
  }
  sources.push(...[...selected].sort());
  if(!sources.length) throw Error('Generated kernelModule files matched no sources');
  for(const source of sources){
   if(!/\.(?:c|S|s)$/.test(source)) throw Error('Unsupported Kbuild source: '+source);
   const relative=path.relative(project,source),local=relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative);
   const object=path.join('obj',local?'project':'external',local?relative:source.slice(path.parse(source).root.length))+'.o';objects.push(object);
   const recipe=source.endsWith('.c')?'cc_o_c':source.endsWith('.s')?'jmake_as_o_s':'as_o_S';
   // 禁止 Make 通过内置的 .c/.S -> .s 隐式规则重写传入的原始源码。
   body+=`${source}: ;\n$(obj)/${object}: $(obj)/%.o: ${source} $(recordmcount_source) FORCE\n\t$(call if_changed_rule,${recipe})\n`;
  }
  if(sources.some(source=>source.endsWith('.s')))body+='quiet_cmd_jmake_as_o_s = $(quiet_cmd_as_o_S)\ncmd_jmake_as_o_s = $(CC) $(a_flags) -Wa,--MD,$(depfile) -c -o $@ $< && sed -i \'1s|:|: $<|\' $(depfile) $(cmd_objtool)\ndefine rule_jmake_as_o_s\n\t$(call cmd_and_fixdep,jmake_as_o_s)\n\t$(call cmd,gen_objtooldep)\nendef\n';
  body=`obj-m := ${modules[0]}.o\n${modules[0]}-y := ${objects.join(' ')}\n`+body;
 }
 const flags=(config.includes??[]).map(include=>'-I'+absolute(project,include));
 const definitions=Array.isArray(config.defines)?config.defines:Object.entries(config.defines??{}).filter(([,value])=>value!==false).map(([key,value])=>value===true?key:key+'='+value);
 for(const definition of definitions) {if(!/^[A-Za-z_][A-Za-z0-9_]*(?:=.*)?$/.test(definition)) throw Error('Invalid kernel define: '+definition);flags.push('-D'+definition);}
 flags.push(...config.cflags??[]);
 if(mode==='generated'&&flags.length) body+='ccflags-y += '+flags.map(flag).join(' ')+'\nasflags-y += '+flags.map(flag).join(' ')+'\n';
 if(mode==='generated'&&config.ldflags?.length) body+='ldflags-y += '+config.ldflags.map(flag).join(' ')+'\n';
 const symbols=(config.extraSymbols??[]).map(file=>absolute(project,file)),symbolDependencies:string[]=[];
 for(const ref of config.symbolDeps??[]) {const dependency=ctx.target(ref),info=dependency.metadata.linux;
  if(!dependency.artifacts.symvers||!info) throw Error('Symbol dependency has no kernelModule symvers role: '+JSON.stringify(ref));
  if(info.release!==kernel.release||info.arch!==kernel.arch||info.kernelDir!==kernelDir) throw Error('Kernel symbol dependency ABI does not match: '+dependency.key);
  symbolDependencies.push(dependency.key);symbols.push(dependency.artifacts.symvers);
 }
 const symbolFiles=[...new Set(symbols)].filter(file=>path.resolve(file)!==path.join(moduleDir,'Module.symvers'));
 const makeExecutable=await executable(config.make??'make',project,config.env??{}),makeVars={...config.makeVars};
 for(const key of Object.keys(makeVars)) if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)||['M','MO','O','KBUILD_EXTMOD','KBUILD_EXTMOD_OUTPUT','KBUILD_OUTPUT','KBUILD_SRC','MAKEFLAGS','MFLAGS','MAKE','srctree','objtree','src','obj'].includes(key)) throw Error('Reserved or invalid Kbuild makeVar: '+key);
 if(makeVars.ARCH!==undefined&&String(makeVars.ARCH)!==kernel.arch) throw Error('makeVars.ARCH conflicts with prepared arch');delete makeVars.ARCH;
 if(makeVars.KBUILD_EXTRA_SYMBOLS!==undefined) throw Error('Use extraSymbols or symbolDeps instead of makeVars.KBUILD_EXTRA_SYMBOLS');
 if(config.crossCompile!==undefined) makeVars.CROSS_COMPILE=config.crossCompile;

 if(config.ldflags?.length){
  if(makeVars.LDFLAGS_MODULE!==undefined) throw Error('Use ldflags or makeVars.LDFLAGS_MODULE, not both');
  makeVars.LDFLAGS_MODULE=config.ldflags.map(flag).join(' ');
 }
 if(mode==='makefile'){
  if(makeVars.KDIR===undefined)makeVars.KDIR=kernelDir;
  if(flags.length){
   if(makeVars.KCFLAGS!==undefined)throw Error('Use cflags/includes/defines or makeVars.KCFLAGS, not both');
   makeVars.KCFLAGS=flags.map(flag).join(' ');
  }
 }
 const variables=['ARCH='+kernel.arch,...Object.entries(makeVars).map(([key,value])=>key+'='+value),...(symbolFiles.length?['KBUILD_EXTRA_SYMBOLS='+symbolFiles.map(makePath).join(' ')]:[])];
 const makeArgs=makefile?['-j'+jobs,'-f',path.basename(makefile),...variables]:['-j'+jobs,'-C',kernelDir,'M='+moduleDir,...variables,'modules'];
 const cwd=makefile?path.dirname(makefile):moduleDir;
 const outputDir=makefile?absolute(project,config.outputDir??cwd):moduleDir;
 const symvers=path.join(moduleDir,'Module.symvers'),ko=modules.map(name=>path.join(moduleDir,name+'.ko')),abiFile=path.join(moduleDir,'.jmake-abi.json'),outputs=[...ko,symvers,abiFile];
 const manifest:LinuxPlan={version:2,mode,kernelInputs:kernel.inputs,targetDir,moduleDir,kernelDir,release:kernel.release,arch:kernel.arch,sources,makefileText:body,makeExecutable,makeArgs,cwd,outputDir,env:config.env??{},modules,outputs,abiFile};
 const manifestFile=path.join(targetDir,'linux-plan.json'),encoded=Buffer.from(JSON.stringify(manifest)+'\n').toString('base64'),chunks=encoded.match(/.{1,24000}/g)??[];
 const inputs=[manifestFile,helper,makeExecutable,...kernel.inputs,...sources,...(makefile?[makefile]:[]),...symbolFiles];
 const rules:Rule[]=[
  {outputs:[manifestFile],inputs:[helper],command:[process.execPath,helper,'--manifest',manifestFile,...chunks],restat:true,description:'Plan kernel module '+modules.join(', ')},
  {inputs,outputs,command:[process.execPath,helper,'--build',manifestFile],always:true,restat:true,env:config.env,description:`Kbuild ${modules.join(', ')} (${kernel.release}, ARCH=${kernel.arch}, -j${jobs})`}
 ];
 // 仅在 Graph 遇到旧配方身份冲突时读取旧计划，普通构建不增加输出扫描。
 const previousPlan=async()=>{
  let text:string;try{text=await readFile(manifestFile,'utf8');}catch(error:any){if(error.code==='ENOENT')return;throw error;}
  let previous:LinuxPlan;try{previous=JSON.parse(text);}catch{return;}
  if(previous?.version!==2||!['generated','makefile'].includes(previous.mode)||previous.targetDir!==targetDir||previous.moduleDir!==moduleDir||previous.abiFile!==abiFile||!Array.isArray(previous.outputs)||JSON.stringify([...previous.outputs].sort())!==JSON.stringify([...outputs].sort()))return;
  return {text,previous};
 };
 legacyProducers.set(rules[0],async()=>{
  const saved=await previousPlan();if(!saved)return;
  const previousChunks=Buffer.from(saved.text).toString('base64').match(/.{1,24000}/g)??[];
  return {...rules[0],command:[process.execPath,helper,'--manifest',manifestFile,...previousChunks]};
 });
 legacyProducers.set(rules[1],async()=>{
  const saved=await previousPlan();if(!saved)return;const previous=saved.previous;
  const strings=(value:unknown):value is string[]=>Array.isArray(value)&&value.every(item=>typeof item==='string');
  if(!strings(previous.kernelInputs)||!strings(previous.sources)||!strings(previous.makeArgs)||typeof previous.makeExecutable!=='string'||typeof previous.cwd!=='string'||!previous.env||typeof previous.env!=='object'||Object.values(previous.env).some(value=>typeof value!=='string'))return;
  const makefileIndex=previous.makeArgs.indexOf('-f');if(previous.mode==='makefile'&&(makefileIndex<0||!previous.makeArgs[makefileIndex+1]))return;
  const makefile=previous.mode==='makefile'?path.resolve(previous.cwd,previous.makeArgs[makefileIndex+1]):undefined;
  const symbols=previous.makeArgs.find(arg=>arg.startsWith('KBUILD_EXTRA_SYMBOLS='))?.slice('KBUILD_EXTRA_SYMBOLS='.length).split(' ').filter(Boolean)??[];
  return {...rules[1],env:previous.env,inputs:[manifestFile,helper,previous.makeExecutable,...previous.kernelInputs,...previous.sources,...(makefile?[makefile]:[]),...symbols]};
 });
 const artifacts:Record<string,string>={primary:ko[0],ko:ko[0],symvers,abi:abiFile};for(let i=0;i<modules.length;i++) artifacts[modules[i]+'.ko']=ko[i];
 return {outputs,artifacts,rules,metadata:{...config.metadata,linux:{kernelDir,release:kernel.release,arch:kernel.arch,moduleDir,modules,ko,symvers,symbolDependencies,abi:abiFile,innerJobs:jobs,mode}}};

}
/** Describe an isolated external Kbuild module through the public Target/Rule API. */
export function kernelModule(options:KernelModuleOptions):TargetSpec {
 return {...options,dependencies:async(ctx:Context)=>{const config=merged(ctx,options);const dynamic=options.dependencies?await options.dependencies(ctx):[];return [...config.deps??[],...config.symbolDeps??[],...dynamic];},resolve:(ctx:Context)=>resolveModule(ctx,options)};
}
