import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,readFile,readdir,lstat,rm,stat,utimes,chmod} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const repo=path.resolve(import.meta.dirname,'../..'),cli=path.join(repo,'bin/jmake.mjs');
const evidence=path.resolve(process.env.JMAKE_G2_EVIDENCE??path.join(repo,'evidence/g2-review/p2',new Date().toISOString().replaceAll(':','-')));
await mkdir(evidence,{recursive:true});await writeFile(path.join(evidence,'environment.json'),JSON.stringify({repo,head:spawnSync('git',['rev-parse','HEAD'],{cwd:repo,encoding:'utf8'}).stdout.trim(),node:process.version,gcc:spawnSync('gcc',['--version'],{encoding:'utf8'}).stdout.split('\n')[0],ninja:spawnSync('ninja',['--version'],{encoding:'utf8'}).stdout.trim(),model:'gpt-6.1-sol/high declared',actualServiceTier:'unknown'},null,2));
async function fixture(t,name,files){const root=await mkdtemp(path.join(os.tmpdir(),'jmake-p2-review-')),dir=path.join(evidence,name),commands=[],changes=[];await mkdir(path.join(dir,'fixture'),{recursive:true});
 const put=async(rel,value)=>{await mkdir(path.dirname(path.join(root,rel)),{recursive:true});await writeFile(path.join(root,rel),value);await mkdir(path.dirname(path.join(dir,'fixture',rel)),{recursive:true});await writeFile(path.join(dir,'fixture',rel),value);changes.push({afterCommand:commands.length,path:rel,value})};
 const run=async(args,options={})=>{const argv=options.program?[options.program,...args]:[process.execPath,cli,...args],record={argv,cwd:root,start:new Date().toISOString()};commands.push(record);const child=spawn(argv[0],argv.slice(1),{cwd:root,env:{...process.env,NO_COLOR:'1',...options.env},stdio:['ignore','pipe','pipe']});record.pid=child.pid;let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);return new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>{Object.assign(record,{code,signal,stdout,stderr,end:new Date().toISOString()});resolve(record)})})};
 await put('package.json','{"type":"module"}');for(const [rel,value]of Object.entries(files))await put(rel,value);
 t.after(async()=>{const state=[],artifacts=path.join(dir,'artifacts');async function walk(dir,prefix=''){for(const name of await readdir(dir)){const rel=path.join(prefix,name),s=await lstat(path.join(dir,name),{bigint:true});state.push({path:rel,kind:s.isDirectory()?'directory':'file',mtimeNs:String(s.mtimeNs),size:String(s.size)});if(s.isDirectory())await walk(path.join(dir,name),rel);else if(/compile_commands\.json$|\.rsp$/.test(name)){const out=path.join(artifacts,rel);await mkdir(path.dirname(out),{recursive:true});await writeFile(out,await readFile(path.join(dir,name)))}}}await walk(root);await writeFile(path.join(dir,'result.json'),JSON.stringify({root,commands,changes,state},null,2))});
 return {root,put,run,exists:rel=>existsSync(path.join(root,rel)),text:rel=>readFile(path.join(root,rel),'utf8'),mtime:async rel=>String((await stat(path.join(root,rel),{bigint:true})).mtimeNs)};}
const ok=r=>assert.equal(r.code,0,r.argv.join(' ')+'\n'+r.stdout+'\n'+r.stderr);
const bad=r=>{assert.equal(r.signal,null,r.stderr);assert.ok(Number.isInteger(r.code)&&r.code!==0,r.stdout+r.stderr)};
const prelude=`export default async({use,target,defaults,rule})=>{const {binary,staticLibrary,sharedLibrary,gcc,replace}=await use('@jmake/c');`;
const instance=(plan,name)=>plan.instances.find(i=>i.name===name);

