import path from 'node:path';
import {glob} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import type {Context,Ref,Resolved,Rule,TargetSpec} from '../../core/types.js';
import {merge,checkDefines,type Layer} from './options.js';
import {gcc,tools,type GccOptions} from './toolchain.js';
export {gcc,replace};
export type {GccOptions};
import {replace} from './options.js';
export interface COptions extends Record<string,any> {files?:string[]|((ctx:Context)=>string[]|Promise<string[]>);toolchain?:GccOptions;deps?:Ref[];public?:Record<string,any>;interface?:Record<string,any>;profiles?:Record<string,Record<string,any>>}
type Kind='binary'|'static'|'shared';
interface CMetadata {kind:Kind;compileInterface:Record<string,any>;linkInterface:Record<string,any>;linkClosure:string[];linkRequirements:Record<string,any>;abi:Record<string,string>;requiresCxx:boolean;[key:string]:any}
const helper=fileURLToPath(new URL('./helper.js',import.meta.url));
const isCxx=(file:string)=>/\.(cc|cp|cpp|CPP|cxx|c\+\+|C)$/.test(file);
const hash=(text:string)=>createHash('sha256').update(text).digest('hex').slice(0,16);
const compileFields=['includes','defines','headers','inputs','orderOnly','cflags','cxxflags','asflags'];
const linkFields=['ldflags','links','linkdirs','linkFiles','linkerScript'];
const pick=(value:any,fields:string[])=>Object.fromEntries(fields.filter(field=>value?.[field]!==undefined).map(field=>[field,value[field]]));
const local=(ctx:Context,options:COptions)=>({defaults:(ctx.defaults?.c??ctx.defaults??{}) as any,base:options,profile:ctx.profile===null?{}:options.profiles?.[ctx.profile??'']??{}});
function dependencies(ctx:Context,options:COptions):Ref[] {
 const {defaults,base,profile}=local(ctx,options);
 return [...relation(defaults,base,profile),...relation(undefined,base.public,profile.public),...relation(undefined,base.interface,profile.interface)];
}
const relation=(defaults:any,base:any,profile:any):Ref[]=>merge([{source:'defaults',value:defaults},{source:'target',value:base},{source:'profile',value:profile}]).value.deps??[];
function abiOf(target:string,tc:GccOptions,value:any,flags:string[]):Record<string,string> {
 const abi:Record<string,string>={target};
 for(const explicit of [tc.abi,value.abi])if(typeof explicit==='string')abi.tag=explicit;else if(explicit)Object.assign(abi,explicit);
 for(const flag of flags) {
  const match=flag.match(/^-(m(?:arch|cpu|abi|float-abi|fpu))=(.+)$/);if(match)abi[match[1]]=match[2];
  if(flag==='-m32'||flag==='-m64')abi.bits=flag.slice(2);
  if(flag==='-fshort-enums'||flag==='-fno-short-enums')abi.shortEnums=String(flag==='-fshort-enums');
 }
 return abi;
}
function compatible(own:Record<string,string>,other:Record<string,string>,name:string) {for(const [field,value] of Object.entries(other))if(own[field]!==undefined&&own[field]!==value)throw new Error(`Incompatible ABI ${field}: ${own[field]} versus ${value} from ${name}`);else own[field]=value}
async function sources(ctx:Context,value:any):Promise<string[]> {
 const root=ctx.paths.projectDir;
 const expand=async(patterns:string[])=>{const result:string[]=[];for(const pattern of patterns) {
  if(typeof pattern!=='string')throw new Error('files/exclude entries must be strings');
  if(/[*?\[\]{}]/.test(pattern)) {const matches:string[]=[];for await(const file of glob(pattern,{cwd:root}))matches.push(path.resolve(root,file));result.push(...matches.sort())}
  else result.push(path.resolve(root,pattern));
 }return result};
 const omitted=new Set(await expand(value.exclude??[]));
 return [...new Set(await expand(value.files??[]))].filter(file=>!omitted.has(file));
}
function absoluteInterface(value:Record<string,any>,project:string):Record<string,any> {
 const result={...value};for(const key of ['includes','headers','inputs','orderOnly','linkdirs','linkFiles'])if(result[key])result[key]=result[key].map((file:string)=>path.resolve(project,file));if(result.linkerScript)result.linkerScript=path.resolve(project,result.linkerScript);return result;
}
function definition(kind:Kind,options:COptions):TargetSpec {
 return {...options,dependencies:ctx=>dependencies(ctx,options),resolve:ctx=>resolve(ctx,kind,options)};
}
export const binary=(options:COptions={}):TargetSpec=>definition('binary',options);
export const staticLibrary=(options:COptions={}):TargetSpec=>definition('static',options);
export const sharedLibrary=(options:COptions={}):TargetSpec=>definition('shared',options);

