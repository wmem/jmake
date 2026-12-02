import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve(fileURLToPath(new URL('../../',import.meta.url))),cli=path.join(root,'bin/jmake.mjs');
const evidence=path.resolve(process.env.JMAKE_C_EVIDENCE??path.join(root,'evidence/g2-c')),scratch=path.join(evidence,'scratch');
await fs.mkdir(scratch,{recursive:true});
async function write(dir,file,text) {const full=path.join(dir,file);await fs.mkdir(path.dirname(full),{recursive:true});await fs.writeFile(full,text);return full}
async function fixture(name,source) {const dir=await fs.mkdtemp(path.join(scratch,name+'-'));await write(dir,'package.json','{"type":"module"}');await write(dir,'jmake.js',source);return dir}
async function execute(program,args,dir=root) {return await new Promise((resolve,reject)=>{const child=spawn(program,args,{cwd:dir});let stdout='',stderr='';child.stdout.on('data',data=>stdout+=data);child.stderr.on('data',data=>stderr+=data);child.once('error',reject);child.once('close',code=>resolve({code,stdout,stderr}))})}
async function run(dir,args) {const result=await execute(process.execPath,[cli,'-P',dir,...args]);await fs.appendFile(path.join(evidence,'commands.jsonl'),JSON.stringify({dir,args, ...result})+'\n');return result}
const success=result=>{assert.equal(result.code,0,JSON.stringify(result));return result};
const build=async(dir,refs=[])=>JSON.parse(success(await run(dir,['build',...refs,'--json','-j4'])).stdout);
const show=async(dir,refs=[])=>JSON.parse(success(await run(dir,['build',...refs,'--show','--json'])).stdout);
const state=(result,name,profile=null)=>result.instances.find(instance=>instance.name===name&&instance.profile===profile);
const database=async(instance)=>JSON.parse(await fs.readFile(instance.artifacts.compileCommands,'utf8'));
const mtime=async(file)=>(await fs.stat(file,{bigint:true})).mtimeNs;

test('mixed C/C++, private static closure, compile interface isolation, depfile and source removal',async()=>{
 const dir=await fixture('mixed',`export default async({use,target})=>{const c=await use('@jmake/c');
 target('b',c.staticLibrary({default:false,files:['b/*.c'],public:{includes:['b/include'],defines:{B_API:7}}}));
 target('a',c.staticLibrary({default:false,files:['a/a.cpp'],deps:['b'],defines:{A_PRIVATE:1},public:{includes:['a/include']}}));
 target('app',c.binary({files:['main.c'],deps:['a']}));};`);
 await write(dir,'b/include/b.h','#define B_VALUE 40\nint b(void);\n');
 await write(dir,'b/b.c','#include "b.h"\nint b(void){return B_VALUE;}\n');await write(dir,'b/stale.c','int removed(void){return 99;}\n');
 await write(dir,'a/include/a.h','#ifdef __cplusplus\nextern "C" {\n#endif\nint a(void);\n#ifdef __cplusplus\n}\n#endif\n');
 await write(dir,'a/a.cpp','#include <vector>\n#include "a.h"\nextern "C" {\n#include "b.h"\n}\n#ifndef B_API\n#error dependency interface missing\n#endif\nint a(void){return b()+std::vector<int>{2}[0];}\n');
 await write(dir,'main.c','#include <stdio.h>\n#include "a.h"\n#ifdef B_API\n#error private dependency leaked\n#endif\n#ifdef A_PRIVATE\n#error private macro leaked\n#endif\nint main(void){printf("%d\\n",a());}\n');
 const result=await build(dir,['app']),app=state(result,'app'),a=state(result,'a'),b=state(result,'b');
 assert.equal(success(await execute(app.artifacts.primary,[],dir)).stdout,'42\n');
 const appDB=await database(app),aDB=await database(a),bDB=await database(b);assert.equal(appDB.length,1);assert.match(aDB[0].arguments.join(' '),/B_API=7/);assert.doesNotMatch(appDB[0].arguments.join(' '),/B_API|b\/include|A_PRIVATE/);
 const info=(await show(dir,['app'])).find(instance=>instance.name==='app').metadata.c;
 const link=info.commands.find(command=>command.stage==='link').expandedArguments;
 assert.match(link[0],/g\+\+/);assert.ok(link.indexOf(a.artifacts.primary)<link.indexOf(b.artifacts.primary));
 const old=await mtime(app.artifacts.primary);await build(dir,['app']);assert.equal(await mtime(app.artifacts.primary),old);
 const appObject=appDB[0].output,oldAppObject=await mtime(appObject),aObject=aDB[0].output,oldAObject=await mtime(aObject);
 await write(dir,'b/include/b.h','#define B_VALUE 41\nint b(void);\n');await build(dir,['app']);assert.equal(success(await execute(app.artifacts.primary,[],dir)).stdout,'43\n');assert.equal(await mtime(appObject),oldAppObject);assert.ok(await mtime(aObject)>oldAObject);
 await fs.rm(path.join(dir,'b/stale.c'));await build(dir,['app']);const members=success(await execute('ar',['t',b.artifacts.primary],dir)).stdout;assert.doesNotMatch(members,/stale/);assert.equal(members.trim().split('\n').length,1);
 await write(evidence,'mixed-products.json',JSON.stringify({app:app.artifacts,a:a.artifacts,b:b.artifacts,link,members,appDB,aDB,bDB},null,2));
});