for(const kind of ['staticLibrary','sharedLibrary'])test(`P2 review ${kind} private C++ chain links without leaking private compilation interfaces`,async t=>{
 const f=await fixture(t,'private-'+kind,{'leaf/include/leaf.h':'#ifdef __cplusplus\nextern "C" {\n#endif\nint leaf(void);\n#ifdef __cplusplus\n}\n#endif\n',
 'leaf/leaf.cpp':'#include <string>\n#include "leaf.h"\n#ifndef PRIVATE_LEAF\n#error missing private define\n#endif\nextern "C" int leaf(void){return (int)std::string("hello").size();}\n',
 'middle/include/middle.h':'int middle(void);\n','middle/middle.c':'#include "leaf.h"\nint middle(void){return leaf()+2;}\n',
 'main.c':'#include "middle.h"\n#ifdef PRIVATE_LEAF\n#error private define leaked\n#endif\nint main(void){return middle()==7?0:1;}\n',
 'jmake.js':prelude+`target('leaf',${kind}({default:false,files:['leaf/leaf.cpp'],defines:['PRIVATE_LEAF'],public:{includes:['leaf/include']}}));target('middle',${kind}({default:false,files:['middle/middle.c'],deps:['leaf'],public:{includes:['middle/include']}}));target('app',binary({files:['main.c'],deps:['middle']}));};`});
 const query=await f.run(['build','app','--plan','--json']);ok(query);const p=JSON.parse(query.stdout),app=instance(p,'app'),argv=app.metadata.c.commands.find(c=>c.stage==='compile').expandedArguments;
 assert.ok(argv.includes(path.join(f.root,'middle/include')));assert.ok(!argv.includes(path.join(f.root,'leaf/include')));assert.ok(!argv.includes('-DPRIVATE_LEAF'));
 const link=app.metadata.c.commands.find(c=>c.stage==='link').expandedArguments;assert.match(path.basename(link[0]),/g\+\+/);
 if(kind==='staticLibrary')assert.ok(link.some(arg=>arg.endsWith('libleaf.a')));else assert.ok(!link.some(arg=>arg.endsWith('libleaf.so')));
 ok(await f.run(['build','app','-j','4']));ok(await f.run([],{program:app.artifacts.primary}));
});

test('P2 review Profile replace retains mandatory toolchain and dependency layers',async t=>{
 const f=await fixture(t,'profile-replace',{'dep.c':'int dep(void){return 3;}\n','main.c':'#if REQUIRED!=7 || DEP!=3 || PROFILE!=5\n#error wrong required layers\n#endif\n#if defined(DEFAULT) || defined(BASE)\n#error replace failed\n#endif\nint main(void){return 0;}\n',
 'jmake.js':prelude+`defaults({c:{cflags:['-DDEFAULT=1']}});target('dep',staticLibrary({default:false,files:['dep.c'],public:{cflags:['-DDEP=3']}}));target('app',binary({files:['main.c'],deps:['dep'],toolchain:gcc({flags:['-DREQUIRED=7']}),cflags:['-DBASE=2'],profiles:{tuned:{cflags:replace(['-DPROFILE=5'])}}}));};`});
 ok(await f.run(['build','app:tuned','-j','4']));const q=await f.run(['build','app:tuned','--plan','--json']);ok(q);const app=instance(JSON.parse(q.stdout),'app'),flags=app.metadata.c.commands.find(c=>c.stage==='compile').expandedArguments;
 for(const flag of ['-DREQUIRED=7','-DDEP=3','-DPROFILE=5'])assert.ok(flags.includes(flag));for(const flag of ['-DDEFAULT=1','-DBASE=2'])assert.ok(!flags.includes(flag));ok(await f.run([],{program:app.artifacts.primary}));
});

test('P2 review first build generates C and H before parallel compilation and archives drop removed sources',async t=>{
 const f=await fixture(t,'generated-and-archive',{'src/main.c':'#include "generated.h"\nint generated(void);int main(void){return generated()==VALUE?0:1;}\n','lib/a.c':'int a(void){return 1;}\n','lib/b.c':'int b(void){return 2;}\n',
 'jmake.js':prelude+`rule({outputs:['build/generated/generated.c','build/generated/generated.h'],command:['sh','-ec',${JSON.stringify("mkdir -p build/generated; printf '%s\\n' '#define VALUE 9' > build/generated/generated.h; printf '%s\\n' '#include \"generated.h\"' 'int generated(void){return VALUE;}' > build/generated/generated.c")}]});target('app',binary({files:['src/main.c','build/generated/generated.c'],includes:['build/generated'],headers:['build/generated/generated.h']}));target('archive',staticLibrary({files:['lib/*.c']}));};`});
 ok(await f.run(['build','app','archive','-j','4']));ok(await f.run([],{program:path.join(f.root,'build/app/base/app')}));
 let members=await f.run(['t',path.join(f.root,'build/archive/base/libarchive.a')],{program:'ar'});ok(members);assert.equal(members.stdout.trim().split('\n').length,2);
 await rm(path.join(f.root,'lib/b.c'));ok(await f.run(['build','archive','-j','4']));members=await f.run(['t',path.join(f.root,'build/archive/base/libarchive.a')],{program:'ar'});ok(members);assert.equal(members.stdout.trim().split('\n').length,1);assert.doesNotMatch(members.stdout,/b\.c/);
 await f.put('lib/older.c','int older(void){return 4;}\n');await utimes(path.join(f.root,'lib/older.c'),1,1);ok(await f.run(['build','archive','-j','4']));members=await f.run(['t',path.join(f.root,'build/archive/base/libarchive.a')],{program:'ar'});ok(members);assert.equal(members.stdout.trim().split('\n').length,2);
});