async function resolve(ctx:Context,kind:Kind,options:COptions):Promise<Resolved> {
 if(!ctx.paths.targetDir||!ctx.name)throw new Error('C targets require an instance context');
 const {defaults,base,profile}=local(ctx,options),root=ctx.paths.projectDir,dir=ctx.paths.targetDir;
 const privateRefs=relation(defaults,base,profile);
 const publicRefs=relation(undefined,base.public,profile.public);
 const interfaceRefs=relation(undefined,base.interface,profile.interface);
 const describe=(refs:Ref[])=>refs.map(ref=>ctx.target(ref)).map(instance=>({key:instance.key,data:instance.metadata.c as CMetadata|undefined})).filter((item):item is {key:string;data:CMetadata}=>!!item.data);
 const used=describe([...privateRefs,...publicRefs]),exported=describe([...publicRefs,...interfaceRefs]);
 const layers:Layer[]=[{source:'library defaults',value:{toolchain:gcc()}},{source:'project defaults',value:defaults},
  ...used.map(item=>({source:`dependency ${item.key}`,value:item.data.compileInterface,protected:true})),
  {source:'target',value:base},{source:'target.public',value:base.public},{source:`profile ${ctx.profile??'<base>'}`,value:profile},{source:`profile ${ctx.profile??'<base>'}.public`,value:profile.public}];
 // File functions execute only in resolve after all preparation callbacks.
 for(const layer of layers)if(typeof layer.value?.files==='function')layer.value={...layer.value,files:await layer.value.files(ctx)};
 const merged=merge(layers),value=absoluteInterface(merged.value,root),files=await sources(ctx,value);
 const hasCxx=value.language?value.language==='c++':files.some(isCxx),requiresCxx=hasCxx||[...used,...exported].some(item=>item.data.requiresCxx);
 const tc:GccOptions=value.toolchain??gcc();if(tc.kind&&tc.kind!=='gcc')throw new Error(`Unsupported toolchain ${tc.kind}`);
 const tool=await tools(tc,root,requiresCxx,kind==='static',value.env??{}),cwd=path.resolve(root,value.cwd??'.');
 const required=[...(tc.flags??[]),...(tc.sysroot?[`--sysroot=${path.resolve(root,tc.sysroot)}`]:[])];
 const macroFlags=(value.defines??[]).map((define:string)=>`-D${define}`);
 for(const flags of [value.cflags??[],value.cxxflags??[],value.asflags??[]])checkDefines([...required,...(tc.cflags??[]),...macroFlags,...flags]);
 const abi=abiOf(tool.target,tc,value,required);
 const languageFlags=(file:string)=>{
  const cxx=value.language?value.language==='c++':isCxx(file),assembly=value.language?value.language.startsWith('assembler'):/\.(s|S|asm)$/.test(file);
  return assembly?[...tc.asflags??[],...value.asflags??[]]:cxx?[...tc.cflags??[],...tc.cxxflags??[],...value.cflags??[],...value.cxxflags??[]]:[...tc.cflags??[],...value.cflags??[]];
 };
 for(const file of files)compatible(abi,abiOf(tool.target,tc,value,[...required,...languageFlags(file)]),file);
 for(const item of describe(dependencies(ctx,options)))compatible(abi,item.data.abi,item.key);
 const rules:Rule[]=[],objects:string[]=[],database:any[]=[],commands:any[]=[],written:Record<string,string>={};
 const inputs=(value.inputs??[]).map((file:string)=>path.resolve(root,file));
 const headers=(value.headers??[]).map((file:string)=>path.resolve(root,file));
 const orderOnly=(value.orderOnly??[]).map((file:string)=>path.resolve(root,file));
 const compilation=(file:string,object:string):string[]=>{
  const ext=path.extname(file),cxx=value.language?value.language==='c++':isCxx(file),assembly=value.language?value.language.startsWith('assembler'):/^\.(s|S|asm)$/.test(ext);
  if(!value.language&&!cxx&&!assembly&&ext!=='.c')throw new Error(`Unsupported C/C++ source type: ${file}`);
  const flags=languageFlags(file);
  checkDefines([...required,...macroFlags,...flags]);
  return [cxx?tool.cxx!:tool.cc,...required,...(kind==='shared'?['-fPIC']:[]),...flags,...(value.includes??[]).flatMap((include:string)=>['-I',include]),...macroFlags,...(value.language?['-x',value.language]:[]),...(value.language==='assembler'||(!value.language&&(ext==='.s'||ext==='.asm'))?['-x','assembler',`-Wa,--MD,${object}.d`]:['-MMD','-MF',object+'.d','-MQ',object]),'-c',file,'-o',object];
 };
 const prepareCommand=(expanded:string[],name:string)=>{
  const threshold=typeof value.responseFile==='number'?value.responseFile:8192;
  if(value.responseFile===true||(value.responseFile!==false&&expanded.join(' ').length>threshold)) {
   const rsp=path.join(dir,'rsp',name+'.rsp');written[rsp]=expanded.slice(1).map(arg=>'"'+arg.replaceAll('\\','\\\\').replaceAll('"','\\"')+'"').join('\n')+'\n';
   return {command:[expanded[0],'@'+rsp],rsp};
  }
  return {command:expanded,rsp:undefined};
 };
 for(const file of files) {
  const object=path.join(dir,'obj',encodeURIComponent(path.basename(file))+'-'+hash(file)+'.o'),expanded=compilation(file,object),prepared=prepareCommand(expanded,hash(file));objects.push(object);
  rules.push({inputs:[file,...headers,...inputs,...(prepared.rsp?[prepared.rsp]:[])],orderOnly,outputs:[object],depfile:object+'.d',command:prepared.command,cwd,env:tool.env,description:`${value.language==='c++'||isCxx(file)?'CXX':'CC'} ${file}`});
  database.push({directory:cwd,file,output:object,arguments:prepared.command,...(prepared.rsp?{expandedArguments:expanded}:{})});
  commands.push({stage:'compile',file,arguments:prepared.command,expandedArguments:expanded});
 }
 const compileCommands=path.join(dir,'compile_commands.json');written[compileCommands]=JSON.stringify(database,null,2)+'\n';
 const extension=kind==='static'?'.a':kind==='shared'?'.so':tool.target.includes('arm-none-eabi')?'.elf':'';
 const output=value.output?path.resolve(root,value.output):path.join(dir,(kind==='binary'?'':'lib')+ctx.name+extension);
 const dependencyLink=used.flatMap(item=>item.data.linkClosure);
 const dependencyRequirements=used.map(item=>({source:`dependency ${item.key} link`,value:item.data.linkRequirements,protected:true}));
 const linkMerge=merge([{source:'toolchain',value:{ldflags:tc.ldflags??[]},protected:true},...layers.slice(0,2),...dependencyRequirements,...layers.slice(2).filter(layer=>!layer.protected)]);
 const linkValue=absoluteInterface(linkMerge.value,root);
 const linkFiles=[...dependencyLink,...linkValue.linkFiles??[]];
 const linkFlags=[...required,...linkValue.ldflags??[],...(linkValue.linkdirs??[]).flatMap((directory:string)=>['-L',directory]),...(linkValue.linkerScript?['-T',linkValue.linkerScript]:[])];
 if(kind==='static') {
  rules.push({inputs:[...objects,tool.ar!,helper],outputs:[output],command:[process.execPath,helper,'archive',tool.ar!,output,...objects],cwd,env:tool.env,description:`AR ${output}`});
  commands.push({stage:'archive',arguments:[tool.ar,'rcs',output,...objects]});
 } else {
  const expanded=[requiresCxx?tool.cxx!:tool.cc,...(kind==='shared'?['-shared']:[]),...linkFlags,...objects,...linkFiles,...(linkValue.links??[]).map((name:string)=>name.startsWith('-')?name:`-l${name}`),'-o',output];
  const prepared=prepareCommand(expanded,'link');
  rules.push({inputs:[...objects,...linkFiles,...inputs,...(linkValue.linkerScript?[linkValue.linkerScript]:[]),...(prepared.rsp?[prepared.rsp]:[])],outputs:[output],command:prepared.command,cwd,env:tool.env,description:`LINK ${output}`});commands.push({stage:'link',arguments:prepared.command,expandedArguments:expanded});
 }
 const encoded=Buffer.from(JSON.stringify(written)).toString('base64');
 rules.push({inputs:[helper],outputs:Object.keys(written),command:[process.execPath,helper,'write',...encoded.match(/.{1,32000}/g)??[]],restat:true,cwd:root,description:`C metadata ${ctx.name}:${ctx.profile??''}`});
 const exportLayers:Layer[]=[...exported.map(item=>({source:`dependency ${item.key}`,value:item.data.compileInterface,protected:true})),{source:'public',value:base.public},{source:'interface',value:base.interface},{source:'profile.public',value:profile.public},{source:'profile.interface',value:profile.interface}];
 const compileInterface=absoluteInterface(pick(merge(exportLayers).value,compileFields),root);
 const linkInterface=absoluteInterface(pick(merge([...exported.map(item=>({source:`dependency ${item.key}`,value:item.data.linkRequirements,protected:true})),{source:'public',value:base.public},{source:'interface',value:base.interface},{source:'profile.public',value:profile.public},{source:'profile.interface',value:profile.interface}]).value,linkFields),root);
 const interfaceOnly=describe(interfaceRefs);
 const linkRequirements=kind==='static'?pick(merge([{source:'static link requirements',value:linkValue,protected:true},...interfaceOnly.map(item=>({source:`dependency ${item.key}`,value:item.data.linkRequirements,protected:true})),{source:'interface',value:base.interface},{source:'profile.interface',value:profile.interface}]).value,linkFields):linkInterface;
 const linkClosure=kind==='binary'?[]:[output,...(kind==='static'?[...dependencyLink,...interfaceOnly.flatMap(item=>item.data.linkClosure)]:exported.flatMap(item=>item.data.linkClosure))];
 merged.provenance.requiredToolchain=[{source:'toolchain',value:{flags:required,cflags:tc.cflags??[],cxxflags:tc.cxxflags??[],asflags:tc.asflags??[],ldflags:tc.ldflags??[]},protected:true}];
 return {outputs:[output,compileCommands],artifacts:{primary:output,[kind==='binary'?'executable':kind==='static'?'archive':'sharedLibrary']:output,compileCommands},rules,
  metadata:{c:{kind,compileInterface,linkInterface,linkClosure,linkRequirements,abi,requiresCxx,toolchain:{...tc,...tool},effective:value,provenance:merged.provenance,linkProvenance:linkMerge.provenance,commands,compileCommands}}};
}