test('profiles merge last; replace retains dependency and mandatory toolchain flags with provenance',async()=>{
 const dir=await fixture('profiles',`export default async({use,target,defaults})=>{const c=await use('@jmake/c');defaults({c:{cflags:['-Wall','-O1'],defines:{DEFAULT:1}}});
 target('api',c.staticLibrary({default:false,files:[],interface:{cflags:['-DDEP=2']}}));
 target('app',c.binary({toolchain:c.gcc({cflags:['-fno-common']}),files:['main.c'],deps:['api'],cflags:['-O2','-DBASE=3'],defaultProfile:'release',profiles:{debug:{cflags:['-O0']},release:{cflags:c.replace(['-O3','-DPROFILE=4'])}}}));};`);
 await write(dir,'main.c','#include <stdio.h>\n#ifndef DEP\n#error dependency replace loss\n#endif\nint main(void){\n#ifdef PROFILE\nprintf("%d\\n",PROFILE);\n#else\nprintf("%d\\n",BASE);\n#endif\n}\n');
 const result=await build(dir,['app:debug','app:release']),debug=state(result,'app','debug'),release=state(result,'app','release');
 assert.equal(success(await execute(debug.artifacts.primary,[],dir)).stdout,'3\n');assert.equal(success(await execute(release.artifacts.primary,[],dir)).stdout,'4\n');
 const entries=await show(dir,['app:debug','app:release']),d=entries.find(instance=>instance.profile==='debug').metadata.c,r=entries.find(instance=>instance.profile==='release').metadata.c;
 const flags=r.commands[0].expandedArguments;assert.ok(flags.includes('-fno-common'));assert.ok(flags.includes('-DDEP=2'));assert.ok(flags.includes('-O3'));assert.ok(!flags.includes('-O1'));assert.ok(!flags.includes('-O2'));assert.ok(!flags.includes('-g'));assert.ok(!flags.includes('-DNDEBUG'));
 assert.ok(d.commands[0].expandedArguments.indexOf('-O0')>d.commands[0].expandedArguments.indexOf('-O2'));assert.deepEqual(r.provenance.cflags.map(entry=>entry.source),['dependency api:','profile release','profile release']);
 await write(evidence,'profile-products.json',JSON.stringify({debug:d,release:r},null,2));
});