test('P2 review response-file compile databases preserve paths and flags versus link-only invalidation',async t=>{
 const config=(value,ldflag='')=>prelude+`target('app',binary({files:["src/source '$.c"],responseFile:true,cflags:['-DVALUE=${value}'],ldflags:${JSON.stringify(ldflag?[ldflag]:[])}}));};`;
 const f=await fixture(t,'rsp-database',{"src/source '$.c":'int main(void){return VALUE==1?0:0;}\n','jmake.js':config(1)});
 const q=await f.run(['build','app','--plan','--json']);ok(q);assert.equal(f.exists('build'),false,'query wrote compilation metadata');
 ok(await f.run(['build','app','-j','4']));const db=JSON.parse(await f.text('build/app/base/compile_commands.json'));assert.equal(db.length,1);assert.equal(db[0].file,path.join(f.root,"src/source '$.c"));assert.equal(db[0].directory,f.root);assert.ok(db[0].arguments[1].startsWith('@'));assert.ok(db[0].expandedArguments.includes('-DVALUE=1'));
 const object=db[0].output,relative=path.relative(f.root,object),first=await f.mtime(relative);ok(await f.run(['build','app','-j','4']));assert.equal(await f.mtime(relative),first);
 await f.put('jmake.js',config(1,'-Wl,--as-needed'));ok(await f.run(['build','app','-j','4']));assert.equal(await f.mtime(relative),first,'link-only flags recompiled source');
 await f.put('jmake.js',config(2,'-Wl,--as-needed'));ok(await f.run(['build','app','-j','4']));assert.notEqual(await f.mtime(relative),first,'compile flags did not recompile');
});

test('P2 review ABI conflicts fail during planning and ARM produces an ARM ELF',async t=>{
 const f=await fixture(t,'abi-arm',{'entry.c':'void entry(void){for(;;){}}\n','jmake.js':prelude+`target('arm',binary({files:['entry.c'],toolchain:gcc({prefix:'arm-none-eabi-',flags:['-mcpu=cortex-m3','-mthumb'],ldflags:['-nostdlib','-Wl,-e,entry']})}));};`});
 ok(await f.run(['build','arm','-j','4']));let r=await f.run(['-h',path.join(f.root,'build/arm/base/arm.elf')],{program:'readelf'});ok(r);assert.match(r.stdout,/Machine:\s+ARM/);
 await f.put('jmake.js',prelude+`target('dep',staticLibrary({files:['entry.c'],abi:{tag:'one'}}));target('app',binary({files:['entry.c'],deps:['dep'],abi:{tag:'two'}}));};`);
 r=await f.run(['build','app','--plan','--json']);bad(r);assert.match(r.stderr,/ABI/);
});

test('P2 review toolchain language flags participate in obvious ABI conflict checks',async t=>{
 const f=await fixture(t,'abi-toolchain-cxxflags',{'dep.cpp':'int dep(void){return 1;}\n','main.c':'int main(void){return 0;}\n',
 'jmake.js':prelude+`target('dep',staticLibrary({files:['dep.cpp'],toolchain:gcc({cxxflags:['-m32']})}));target('app',binary({files:['main.c'],deps:['dep'],toolchain:gcc({flags:['-m64']})}));};`});
 const result=await f.run(['build','app','--plan','--json']);bad(result);assert.match(result.stderr,/ABI/);
});

