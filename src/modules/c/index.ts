import path from 'node:path';
import {glob} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import type {Context,Ref,Resolved,Rule,TargetSpec} from '../../core/types.js';
import {merge,checkDefines,type Layer} from './options.js';
import {gcc,clang,tools,targetFlags,type GccOptions,type ClangOptions} from './toolchain.js';
export {gcc,clang,replace};
export type {GccOptions,ClangOptions};
import {replace} from './options.js';
export interface SourceOptions {files:string[];exclude?:string[];defines?:any;cflags?:any;cxxflags?:any;asflags?:any;includes?:any;headers?:any;inputs?:any;orderOnly?:any;language?:string}
export interface CompileOutputContext {object:string;source:string;context:Context}
export interface COptions extends Record<string,any> {files?:string[]|((ctx:Context)=>string[]|Promise<string[]>);perSource?:SourceOptions[];compileOutputs?:(context:CompileOutputContext)=>string[];linkOutputs?:string[];toolchain?:GccOptions;deps?:Ref[];public?:Record<string,any>;interface?:Record<string,any>;profiles?:Record<string,Record<string,any>>}
type Kind='binary'|'static'|'shared'|'object';
interface CMetadata {kind:Kind;compileInterface:Record<string,any>;linkInterface:Record<string,any>;linkClosure:string[];objectOutputs?:string[];linkRequirements:Record<string,any>;abi:Record<string,string>;requiresCxx:boolean;[key:string]:any}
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
export const object=(options:COptions={}):TargetSpec=>definition('object',options);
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
 if(kind==='object'&&files.length!==1)throw Error(`object requires exactly one selected source, got ${files.length}`);
 const tc:GccOptions=value.toolchain??gcc();if(tc.kind&&tc.kind!=='gcc'&&tc.kind!=='clang')throw new Error(`Unsupported toolchain ${tc.kind}`);
 const required=[...(tc.flags??[]),...(tc.sysroot?[`--sysroot=${path.resolve(root,tc.sysroot)}`]:[])];

 const sourceLayers=new Map<string,Layer[]>(files.map(file=>[file,[]]));
 for(const entry of merged.provenance.perSource??[]){
  const group=entry.value as SourceOptions;
  if(!group||!Array.isArray(group.files)||!group.files.length)throw Error('perSource entries require a non-empty files array');
  const allowed=new Set(['files','exclude',...compileFields,'language']);
  for(const field of Object.keys(group))if(!allowed.has(field))throw Error(`Unsupported perSource field: ${field}`);
  const selected=new Set(await sources(ctx,group)),matched=files.filter(file=>selected.has(file));
  if(!matched.length&&entry.source!=='project defaults')throw Error(`perSource files did not match selected sources (${entry.source}): ${group.files.join(', ')}`);
  for(const file of matched)sourceLayers.get(file)!.push({source:`${entry.source}.perSource`,value:pick(group,[...compileFields,'language'])});
 }
 const perFile=new Map(files.map(file=>[file,absoluteInterface(merge([...layers,...sourceLayers.get(file)!]).value,root)]));
 const hasCxx=files.some(file=>{const v=perFile.get(file)!;return v.language?v.language==='c++':isCxx(file);}),requiresCxx=hasCxx||[...used,...exported].some(item=>item.data.requiresCxx);
 const languageFlags=(file:string)=>{
  const selected=perFile.get(file)!,cxx=selected.language?selected.language==='c++':isCxx(file),assembly=selected.language?selected.language.startsWith('assembler'):/\.(s|S|asm)$/.test(file);
  return assembly?[...tc.asflags??[],...selected.asflags??[]]:cxx?[...tc.cflags??[],...tc.cxxflags??[],...selected.cflags??[],...selected.cxxflags??[]]:[...tc.cflags??[],...selected.cflags??[]];
 };
 const first=files[0],firstCxx=first?(perFile.get(first)!.language?perFile.get(first)!.language==='c++':isCxx(first)):false;
 const tool=await tools(tc,root,requiresCxx,kind==='static',value.env??{},[...required,...(first?languageFlags(first):[])],firstCxx),cwd=path.resolve(root,value.cwd??'.');
 const macroFlags=(value.defines??[]).map((define:string)=>`-D${define}`);
 for(const flags of [value.cflags??[],value.cxxflags??[],value.asflags??[]])checkDefines([...required,...(tc.cflags??[]),...macroFlags,...flags]);
 const abi=abiOf(tool.target,tc,value,[...required,...(first?languageFlags(first):[]),...(firstCxx?tool.cxxCommand!:tool.ccCommand).slice(1)]);

 const queried=new Map<string,Awaited<ReturnType<typeof tools>>>();
 queried.set(JSON.stringify([firstCxx,targetFlags([...required,...(first?languageFlags(first):[])])]),tool);
 for(const file of files){
  const selected=perFile.get(file)!,cxx=selected.language?selected.language==='c++':isCxx(file);
  const flags=[...required,...languageFlags(file)],key=JSON.stringify([cxx,targetFlags(flags)]);
  let identity=queried.get(key);if(!identity){identity=await tools(tc,root,cxx,false,value.env??{},flags,cxx);queried.set(key,identity);}
  compatible(abi,abiOf(identity.target,tc,value,[...flags,...(cxx?identity.cxxCommand!:identity.ccCommand).slice(1)]),file);
 }
 for(const item of describe(dependencies(ctx,options)))compatible(abi,item.data.abi,item.key);
 const rules:Rule[]=[],objects:string[]=[],database:any[]=[],commands:any[]=[],written:Record<string,string>={};
 const inputs=(value.inputs??[]).map((file:string)=>path.resolve(root,file));
 const compilation=(file:string,object:string):string[]=>{
  const selected=perFile.get(file)!,ext=path.extname(file),cxx=selected.language?selected.language==='c++':isCxx(file),assembly=selected.language?selected.language.startsWith('assembler'):/^\.(s|S|asm)$/.test(ext);
  if(!selected.language&&!cxx&&!assembly&&ext!=='.c')throw new Error(`Unsupported C/C++ source type: ${file}`);
  const flags=languageFlags(file),macros=(selected.defines??[]).map((define:string)=>`-D${define}`);
  checkDefines([...required,...macros,...flags]);
  const depflags=selected.language==='assembler'||(!selected.language&&(ext==='.s'||ext==='.asm'))
   ?['-x','assembler',...(tc.kind==='clang'?['-fno-integrated-as']:[]),`-Wa,--MD,${object}.d`]
   :['-MMD','-MF',object+'.d','-MQ',object];
  return [...(cxx?tool.cxxCommand!:tool.ccCommand),...required,...(kind==='shared'?['-fPIC']:[]),...flags,...(selected.includes??[]).flatMap((include:string)=>['-I',include]),...macros,...(selected.language?['-x',selected.language]:[]),...depflags,'-c',file,'-o',object];
 };
 const prepareCommand=(expanded:string[],name:string,prefixLength:number)=>{
  const threshold=typeof value.responseFile==='number'?value.responseFile:8192;
  if(value.responseFile===true||(value.responseFile!==false&&expanded.join(' ').length>threshold)) {
   const rsp=path.join(dir,'rsp',name+'.rsp');written[rsp]=expanded.slice(prefixLength).map(arg=>'"'+arg.replaceAll('\\','\\\\').replaceAll('"','\\"')+'"').join('\n')+'\n';
   return {command:[...expanded.slice(0,prefixLength),'@'+rsp],rsp};
  }
  return {command:expanded,rsp:undefined};
 };
 for(const file of files) {
  const object=kind==='object'&&value.output?path.resolve(root,value.output):path.join(dir,'obj',encodeURIComponent(path.basename(file))+'-'+hash(file)+'.o'),expanded=compilation(file,object),selected=perFile.get(file)!,prepared=prepareCommand(expanded,hash(file),(selected.language==='c++'||(!selected.language&&isCxx(file))?tool.cxxCommand!:tool.ccCommand).length);objects.push(object);
  if(value.compileOutputs!==undefined&&typeof value.compileOutputs!=='function')throw Error('compileOutputs must be a function');
  const extra=value.compileOutputs===undefined?[]:value.compileOutputs({object,source:file,context:ctx});
  if(!Array.isArray(extra)||extra.some((file:any)=>typeof file!=='string'||!file))throw Error('compileOutputs must return a string array');
  const cxx=selected.language?selected.language==='c++':isCxx(file);
  rules.push({inputs:[file,...(selected.headers??[]),...(selected.inputs??[]),...(cxx?tool.cxxInputs:tool.ccInputs),...(prepared.rsp?[prepared.rsp]:[])],orderOnly:selected.orderOnly??[],outputs:[object,...extra.map((file:string)=>path.resolve(root,file))],depfile:object+'.d',command:prepared.command,cwd,env:tool.env,description:`${cxx?'CXX':'CC'} ${file}`});
  database.push({directory:cwd,file,output:object,arguments:prepared.command,...(prepared.rsp?{expandedArguments:expanded}:{})});
  commands.push({stage:'compile',file,arguments:prepared.command,expandedArguments:expanded});
 }
 const compileCommands=path.join(dir,'compile_commands.json');written[compileCommands]=JSON.stringify(database,null,2)+'\n';
 const extension=kind==='static'?'.a':kind==='shared'?'.so':/(?:arm|thumb).*none.*eabi/.test(tool.target)?'.elf':'';
 const output=kind==='object'?objects[0]:value.output?path.resolve(root,value.output):path.join(dir,(kind==='binary'?'':'lib')+ctx.name+extension);
 const objectOutputs=new Set([...used,...exported].flatMap(item=>item.data.objectOutputs??[]));
 const uniqueObjects=(items:string[])=>{const seen=new Set<string>();return items.filter(item=>{if(!objectOutputs.has(item))return true;if(seen.has(item))return false;seen.add(item);return true;});};
 const dependencyLink=uniqueObjects(used.flatMap(item=>item.data.linkClosure));
 const dependencyRequirements=used.map(item=>({source:`dependency ${item.key} link`,value:item.data.linkRequirements,protected:true}));
 const linkMerge=merge([{source:'toolchain',value:{ldflags:tc.ldflags??[]},protected:true},...layers.slice(0,2),...dependencyRequirements,...layers.slice(2).filter(layer=>!layer.protected)]);
 const linkValue=absoluteInterface(linkMerge.value,root);
 const linkFiles=uniqueObjects([...dependencyLink,...linkValue.linkFiles??[]]);
 const linkFlags=[...required,...linkValue.ldflags??[],...(linkValue.linkdirs??[]).flatMap((directory:string)=>['-L',directory]),...(linkValue.linkerScript?['-T',linkValue.linkerScript]:[])];
 const sideOutputs=(value.linkOutputs??[]).map((file:string)=>{if(typeof file!=='string'||!file.trim())throw Error('linkOutputs entries must be nonempty paths');return path.resolve(root,file);});
 if(kind==='object'&&sideOutputs.length)throw Error('object does not support linkOutputs');
 if(kind==='static') {
  rules.push({inputs:[...objects,...tool.arInputs,helper],outputs:[output,...sideOutputs],command:[process.execPath,helper,'archive',JSON.stringify(tool.arCommand),output,...objects],cwd,env:tool.env,description:`AR ${output}`});
  commands.push({stage:'archive',arguments:[...tool.arCommand!,'rcs',output,...objects]});
 } else if(kind!=='object') {
  const driver=requiresCxx?tool.cxxCommand!:tool.ccCommand;
  // 对象先建立全部符号需求，再按原顺序扫描归档；归档的位置和重复次数保持不变。
  const dependencyObjects=linkFiles.filter(file=>objectOutputs.has(file)),libraries=linkFiles.filter(file=>!objectOutputs.has(file));
  const expanded=[...driver,...(kind==='shared'?['-shared']:[]),...linkFlags,...objects,...dependencyObjects,...libraries,...(linkValue.links??[]).map((name:string)=>name.startsWith('-')?name:`-l${name}`),'-o',output];
  const prepared=prepareCommand(expanded,'link',driver.length);
  rules.push({inputs:[...objects,...linkFiles,...inputs,...(requiresCxx?tool.cxxInputs:tool.ccInputs),...(linkValue.linkerScript?[linkValue.linkerScript]:[]),...(prepared.rsp?[prepared.rsp]:[])],outputs:[output,...sideOutputs],command:prepared.command,cwd,env:tool.env,description:`LINK ${output}`});commands.push({stage:'link',arguments:prepared.command,expandedArguments:expanded});
 }
 const encoded=Buffer.from(JSON.stringify(written)).toString('base64');
 rules.push({inputs:[helper],outputs:Object.keys(written),command:[process.execPath,helper,'write',...encoded.match(/.{1,32000}/g)??[]],restat:true,cwd:root,description:`C metadata ${ctx.name}:${ctx.profile??''}`});
 const exportLayers:Layer[]=[...exported.map(item=>({source:`dependency ${item.key}`,value:item.data.compileInterface,protected:true})),{source:'public',value:base.public},{source:'interface',value:base.interface},{source:'profile.public',value:profile.public},{source:'profile.interface',value:profile.interface}];
 const compileInterface=absoluteInterface(pick(merge(exportLayers).value,compileFields),root);
 const linkInterface=absoluteInterface(pick(merge([...exported.map(item=>({source:`dependency ${item.key}`,value:item.data.linkRequirements,protected:true})),{source:'public',value:base.public},{source:'interface',value:base.interface},{source:'profile.public',value:profile.public},{source:'profile.interface',value:profile.interface}]).value,linkFields),root);
 const interfaceOnly=describe(interfaceRefs);
 const linkRequirements=kind==='static'||kind==='object'?pick(merge([{source:'static link requirements',value:linkValue,protected:true},...interfaceOnly.map(item=>({source:`dependency ${item.key}`,value:item.data.linkRequirements,protected:true})),{source:'interface',value:base.interface},{source:'profile.interface',value:profile.interface}]).value,linkFields):linkInterface;
 const linkClosure=kind==='binary'?[]:uniqueObjects([output,...(kind==='static'||kind==='object'?[...dependencyLink,...interfaceOnly.flatMap(item=>item.data.linkClosure)]:exported.flatMap(item=>item.data.linkClosure))]);
 merged.provenance.requiredToolchain=[{source:'toolchain',value:{flags:required,cflags:tc.cflags??[],cxxflags:tc.cxxflags??[],asflags:tc.asflags??[],ldflags:tc.ldflags??[]},protected:true}];
 return {outputs:[output,...sideOutputs,compileCommands],artifacts:{primary:output,[kind==='binary'?'executable':kind==='static'?'archive':kind==='object'?'object':'sharedLibrary']:output,compileCommands},rules,
  metadata:{c:{kind,compileInterface,linkInterface,linkClosure,objectOutputs:[...objectOutputs,...(kind==='object'?[output]:[])],linkRequirements,abi,requiresCxx,toolchain:{...tc,...tool},effective:value,provenance:merged.provenance,linkProvenance:linkMerge.provenance,commands,compileCommands}}};
}