test('shared library PIC and executable dynamic dependency use real GCC/G++ outputs',async()=>{
 const dir=await fixture('shared',`export default async({use,target})=>{const c=await use('@jmake/c');target('dynamic',c.sharedLibrary({default:false,files:['dynamic.cpp'],public:{includes:['include']}}));target('main',c.binary({files:['main.c'],deps:['dynamic']}));};`);
 await write(dir,'include/dynamic.h','#ifdef __cplusplus\nextern "C" {\n#endif\nint dynamic(void);\n#ifdef __cplusplus\n}\n#endif\n');
 await write(dir,'dynamic.cpp','#include "dynamic.h"\nint global=17; int dynamic(void){return global;}\n');await write(dir,'main.c','#include "dynamic.h"\nint main(void){return dynamic()==17?0:1;}\n');
 const result=await build(dir,['main']),main=state(result,'main'),shared=state(result,'dynamic');success(await execute(main.artifacts.primary,[],dir));
 assert.match(success(await execute('readelf',['-h',shared.artifacts.primary],dir)).stdout,/DYN/);assert.ok((await database(shared))[0].arguments.includes('-fPIC'));
 await write(evidence,'shared-elf.txt',success(await execute('readelf',['-d',main.artifacts.primary],dir)).stdout);
});

test('first parallel build generates explicit C/H; beforeBuild glob is delayed and normal old inputs invalidate',async()=>{
 const dir=await fixture('generated',`import fs from 'node:fs';export const beforeBuild=ctx=>{fs.mkdirSync(ctx.paths.projectDir+'/late',{recursive:true});fs.writeFileSync(ctx.paths.projectDir+'/late/late.c','int late(void){return 2;}')};export default async({use,target,rule})=>{const c=await use('@jmake/c');
 rule({inputs:['seed','generator.mjs'],outputs:['build/shared/generated.c','build/shared/generated.h'],command:[process.execPath,'generator.mjs']});
 target('generated',c.staticLibrary({default:false,files:['build/shared/generated.c','late/*.c'],headers:['build/shared/generated.h'],inputs:fs.existsSync(new URL('./extra',import.meta.url))?['older']:[],public:{includes:['build/shared'],headers:['build/shared/generated.h']}}));target('app',c.binary({files:['main.c'],deps:['generated']}));};`);
 await write(dir,'seed','40');await write(dir,'older','old');await fs.utimes(path.join(dir,'older'),new Date(1000),new Date(1000));
 await write(dir,'generator.mjs',`import fs from 'node:fs';fs.mkdirSync('build/shared',{recursive:true});const n=Number(fs.readFileSync('seed','utf8'));fs.writeFileSync('build/shared/generated.h','#define GENERATED '+n+'\\nint generated(void); int late(void);\\n');fs.writeFileSync('build/shared/generated.c','#include "generated.h"\\nint generated(void){return GENERATED;}\\n');`);
 await write(dir,'main.c','#include <stdio.h>\n#include "generated.h"\nint main(void){printf("%d\\n",generated()+late());}\n');
 const result=await build(dir,['app']),app=state(result,'app'),generated=state(result,'generated');assert.equal(success(await execute(app.artifacts.primary,[],dir)).stdout,'42\n');assert.equal((await database(generated)).length,2);
 const object=(await database(generated)).find(entry=>entry.file.endsWith('generated.c')).output,old=await mtime(object);
 await write(dir,'extra','');await build(dir,['app']);assert.ok(await mtime(object)>old);const added=await mtime(object);
 await fs.rm(path.join(dir,'extra'));await build(dir,['app']);assert.ok(await mtime(object)>added);
 await write(dir,'seed','41');await build(dir,['app']);assert.equal(success(await execute(app.artifacts.primary,[],dir)).stdout,'43\n');
});

