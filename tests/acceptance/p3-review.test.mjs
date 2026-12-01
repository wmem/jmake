import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,readFile,readdir,lstat,rm,rename} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const repo=path.resolve(import.meta.dirname,'../..'),cli=path.join(repo,'bin/jmake.mjs');
const evidence=path.resolve(process.env.JMAKE_G2_EVIDENCE??path.join(repo,'evidence/g2-review/p3',new Date().toISOString().replaceAll(':','-')));
await mkdir(evidence,{recursive:true});
await writeFile(path.join(evidence,'environment.json'),JSON.stringify({repo,head:spawnSync('git',['rev-parse','HEAD'],{cwd:repo,encoding:'utf8'}).stdout.trim(),node:process.version,npm:spawnSync('npm',['--version'],{encoding:'utf8'}).stdout.trim(),model:'gpt-6.1-sol (task declaration)',reasoning:'high (task declaration)',actualServiceTier:'unknown'},null,2));
async function fixture(t,name){
 const root=await mkdtemp(path.join(os.tmpdir(),'jmake-p3-review-')),dir=path.join(evidence,name),commands=[],changes=[];await mkdir(path.join(dir,'fixture'),{recursive:true});
 const put=async(rel,value)=>{await mkdir(path.dirname(path.join(root,rel)),{recursive:true});await writeFile(path.join(root,rel),value);await mkdir(path.dirname(path.join(dir,'fixture',rel)),{recursive:true});await writeFile(path.join(dir,'fixture',rel),value);changes.push({afterCommand:commands.length,path:rel,value})};
 const start=(args,options={})=>{const argv=options.program?[options.program,...args]:[process.execPath,cli,...args],record={argv,cwd:options.cwd??root,env:options.env??{},start:new Date().toISOString()};commands.push(record);const child=spawn(argv[0],argv.slice(1),{cwd:record.cwd,env:{...process.env,NO_COLOR:'1',...options.env},detached:true,stdio:['ignore','pipe','pipe']});record.pid=child.pid;let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);const done=new Promise((resolve,reject)=>{const timer=setTimeout(()=>{record.timedOut=true;try{process.kill(-child.pid,'SIGKILL')}catch{}},options.timeout??30000);child.once('error',reject);child.once('close',(code,signal)=>{clearTimeout(timer);Object.assign(record,{code,signal,stdout,stderr,end:new Date().toISOString()});resolve(record)})});return {child,done}};
 const run=(args,options)=>start(args,options).done;
 t.after(async()=>{const state=[];async function walk(dir,prefix=''){for(const name of await readdir(dir)){if(name==='.git')continue;const rel=path.join(prefix,name),s=await lstat(path.join(dir,name),{bigint:true});state.push({path:rel,mtimeNs:String(s.mtimeNs),size:String(s.size),kind:s.isDirectory()?'directory':s.isSymbolicLink()?'symlink':'file'});if(s.isDirectory())await walk(path.join(dir,name),rel)}}await walk(root);await writeFile(path.join(dir,'result.json'),JSON.stringify({root,commands,changes,state},null,2));for(const rel of ['xspm-lock.json','.xspm/state/packages.json','.jmake/modules/package-lock.json','.jmake/modules/ready.json','events'])if(existsSync(path.join(root,rel))){const target=path.join(dir,'final',rel);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,await readFile(path.join(root,rel)))}});
 return {root,put,start,run,exists:rel=>existsSync(path.join(root,rel)),text:rel=>readFile(path.join(root,rel),'utf8'),git:async(rel,...args)=>{const result=await run(['-C',path.join(root,rel),...args],{program:'git'});ok(result);return result.stdout.trim()}};
}
const ok=r=>assert.equal(r.code,0,r.argv.join(' ')+'\n'+r.stdout+'\n'+r.stderr);
const bad=r=>{assert.equal(r.signal,null,r.stderr);assert.ok(Number.isInteger(r.code)&&r.code!==0,r.stdout+r.stderr)};
async function source(f,name,files){await mkdir(path.join(f.root,name),{recursive:true});await f.git(name,'init','-b','main');for(const [rel,value]of Object.entries(files))await f.put(name+'/'+rel,value);await commit(f,name,'initial');return path.join(f.root,name)}
async function commit(f,name,message){await f.git(name,'add','.');await f.git(name,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m',message);return f.git(name,'rev-parse','HEAD')}
async function spmConfig(f,manifest){await f.put('package.json','{"type":"module"}');await f.put('jmake.js',`import {readFileSync} from 'node:fs';export const install={spm:${JSON.stringify(manifest)}};export default async({use,task})=>{const {syncDependencies}=await use('@jmake/spm');task('maintain',ctx=>syncDependencies(install.spm,ctx,JSON.parse(readFileSync(new URL('./options.json',import.meta.url)))));};`)}
async function maintain(f,options){await f.put('options.json',JSON.stringify(options));return f.run(['maintain','--json'])}

test('P3 review current root dependency classification overrides historical dev markers',async t=>{
 const f=await fixture(t,'dev-to-normal');const origin=await source(f,'origin',{source:'one'});
 await spmConfig(f,{devDependencies:{sample:origin+'#main'}});ok(await f.run(['install']));
 await spmConfig(f,{dependencies:{sample:origin+'#main'}});ok(await maintain(f,{update:true,noDev:true}));
 const lock=JSON.parse(await f.text('xspm-lock.json'));assert.equal(lock.packages['deps/sample'].dev,undefined,'current normal dependency must not retain historical dev classification');
 ok(await maintain(f,{action:'clean',noDev:true}));assert.equal(f.exists('deps/sample'),false,'noDev must not protect a current ordinary dependency');
});

test('P3 review maintenance clean coordinates with an install initialization holding the project lock',async t=>{
 const f=await fixture(t,'maintenance-lock');const origin=await source(f,'origin',{source:'one','xspm.lua':`function on_install(ctx)\n if os.isfile(path.join(ctx.projectdir,"hold")) then\n local f=io.open(path.join(ctx.projectdir,"hook-started"),"w");f:write("started");f:close()\n while os.isfile(path.join(ctx.projectdir,"hold")) do os.sleep(20) end\n end\nend\n`});
 await spmConfig(f,{dependencies:{sample:origin+'#main'}});ok(await f.run(['install']));await f.put('origin/source','two');await commit(f,'origin','second');await f.put('hold','');
 const install=f.start(['install','--update']);const deadline=Date.now()+6000;while(!f.exists('hook-started')&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));
 assert.ok(f.exists('hook-started'),'initialization did not reach pause');await f.put('options.json',JSON.stringify({action:'clean'}));const clean=f.start(['maintain','--json']);
 await new Promise(resolve=>setTimeout(resolve,150));const during={cleanExited:clean.child.exitCode,exists:f.exists('deps/sample')};await f.put('observed-lock.json',JSON.stringify(during));
 await rm(path.join(f.root,'hold'));ok(await install.done);ok(await clean.done);
 assert.equal(during.cleanExited,null,'maintenance did not wait for install project lock');assert.equal(during.exists,true,'maintenance removed an actively initializing package');
});

test('P3 review selected updates preserve unselected Git commits and remote-ref deletion never uses stale refs',async t=>{
 const f=await fixture(t,'selected-ref');const a=await source(f,'a',{source:'a1'}),b=await source(f,'b',{source:'b1'});
 await spmConfig(f,{dependencies:{a:a+'#main',b:b+'#main'}});ok(await f.run(['install']));const oldB=await f.git('deps/b','rev-parse','HEAD');
 await f.put('a/source','a2');const newA=await commit(f,'a','a2');await f.put('b/source','b2');await commit(f,'b','b2');
 ok(await maintain(f,{update:true,selector:'a'}));assert.equal(await f.git('deps/a','rev-parse','HEAD'),newA);assert.equal(await f.git('deps/b','rev-parse','HEAD'),oldB);
 await f.git('a','checkout','-b','replacement');await f.git('a','branch','-D','main');const lock=await f.text('xspm-lock.json');bad(await maintain(f,{update:true,selector:'a'}));assert.equal(await f.text('xspm-lock.json'),lock);
 await rename(path.join(f.root,'b'),path.join(f.root,'b-offline'));ok(await f.run(['install']));assert.equal(await f.git('deps/b','rev-parse','HEAD'),oldB);
});

test('P3 review ordinary module installation is isolated and rejects direct and transitive parent fallback',async t=>{
 const f=await fixture(t,'module-isolation');
 const pkg=(name,version,extra={})=>JSON.stringify({name,version,type:'module',exports:'./index.js',...extra});
 await f.put('leaf/package.json',pkg('leaf','1.0.0'));await f.put('leaf/index.js',`export const value='private-leaf';`);
 await f.put('plugin/package.json',pkg('plugin','1.0.0',{dependencies:{leaf:'file:'+path.join(f.root,'leaf')}}));await f.put('plugin/index.js',`export {value} from 'leaf';`);
 await f.put('package.json','{"type":"module","name":"untouched"}');await f.put('jmake.js',`export const install={modules:{plugin:'file:./plugin'}};export default async({use,task})=>{const m=await use('plugin');task('probe',()=>({origin:m.value}));};`);
 ok(await f.run(['install']));let r=await f.run(['probe','--json']);ok(r);assert.equal(JSON.parse(r.stdout).origin,'private-leaf');assert.equal(JSON.parse(await f.text('package.json')).name,'untouched');
 for(const name of ['plugin','leaf']){await f.put('node_modules/'+name+'/package.json',pkg(name,'9.0.0'));await f.put('node_modules/'+name+'/index.js',`export const value='WRONG-PARENT';`)}
 await rm(path.join(f.root,'.jmake/modules/node_modules/leaf'),{recursive:true,force:true});r=await f.run(['probe','--json']);bad(r);assert.match(r.stderr,/leaf/);assert.doesNotMatch(r.stdout,/WRONG-PARENT/);
 ok(await f.run(['install']));await rm(path.join(f.root,'.jmake/modules/node_modules/plugin'),{recursive:true,force:true});r=await f.run(['probe','--json']);bad(r);assert.match(r.stderr,/plugin/);ok(await f.run(['install','--list','--json']));
});

test('P3 review machine stdout encodes a string Task result as JSON',async t=>{
 const f=await fixture(t,'json-string-result');await f.put('jmake.js',`export default({task})=>task('text',()=> 'a string with "quotes"');`);
 const result=await f.run(['text','--json']);ok(result);assert.equal(JSON.parse(result.stdout),'a string with "quotes"');
});

test('P3 review Installer declaration order is serial and failure revokes readiness',async t=>{
 const f=await fixture(t,'installer-order');
 for(const [name,key]of [['first','alpha'],['second','beta']]){await f.put(name+'/package.json',JSON.stringify({name,version:'1.0.0',type:'module',exports:'./index.js'}));await f.put(name+'/index.js',`import {appendFileSync,existsSync} from 'node:fs';export const installers={${key}:async(config,ctx)=>{appendFileSync(ctx.paths.projectDir+'/events','${key}\\n');if(config.fail&&existsSync(ctx.paths.projectDir+'/fail'))throw Error('INJECTED_INSTALLER');}};`)}
 await f.put('fail','');await f.put('jmake.js',`import {appendFileSync} from 'node:fs';export const install={modules:{first:'file:./first',second:'file:./second'},beta:{fail:true},alpha:{},after:ctx=>appendFileSync(ctx.paths.projectDir+'/events','after\\n')};export default()=>{throw Error('DEFAULT_MUST_NOT_RUN')};export const beforeBuild=()=>{throw Error('HOOK_MUST_NOT_RUN')};`);
 const failure=await f.run(['install']);bad(failure);assert.match(failure.stderr,/INJECTED_INSTALLER/);assert.equal(await f.text('events'),'alpha\nbeta\n');assert.equal(f.exists('.jmake/modules/ready.json'),false);
 await rm(path.join(f.root,'fail'));ok(await f.run(['install']));assert.equal(await f.text('events'),'alpha\nbeta\nalpha\nbeta\nafter\n');assert.equal(f.exists('.jmake/modules/ready.json'),true);
});