test('P2 review interface-only dependencies reach consumers and Profile deps replace excludes the old branch',async t=>{
 const f=await fixture(t,'interface-deps',{'runtime.cpp':'#include <string>\nextern "C" int runtime(void){return (int)std::string("hi").size();}\n','provider.c':'#ifdef ONLY_CONSUMER\n#error interface leaked to provider\n#endif\nint provider(void){return 1;}\n','inc/api.h':'int provider(void);int runtime(void);\n','main.c':'#include "api.h"\n#ifndef ONLY_CONSUMER\n#error interface missing\n#endif\nint main(void){return provider()+runtime()==3?0:1;}\n','bad.c':'#error unreachable profile branch\n',
 'jmake.js':prelude+`target('runtime',staticLibrary({default:false,files:['runtime.cpp']}));target('provider',staticLibrary({default:false,files:['provider.c'],interface:{deps:['runtime'],includes:['inc'],defines:['ONLY_CONSUMER']}}));target('bad',staticLibrary({default:false,files:['bad.c']}));target('app',binary({files:['main.c'],deps:['bad'],profiles:{chosen:{deps:replace(['provider'])}}}));};`});
 ok(await f.run(['build','app:chosen','-j','4']));const q=await f.run(['build','app:chosen','--plan','--json']);ok(q);const plan=JSON.parse(q.stdout);assert.ok(!plan.instances.some(i=>i.name==='bad'));const own=instance(plan,'provider').metadata.c.commands.find(c=>c.stage==='compile').expandedArguments;assert.ok(!own.includes('-DONLY_CONSUMER'));ok(await f.run([],{program:instance(plan,'app').artifacts.primary}));
});

test('P2 review same-named and external sources remain distinct after a preparation hook expands globs',async t=>{
 const outside=await mkdtemp(path.join(os.tmpdir(),'jmake-external-source-'));await writeFile(path.join(outside,'same.c'),'int external(void){return 4;}\n');
 const f=await fixture(t,'source-mapping',{'left/same.c':'int left(void){return 1;}\n','right/same.c':'int right(void){return 2;}\n','main.c':'int left(void);int right(void);int external(void);int prepared(void);int main(void){return left()+right()+external()+prepared()==15?0:1;}\n',
 'jmake.js':`import {mkdirSync,writeFileSync} from 'node:fs';`+prelude+`target('app',binary({before:ctx=>{mkdirSync(ctx.paths.projectDir+'/prepared',{recursive:true});writeFileSync(ctx.paths.projectDir+'/prepared/new.c','int prepared(void){return 8;}\\n')},files:['main.c','left/*.c','right/*.c','prepared/*.c',${JSON.stringify(path.join(outside,'same.c'))}]}));};`});
 await f.put('external-reference.json',JSON.stringify({file:path.join(outside,'same.c'),source:'int external(void){return 4;}\n'}));ok(await f.run(['build','app','-j','4']));const db=JSON.parse(await f.text('build/app/base/compile_commands.json'));assert.equal(db.length,5);assert.equal(new Set(db.map(entry=>entry.output)).size,5);assert.ok(db.some(entry=>entry.file===path.join(outside,'same.c')));ok(await f.run([],{program:path.join(f.root,'build/app/base/app')}));
});

test('P2 review executable-tool and linker-script changes invalidate only the intended actions',async t=>{
 const f=await fixture(t,'tool-and-script',{'main.c':'int main(void){return 0;}\n','tools/cc':'#!/bin/sh\nexec /usr/bin/gcc "$@"\n','layout.ld':'SECTIONS { .review : { BYTE(1) } } INSERT AFTER .data;\n',
 'jmake.js':prelude+`target('app',binary({files:['main.c'],toolchain:gcc({cc:'tools/cc'}),linkerScript:'layout.ld'}));target('other',binary({files:['main.c']}));};`});
 await chmod(path.join(f.root,'tools/cc'),0o755);ok(await f.run(['build','app','other','-j','4']));const db=JSON.parse(await f.text('build/app/base/compile_commands.json')),object=path.relative(f.root,db[0].output),first=await f.mtime(object),other=await f.mtime('build/other/base/other');
 await f.put('tools/cc','#!/bin/sh\n# tool revision two\nexec /usr/bin/gcc "$@"\n');ok(await f.run(['build','app','other','-j','4']));const changed=await f.mtime(object);assert.notEqual(changed,first);assert.equal(await f.mtime('build/other/base/other'),other);
 const linked=await f.mtime('build/app/base/app');await f.put('layout.ld','SECTIONS { .review : { BYTE(2) } } INSERT AFTER .data;\n');ok(await f.run(['build','app','other','-j','4']));assert.equal(await f.mtime(object),changed);assert.notEqual(await f.mtime('build/app/base/app'),linked);assert.equal(await f.mtime('build/other/base/other'),other);
});