test('ARM GCC prefix/path, explicit CPU flags, linker script invalidation, public objcopy Rule',async()=>{
 const compiler=success(await execute('which',['arm-none-eabi-gcc'])).stdout.trim(),toolPath=path.dirname(compiler);
 const dir=await fixture('arm',`export default async({use,target})=>{const c=await use('@jmake/c');target('firmware',c.binary({default:false,toolchain:c.gcc({path:${JSON.stringify(toolPath)},prefix:'arm-none-eabi-',sysroot:'.'}),files:['startup.c'],cflags:['-mcpu=cortex-m3','-mthumb','-ffreestanding'],ldflags:['-mcpu=cortex-m3','-mthumb','-nostdlib','-Wl,-e,Reset_Handler'],linkerScript:'memory.ld'}));target('image',{deps:['firmware'],resolve(ctx){const elf=ctx.target('firmware').artifacts.primary,out=ctx.paths.targetDir+'/image.bin';return {outputs:[out],artifacts:{primary:out},rules:[{inputs:[elf],outputs:[out],command:[${JSON.stringify(path.join(toolPath,'arm-none-eabi-objcopy'))},'-O','binary',elf,out]}]}}});};`);
 await write(dir,'startup.c','volatile unsigned counter;void Reset_Handler(void){counter=42;for(;;){counter++;}}\n');
 const script='MEMORY { FLASH (rx) : ORIGIN = 0x08000000, LENGTH = 64K\nRAM (rwx) : ORIGIN = 0x20000000, LENGTH = 16K }\nSECTIONS { .text : { *(.text*) } > FLASH\n.bss : { *(.bss*) *(COMMON) } > RAM }\n';await write(dir,'memory.ld',script);
 const result=await build(dir,['image']),firmware=state(result,'firmware'),image=state(result,'image');
 const elf=success(await execute(path.join(toolPath,'arm-none-eabi-readelf'),['-h','-A',firmware.artifacts.primary],dir)).stdout;assert.match(elf,/Machine:\s+ARM/);assert.match(elf,/Tag_CPU_arch_profile: Microcontroller/);assert.match(elf,/Tag_THUMB_ISA_use: Thumb-2/);assert.ok((await fs.stat(image.artifacts.primary)).size>0);
 const db=await database(firmware),oldObject=await mtime(db[0].output),oldELF=await mtime(firmware.artifacts.primary);await write(dir,'memory.ld',script+'/* changed */\n');await build(dir,['image']);assert.equal(await mtime(db[0].output),oldObject);assert.ok(await mtime(firmware.artifacts.primary)>oldELF);
 assert.ok(db[0].arguments.some(argument=>argument.startsWith('--sysroot=')));await write(evidence,'arm-readelf.txt',elf);
});

test('response files preserve long argv, whitespace/quotes/dollar values and compile database arguments',async()=>{
 const defines=Array.from({length:2500},(_,i)=>`KEY_${i}=${i}`);
 const dir=await fixture('rsp',`export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({files:['main.c'],responseFile:true,defines:[...${JSON.stringify(defines)},${JSON.stringify("TEXT=\"hello $ 'world'\"")}]}));};`);
 await write(dir,'main.c','#include <stdio.h>\nint main(void){printf("%s %d\\n",TEXT,KEY_2499);}\n');
 const result=await build(dir),app=state(result,'app');assert.equal(success(await execute(app.artifacts.primary,[],dir)).stdout,"hello $ 'world' 2499\n");
 const db=await database(app);assert.equal(db[0].arguments.length,2);assert.match(db[0].arguments[1],/^@/);assert.ok(db[0].expandedArguments.includes('-DKEY_2499=2499'));assert.ok(db[0].expandedArguments.includes(`-DTEXT="hello $ 'world'"`));
 const oldObject=await mtime(db[0].output),old=await mtime(app.artifacts.primary);await build(dir);assert.equal(await mtime(app.artifacts.primary),old);assert.equal(await mtime(db[0].output),oldObject);
 await write(evidence,'response-database.json',JSON.stringify(db,null,2));
});

test('explicit ABI and macro conflicts diagnose before execution; replace cannot discard dependency macros',async()=>{
 const dir=await fixture('conflicts',`export default async({use,target})=>{const c=await use('@jmake/c');target('lib',c.staticLibrary({default:false,files:['lib.c'],abi:'abi-one',interface:{defines:{REQUIRED:1}}}));target('app',c.binary({files:['main.c'],deps:['lib'],abi:'abi-two'}));};`);
 await write(dir,'lib.c','int lib(void){return 1;}');await write(dir,'main.c','int main(void){return 0;}');
 const abi=await run(dir,['build','app','--json','-j4']);assert.equal(abi.code,1);assert.match(abi.stderr,/Incompatible ABI.*tag/);
 await write(dir,'jmake.js',`export default async({use,target})=>{const c=await use('@jmake/c');target('lib',c.staticLibrary({default:false,files:[],interface:{defines:{REQUIRED:1}}}));target('app',c.binary({files:['main.c'],deps:['lib'],defines:{BASE:1},profiles:{bad:{defines:c.replace(['REQUIRED=2'])}},defaultProfile:'bad'}));};`);
 const macro=await run(dir,['build','app','--json','-j4']);assert.equal(macro.code,1);assert.match(macro.stderr,/Conflicting macro REQUIRED/);
 await fs.rm(path.join(dir,'jmake.js'));await write(dir,'jmake.js',`export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({toolchain:c.gcc({cc:'missing-gcc-tool'}),files:['main.c']}));};`);
 const missing=await run(dir,['build','app','--json','-j4']);assert.equal(missing.code,1);assert.match(missing.stderr,/GCC tool not found: missing-gcc-tool/);
});

