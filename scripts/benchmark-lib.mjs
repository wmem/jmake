import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
export const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const evidence=path.join(repo,'evidence/g5-performance');
export const fixture=path.join(evidence,'scratch/cmlib-core');
export const frozen=path.join(evidence,'scratch/runtime/node_modules/jmake/bin/jmake.mjs');
export const sample=path.join(repo,'examples/performance/cmlib-core');
export const manifest=JSON.parse(await fs.readFile(path.join(sample,'manifest.json'),'utf8'));
export const readJSON=async file=>JSON.parse(await fs.readFile(file,'utf8'));
export const writeJSON=async(file,value)=>{await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,JSON.stringify(value,null,2)+'\n')};
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function environment(log) {
 const env={...process.env,PATH:path.join(fixture,'bin')+path.delimiter+process.env.PATH,CCACHE_DISABLE:'1',SCCACHE_DISABLE:'1',XMAKE_ROOT:'y',LC_ALL:'C',TERM:'dumb'};
 for(const name of ['CC','CXX','AR','LD','CFLAGS','CXXFLAGS','CPPFLAGS','LDFLAGS','BENCH_LOG'])delete env[name];
 if(log)env.BENCH_LOG=log;
 return env;
}
export async function execute(program,args,options={}) {
 const start=process.hrtime.bigint(),begin=new Date().toISOString();
 const {cwd=fixture,env=environment(),log,allowFailure=false}=options;
 let stdout='',stderr='';
 const child=spawn(program,args,{cwd,env,stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',chunk=>stdout+=chunk);child.stderr.on('data',chunk=>stderr+=chunk);
 const [code,signal]=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve([code,signal]))});
 const result={program,args,cwd,begin,ms:Number(process.hrtime.bigint()-start)/1e6,code,signal,stdout,stderr};
 if(log)await writeJSON(log,result);
 if((code!==0||signal)&&!allowFailure)throw new Error(`${program} ${args.join(' ')} failed (${code}/${signal}):\n${stdout}\n${stderr}`);
 return result;
}
const lua=value=>JSON.stringify(value);
export async function configure(optimization='-O0') {
 const includes=['vendor/cmlib/src/include','vendor/cmlib/src/include/platform','vendor/cmlib/test/support','vendor/cautest/include'].map(file=>path.join(fixture,file));
 const cflags=['-m64','-std=gnu99',optimization,'-g','-Wall','-Wextra','-ffunction-sections','-fdata-sections',`-ffile-prefix-map=${fixture}/=`];
 const ldflags=['-m64'];
 const targets=manifest.targets.map(target=>({...target,files:[...target.files,'vendor/cautest/core/cautest.c',`generated/${target.suite}/main.c`,`generated/${target.suite}/registry.c`].map(file=>path.join(fixture,file))}));
 await writeJSON(path.join(fixture,'configuration.json'),{optimization,cflags,ldflags,includes,targets});
 await fs.writeFile(path.join(fixture,'jmake.js'),`import {readFileSync} from 'node:fs';\nconst config=JSON.parse(readFileSync(new URL('./configuration.json',import.meta.url)));\nexport default async({project,use,target})=>{project({name:'real-cmlib-core',buildRoot:'build/jmake'});const c=await use('@jmake/c');for(const t of config.targets)target(t.name,c.binary({toolchain:c.gcc({cc:${JSON.stringify(path.join(fixture,'bin/gcc'))}}),files:t.files,includes:config.includes,cflags:config.cflags,ldflags:config.ldflags,linkerScript:t.linkerScript,output:'build/jmake/bin/'+t.name,responseFile:false}));};\n`);
 let text=`set_project("real-cmlib-core")\nset_version("1.0.0")\nset_policy("build.ccache", false)\nset_policy("build.warning", true)\ntoolchain("benchmark-gcc")\n set_kind("standalone")\n set_toolset("cc", ${lua(path.join(fixture,'bin/gcc'))})\n set_toolset("ld", ${lua(path.join(fixture,'bin/gcc'))})\ntoolchain_end()\n`;
 for(const target of targets) {
  text+=`target(${lua(target.name)})\n set_kind("binary")\n set_toolchains("benchmark-gcc")\n set_targetdir("build/xmake/bin")\n set_objectdir("build/xmake/obj")\n add_files(${target.files.map(lua).join(',')})\n add_includedirs(${includes.map(lua).join(',')})\n add_cflags(${cflags.map(lua).join(',')}, {force=true})\n add_ldflags(${ldflags.map(lua).join(',')}, {force=true})\n`;
  if(target.linkerScript)text+=` add_ldflags(${lua('-Wl,-T,'+path.join(fixture,target.linkerScript))},{force=true})\n`;
  text+='target_end()\n';
 }
 await fs.writeFile(path.join(fixture,'xmake.lua'),text);
 return {optimization,cflags,ldflags,includes,targets};
}
export async function build(engine,logDir,jobs=20) {
 await fs.rm(logDir,{recursive:true,force:true});await fs.mkdir(logDir,{recursive:true});
 const result=await execute(engine==='jmake'?process.execPath:'xmake',engine==='jmake'?[frozen,'build','-j',String(jobs)]:['build','-j',String(jobs),'-v'],{env:environment(logDir),log:path.join(logDir,'process.json')});
 const actions=await readActions(logDir);
 await writeJSON(path.join(logDir,'actions.json'),actions);
 const progress=[...(result.stdout+'\n'+result.stderr).matchAll(/^\[(\d+)\/(\d+)\] (.*)$/gm)].map(match=>({index:Number(match[1]),total:Number(match[2]),description:match[3]}));
 const ninjaActions=engine==='jmake'?progress.length:null;
 const metadataActions=engine==='jmake'?progress.filter(action=>action.description.startsWith('C metadata ')).length:null;
 const readyActions=engine==='jmake'?progress.filter(action=>!action.description.startsWith('C metadata ')&&!/^(CC|CXX|LINK) /.test(action.description)).length:null;
 return {ms:result.ms,...counts(actions),ninjaActions,metadataActions,readyActions,ninjaMs:actions.filter(a=>a.kind==='ninja'&&a.end).reduce((sum,a)=>sum+(a.end-a.start)/1e6,0),actions};
}
export async function readActions(directory) {
 const result=[];
 for(const name of (await fs.readdir(directory)).filter(name=>name.endsWith('.bin')).sort()) {
  const fields=(await fs.readFile(path.join(directory,name))).toString().split('\0');
  const [kind,start,pid,count]=fields,argc=Number(count),argv=fields.slice(4,4+argc),tail=fields.slice(4+argc);
  const source=argv.find(arg=>arg.endsWith('.c'));
  const stage=kind==='ninja'?'ninja':argv.includes('-c')?(source&&path.resolve(fixture,source).startsWith(fixture+path.sep)?'compile':'probe-compile'):argv.some(arg=>arg.endsWith('.o'))?'link':'query';
  result.push({kind,start:Number(start),pid:Number(pid),argv,source,stage,...(tail[0]?{end:Number(tail[0]),code:Number(tail[1])}:{})});
 }
 return result;
}
export function counts(actions) {return Object.fromEntries(['compile','link','probe-compile','query','ninja'].map(stage=>[stage,actions.filter(action=>action.stage===stage).length]))}
export async function validateOutputs(engine,directory) {
 const result=[];
 for(const target of manifest.targets) {
  const file=path.join(fixture,'build',engine,'bin',target.name);
  const run=await execute(file,[]),value=JSON.parse(run.stdout.trim());
  if(value.failed||value.errors||value.skipped||!value.passed)throw new Error(`Invalid real test result ${target.name}: ${run.stdout}`);
  const nm=await execute('nm',['--defined-only','--format=posix',file]);
  // Compare exported symbol names/types, without layout addresses or build paths.
  const symbols=nm.stdout.trim().split('\n').map(line=>line.split(' ').slice(0,2).join(' ')).filter(line=>!line.startsWith('main.c ')&&!line.startsWith('registry.c ')).sort();
  result.push({target:target.name,result:value,symbols,elfSha256:sha(await fs.readFile(file))});
 }
 if(directory)await writeJSON(path.join(directory,`${engine}-outputs.json`),result);
 return result;
}
export function normalizeCompile(action) {
 const args=action.argv.slice(1),result=[],includes=[];let source;
 for(let i=0;i<args.length;i++) {
  const arg=args[i];
  if(['-o','-MF','-MT','-MQ'].includes(arg)){i++;continue}
  if(['-MMD','-MD','-MP','-c'].includes(arg))continue;
  if(arg.endsWith('.c')){source=path.resolve(fixture,arg);continue}
  if(arg==='-I'){includes.push(path.resolve(fixture,args[++i]));continue}
  if(arg.startsWith('-I')){includes.push(path.resolve(fixture,arg.slice(2)));continue}
  result.push(arg);
 }
 return {source,flags:result,includes};
}
export function compareCompile(left,right) {
 const normalized=actions=>actions.filter(a=>a.stage==='compile').map(normalizeCompile).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 const a=normalized(left),b=normalized(right);
 if(JSON.stringify(a)!==JSON.stringify(b))return {equal:false,jmake:a,xmake:b};
 return {equal:true,count:a.length,semantic:a};
}
export function compareLink(left,right,objectMaps={}) {
 const maps={};
 for(const [engine,actions] of [['jmake',left],['xmake',right]]) {
  maps[engine]=new Map(objectMaps[engine]??[]);
  for(const action of actions.filter(a=>a.stage==='compile')) {
   const output=action.argv[action.argv.indexOf('-o')+1];
   maps[engine].set(path.resolve(fixture,output),normalizeCompile(action).source);
  }
 }
 const normalize=(engine,actions)=>actions.filter(a=>a.stage==='link').map(action=>{
  const args=action.argv.slice(1),objects=[],flags=[];let target;
  for(let i=0;i<args.length;i++) {
   const arg=args[i];
   if(arg==='-o'){target=path.basename(args[++i]);continue}
   if(arg.endsWith('.o')){const object=path.resolve(fixture,arg);const source=maps[engine].get(object);if(!source)throw new Error(`Unmapped object ${object}`);objects.push(source);continue}
   if(arg==='-T'){flags.push('linker-script='+path.resolve(fixture,args[++i]));continue}
   if(arg.startsWith('-Wl,-T,')){flags.push('linker-script='+path.resolve(fixture,arg.slice(7)));continue}
   flags.push(arg);
  }
  return {target,objects,flags};
 }).sort((a,b)=>a.target.localeCompare(b.target));
 const a=normalize('jmake',left),b=normalize('xmake',right);
 return {equal:JSON.stringify(a)===JSON.stringify(b),jmake:a,xmake:b,objectMaps:Object.fromEntries(Object.entries(maps).map(([key,value])=>[key,[...value]]))};
}
export const median=values=>{const sorted=[...values].sort((a,b)=>a-b),n=sorted.length;return n%2?sorted[(n-1)/2]:(sorted[n/2-1]+sorted[n/2])/2};
export function distribution(values) {const sorted=[...values].sort((a,b)=>a-b);const q=p=>sorted[Math.round((sorted.length-1)*p)];return {rawMs:values,medianMs:median(values),minMs:sorted[0],p25Ms:q(.25),p75Ms:q(.75),maxMs:sorted.at(-1)}};