test('explicit tool and environment override are recorded and received by GCC wrapper argv',async()=>{
 const dir=await fixture('environment',`export default async({use,target,defaults})=>{const c=await use('@jmake/c');defaults({c:{env:{JMAKE_TEST_ENV:'default'}}});target('app',c.binary({toolchain:c.gcc({cc:'./gcc-wrapper',env:{JMAKE_TEST_ENV:'toolchain'}}),files:['main.c'],env:{JMAKE_TEST_ENV:'base'},profiles:{chosen:{env:{JMAKE_TEST_ENV:'profile'},cflags:['-O2']}},defaultProfile:'chosen'}));};`);
 await write(dir,'main.c','int main(void){return 0;}');await write(dir,'gcc-wrapper',`#!/bin/sh\nprintf '%s\\n' "$JMAKE_TEST_ENV" >> environment.log\nprintf '%s\\0' "$@" >> argv.log\nexec /usr/bin/gcc "$@"\n`);await fs.chmod(path.join(dir,'gcc-wrapper'),0o755);
 const result=await build(dir),app=state(result,'app','chosen');success(await execute(app.artifacts.primary,[],dir));assert.ok((await fs.readFile(path.join(dir,'environment.log'),'utf8')).trim().split('\n').every(value=>value==='profile'));
 const db=await database(app),received=(await fs.readFile(path.join(dir,'argv.log'),'utf8')).split('\0');for(const arg of db[0].arguments.slice(1))assert.ok(received.includes(arg),arg);
 const old=await mtime(db[0].output);await fs.appendFile(path.join(dir,'gcc-wrapper'),'# tool changed\n');await build(dir);assert.ok(await mtime(db[0].output)>old);
});

test('special project/source/header names preserve depfiles and perform a true no-op',async()=>{
 const dir=await fixture("special 中文 $ '",`export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({files:["src/main '$.c"],includes:["inc '$"],headers:["inc '$/header '$.h"]}));};`);
 await write(dir,"inc '$/header '$.h",'#define SPECIAL 7\n');await write(dir,"src/main '$.c",'#include "header \'$.h"\nint main(void){return SPECIAL==7?0:1;}\n');
 const result=await build(dir),app=state(result,'app');success(await execute(app.artifacts.primary,[],dir));const db=await database(app),old=await mtime(db[0].output);await build(dir);assert.equal(await mtime(db[0].output),old);
 await write(dir,"inc '$/header '$.h",'#define SPECIAL 8\n');await build(dir);assert.ok(await mtime(db[0].output)>old);
 await write(evidence,'special-depfile.txt',await fs.readFile(db[0].output+'.d','utf8'));
});

test('public/interface dependency visibility and profile dependency replacement preserve C++ linkage',async()=>{
 const dir=await fixture('interface',`export default async({use,target})=>{const c=await use('@jmake/c');
 target('old',c.staticLibrary({default:false,files:['old.c']}));
 target('leaf',c.staticLibrary({default:false,files:['leaf.cpp'],public:{includes:['include'],defines:{LEAF_API:1}}}));
 target('facade',c.staticLibrary({default:false,files:['facade.c'],interface:{deps:['leaf']}}));
 target('app',c.binary({files:['main.c'],deps:['old'],profiles:{chosen:{deps:c.replace(['facade'])}},defaultProfile:'chosen'}));};`);
 await write(dir,'old.c','int unused(void){return 0;}');await write(dir,'include/leaf.h','#ifdef __cplusplus\nextern "C" {\n#endif\nint leaf(void);\n#ifdef __cplusplus\n}\n#endif\n');
 await write(dir,'leaf.cpp','#include <vector>\n#include "leaf.h"\nint leaf(void){return std::vector<int>{39}[0];}');await write(dir,'facade.c','#ifdef LEAF_API\n#error interface only dependency leaked into facade\n#endif\nint facade(void){return 3;}');
 await write(dir,'main.c','#include "leaf.h"\n#ifndef LEAF_API\n#error interface dependency missing\n#endif\nint facade(void);int main(void){return leaf()+facade()==42?0:1;}');
 const result=await build(dir,['app']),app=state(result,'app','chosen');success(await execute(app.artifacts.primary,[],dir));assert.ok(!result.instances.some(instance=>instance.name==='old'));
 const entries=await show(dir,['app']),facade=entries.find(instance=>instance.name==='facade').metadata.c,application=entries.find(instance=>instance.name==='app').metadata.c;
 assert.ok(facade.requiresCxx);assert.match(application.commands.find(command=>command.stage==='link').expandedArguments[0],/g\+\+/);assert.doesNotMatch(facade.commands[0].expandedArguments.join(' '),/LEAF_API/);assert.ok(application.commands[0].expandedArguments.includes('-DLEAF_API=1'));
});

test('GNU assembly and preprocessed assembly record real include dependencies',async()=>{
 const dir=await fixture('assembly',`export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({files:['main.c','asm/plain.s','asm/preprocessed.S'],includes:['asm'],headers:['asm/value.h']}));};`);
 await write(dir,'main.c','int plain(void);int preprocessed(void);int main(void){return plain()+preprocessed()==42?0:1;}');
 await write(dir,'asm/value.inc','.equ VALUE, 40\n');await write(dir,'asm/value.h','#define PREPROCESSED 2\n');
 await write(dir,'asm/plain.s','.include "value.inc"\n.text\n.globl plain\nplain:\n mov $VALUE, %eax\n ret\n.section .note.GNU-stack,"",@progbits\n');
 await write(dir,'asm/preprocessed.S','#include "value.h"\n.text\n.globl preprocessed\npreprocessed:\n mov $PREPROCESSED, %eax\n ret\n.section .note.GNU-stack,"",@progbits\n');
 const result=await build(dir),app=state(result,'app');success(await execute(app.artifacts.primary,[],dir));const db=await database(app),plain=db.find(entry=>entry.file.endsWith('plain.s')),old=await mtime(plain.output);
 assert.match(await fs.readFile(plain.output+'.d','utf8'),/value.inc/);await write(dir,'asm/value.inc','.equ VALUE, 41\n');await build(dir);assert.ok(await mtime(plain.output)>old);
});

test('same-name and external sources stay distinct; compile versus link flag changes affect relevant edges',async()=>{
 const external=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-c-external-')),externalFile=await write(external,'same.c','int external(void){return 2;}');
 const dir=await fixture('names-flags',`import fs from 'node:fs';export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({files:['x/same.c','y/same.c',${JSON.stringify(externalFile)},'main.c'],cflags:[fs.existsSync(new URL('./compile-change',import.meta.url))?'-DVALUE=41':'-DVALUE=40'],ldflags:fs.existsSync(new URL('./link-change',import.meta.url))?['-Wl,--build-id=none']:[]}));};`);
 await write(dir,'x/same.c','int x(void){return VALUE;}');await write(dir,'y/same.c','int y(void){return 0;}');await write(dir,'main.c','int x(void);int y(void);int external(void);int main(void){return x()+y()+external()==42?0:1;}');
 const planned=await show(dir);assert.equal(planned[0].resolved,true);await assert.rejects(fs.access(path.join(dir,'build')));
 const result=await build(dir),app=state(result,'app');success(await execute(app.artifacts.primary,[],dir));const db=await database(app);assert.equal(new Set(db.map(entry=>entry.output)).size,4);
 const times=await Promise.all(db.map(entry=>mtime(entry.output))),oldELF=await mtime(app.artifacts.primary);await write(dir,'link-change','');await build(dir);assert.deepEqual(await Promise.all(db.map(entry=>mtime(entry.output))),times);assert.ok(await mtime(app.artifacts.primary)>oldELF);
 await write(dir,'compile-change','');await build(dir);assert.ok(await mtime(db[0].output)>times[0]);assert.equal((await execute(app.artifacts.primary,[],dir)).code,1);
});

test('obvious ABI bitness conflict is rejected independently of explicit tags',async()=>{
 const dir=await fixture('abi-bits',`export default async({use,target})=>{const c=await use('@jmake/c');target('lib',c.staticLibrary({default:false,files:['lib.c'],cflags:['-m32']}));target('app',c.binary({files:['main.c'],deps:['lib'],cflags:['-m64']}));};`);
 await write(dir,'lib.c','int lib(void){return 0;}');await write(dir,'main.c','int main(void){return 0;}');
 const failed=await run(dir,['build','app','--json','-j4']);assert.equal(failed.code,1);assert.match(failed.stderr,/Incompatible ABI bits: 64 versus 32/);await assert.rejects(fs.access(path.join(dir,'build/lib/base/liblib.a')));
});

test('GCC native aggregate-option size failure remains explicit after automatic response generation',async()=>{
 const defines=Array.from({length:12000},(_,i)=>`KEY_${i}=${i}`);
 const dir=await fixture('large-rsp',`export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({files:['main.c'],defines:${JSON.stringify(defines)}}));};`);
 await write(dir,'main.c','int main(void){return KEY_11999==11999?0:1;}');
 const result=await run(dir,['build','app','--json','-j4']);assert.equal(result.code,1);assert.match(result.stderr,/Argument list too long/);const request=JSON.parse(result.stdout);assert.equal(request.status,'failed');assert.deepEqual(request.instances[0].artifacts,{});
 const db=JSON.parse(await fs.readFile(path.join(dir,'build/app/base/compile_commands.json'),'utf8'));assert.equal(db[0].arguments.length,2);assert.match(db[0].arguments[1],/^@/);assert.ok((await fs.stat(db[0].arguments[1].slice(1))).size>150000);
});

test('GCC native single-argument size failure is reported without successful artifact roles',async()=>{
 const literal='x'.repeat(150000);
 const dir=await fixture('gcc-arg-limit',`export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({files:['main.c'],responseFile:true,defines:[${JSON.stringify('LARGE="'+literal+'"')}]}));};`);
 await write(dir,'main.c','int main(void){return sizeof(LARGE)==150001?0:1;}');
 const result=await run(dir,['build','app','--json','-j4']);assert.equal(result.code,1);assert.match(result.stderr,/Argument list too long/);const request=JSON.parse(result.stdout);assert.equal(request.status,'failed');assert.deepEqual(request.instances[0].artifacts,{});
});

test('ABI follows actual source-language toolchain flags and ignores unused language flags',async()=>{
 const dir=await fixture('language-abi',`export default async({use,target})=>{const c=await use('@jmake/c');target('dep',c.staticLibrary({default:false,files:['dep.cpp'],toolchain:c.gcc({cxxflags:['-m32']})}));target('app',c.binary({files:['main.c'],deps:['dep'],toolchain:c.gcc({flags:['-m64']})}));};`);
 await write(dir,'dep.cpp','int dep(void){return 1;}');await write(dir,'main.c','int main(void){return 0;}');
 const failed=await run(dir,['build','app','--plan','--json']);assert.equal(failed.code,1);assert.match(failed.stderr,/Incompatible ABI bits/);
 await write(dir,'jmake.js',`export default async({use,target})=>{const c=await use('@jmake/c');target('app',c.binary({files:['main.c'],toolchain:c.gcc({flags:['-m64'],cxxflags:['-m32'],asflags:['-m32']})}));};`);
 const planned=JSON.parse(success(await run(dir,['build','app','--plan','--json'])).stdout);assert.equal(planned.instances[0].metadata.c.abi.bits,'64');
 const result=await build(dir);success(await execute(state(result,'app').artifacts.primary,[],dir));
});
