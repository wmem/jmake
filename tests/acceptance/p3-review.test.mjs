import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,readFile,readdir,lstat,rm,rename,symlink} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import {createHash} from 'node:crypto';
const repo=path.resolve(import.meta.dirname,'../..'),cli=path.join(repo,'bin/jmake.mjs');
const evidence=path.resolve(process.env.JMAKE_G2_EVIDENCE??path.join(repo,'evidence/g2-review/p3',new Date().toISOString().replaceAll(':','-')));
await mkdir(evidence,{recursive:true});
await writeFile(path.join(evidence,'environment.json'),JSON.stringify({repo,head:spawnSync('git',['rev-parse','HEAD'],{cwd:repo,encoding:'utf8'}).stdout.trim(),node:process.version,npm:spawnSync('npm',['--version'],{encoding:'utf8'}).stdout.trim(),model:'gpt-6.1-sol (task declaration)',reasoning:'high (task declaration)',actualServiceTier:'unknown'},null,2));
async function fixture(t,name){
 const root=await mkdtemp(path.join(os.tmpdir(),'jmake-p3-review-')),dir=path.join(evidence,name),commands=[],changes=[];await mkdir(path.join(dir,'fixture'),{recursive:true});
 const put=async(rel,value)=>{await mkdir(path.dirname(path.join(root,rel)),{recursive:true});await writeFile(path.join(root,rel),value);await mkdir(path.dirname(path.join(dir,'fixture',rel)),{recursive:true});await writeFile(path.join(dir,'fixture',rel),value);changes.push({afterCommand:commands.length,path:rel,value})};
 const start=(args,options={})=>{const argv=options.program?[options.program,...args]:[process.execPath,cli,...args],record={argv,cwd:options.cwd??root,env:options.env??{},start:new Date().toISOString()};commands.push(record);const child=spawn(argv[0],argv.slice(1),{cwd:record.cwd,env:{...process.env,NO_COLOR:'1',...options.env},detached:true,stdio:['ignore','pipe','pipe']});record.pid=child.pid;let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);const done=new Promise((resolve,reject)=>{const timer=setTimeout(()=>{record.timedOut=true;try{process.kill(-child.pid,'SIGKILL')}catch{}},options.timeout??30000);child.once('error',reject);child.once('close',(code,signal)=>{clearTimeout(timer);Object.assign(record,{code,signal,stdout,stderr,end:new Date().toISOString()});resolve(record)})});return {child,done}};
 const run=(args,options)=>start(args,options).done;
 t.after(async()=>{const state=[];async function walk(dir,prefix=''){for(const name of await readdir(dir)){if(name==='.git')continue;const rel=path.join(prefix,name),s=await lstat(path.join(dir,name),{bigint:true});state.push({path:rel,mtimeNs:String(s.mtimeNs),size:String(s.size),kind:s.isDirectory()?'directory':s.isSymbolicLink()?'symlink':'file'});if(s.isDirectory())await walk(path.join(dir,name),rel)}}await walk(root);await writeFile(path.join(dir,'result.json'),JSON.stringify({root,commands,changes,state},null,2));for(const rel of ['spm-lock.json','.jmake/spm/state.json','jmodules-lock.json','.jmake/modules/ready.json','events'])if(existsSync(path.join(root,rel))){const target=path.join(dir,'final',rel);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,await readFile(path.join(root,rel)))}});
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
 const lock=JSON.parse(await f.text('spm-lock.json'));assert.equal(lock.packages['deps/sample'].dev,undefined,'current normal dependency must not retain historical dev classification');
 ok(await maintain(f,{action:'clean',noDev:true}));assert.equal(f.exists('deps/sample'),false,'noDev must not protect a current ordinary dependency');
});

test('P3 review maintenance clean coordinates with an install initialization holding the project lock',async t=>{
 const f=await fixture(t,'maintenance-lock');const origin=await source(f,'origin',{source:'one','jmake.js':`import {existsSync,writeFileSync} from 'node:fs';export const install={spm:{init:async ctx=>{if(existsSync(ctx.paths.projectDir+'/hold')){writeFileSync(ctx.paths.projectDir+'/hook-started','started');while(existsSync(ctx.paths.projectDir+'/hold'))await new Promise(resolve=>setTimeout(resolve,20));}}}};`});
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
 await f.git('a','checkout','-b','replacement');await f.git('a','branch','-D','main');const lock=await f.text('spm-lock.json');bad(await maintain(f,{update:true,selector:'a'}));assert.equal(await f.text('spm-lock.json'),lock);
 await rename(path.join(f.root,'b'),path.join(f.root,'b-offline'));ok(await f.run(['install']));assert.equal(await f.git('deps/b','rev-parse','HEAD'),oldB);
});

test('P3 review ordinary module installation is isolated and rejects direct and transitive parent fallback',async t=>{
 const f=await fixture(t,'module-isolation');
 const pkg=(name,version,extra={})=>JSON.stringify({name,version,type:'module',exports:'./index.js',...extra});
 await f.put('leaf/package.json',pkg('leaf','1.0.0'));await f.put('leaf/index.js',`export const value='private-leaf';`);
 await f.put('plugin/package.json',pkg('plugin','1.0.0',{dependencies:{leaf:'file:'+path.join(f.root,'leaf')}}));await f.put('plugin/index.js',`export {value} from 'leaf';`);
 await f.put('package.json','{"type":"module","name":"untouched"}');await f.put('jmake.js',`export const install={modules:{plugin:'file:./plugin'}};export default async({use,task})=>{const m=await use('plugin');task('probe',()=>({origin:m.value}));};`);
 ok(await f.run(['install']));let r=await f.run(['probe','--json']);ok(r);assert.equal(JSON.parse(r.stdout).origin,'private-leaf');assert.equal(JSON.parse(await f.text('package.json')).name,'untouched');
 await f.put('leaf/index.js',`export const value='private-leaf-rebuilt';`);r=await f.run(['probe','--json']);ok(r);assert.equal(JSON.parse(r.stdout).origin,'private-leaf','ordinary use changed local installed contents');ok(await f.run(['install']));r=await f.run(['probe','--json']);ok(r);assert.equal(JSON.parse(r.stdout).origin,'private-leaf-rebuilt');
 for(const name of ['plugin','leaf']){await f.put('node_modules/'+name+'/package.json',pkg(name,'9.0.0'));await f.put('node_modules/'+name+'/index.js',`export const value='WRONG-PARENT';`)}
 await f.put('.jmake/modules/unchecked.mjs',`import {value} from 'plugin';console.log(JSON.stringify({origin:value}));`);
 await rm(path.join(f.root,'.jmake/modules/node_modules/leaf'),{recursive:true,force:true});const unchecked=await f.run(['.jmake/modules/unchecked.mjs'],{program:process.execPath});ok(unchecked);assert.equal(JSON.parse(unchecked.stdout).origin,'WRONG-PARENT');r=await f.run(['probe','--json']);bad(r);assert.match(r.stderr,/leaf/);assert.doesNotMatch(r.stdout,/WRONG-PARENT/);
 ok(await f.run(['install']));await rm(path.join(f.root,'.jmake/modules/node_modules/plugin'),{recursive:true,force:true});r=await f.run(['probe','--json']);bad(r);assert.match(r.stderr,/plugin/);ok(await f.run(['install','--list','--json']));
});

test('P3 review dependency preflight agrees with native ESM resolution inside the private tree',async t=>{
 const f=await fixture(t,'phantom-node-modules'),pkg=name=>JSON.stringify({name,version:'1.0.0',type:'module',exports:'./index.js'});
 await f.put('leaf/package.json',pkg('leaf'));await f.put('leaf/index.js',`export const value='private';`);await f.put('plugin/package.json',JSON.stringify({...JSON.parse(pkg('plugin')),dependencies:{leaf:'file:'+path.join(f.root,'leaf')}}));await f.put('plugin/index.js',`export {value} from 'leaf';`);
 await f.put('jmake.js',`export const install={modules:{plugin:'file:./plugin'}};export default async({use,task})=>{const m=await use('plugin');task('probe',()=>({origin:m.value}));};`);ok(await f.run(['install']));
 await f.put('node_modules/leaf/package.json',pkg('leaf'));await f.put('node_modules/leaf/index.js',`export const value='WRONG-PARENT';`);await rm(path.join(f.root,'.jmake/modules/node_modules/leaf'),{recursive:true});
 await f.put('.jmake/modules/node_modules/node_modules/leaf/package.json',pkg('leaf'));await f.put('.jmake/modules/node_modules/node_modules/leaf/index.js',`export const value='unreachable-phantom';`);
 await f.put('.jmake/modules/unchecked.mjs',`import {value} from 'plugin';console.log(JSON.stringify({origin:value}));`);const native=await f.run(['.jmake/modules/unchecked.mjs'],{program:process.execPath});ok(native);
 const result=await f.run(['probe','--json']);ok(result);assert.deepEqual(JSON.parse(result.stdout),JSON.parse(native.stdout));assert.equal(JSON.parse(result.stdout).origin,'unreachable-phantom');assert.doesNotMatch(result.stdout,/WRONG-PARENT/);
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

test('P3 review real npm registry aliases, required peers, optional absence and two-project locked updates',async t=>{
 const f=await fixture(t,'registry-matrix'),catalog=new Map(),tarballs=new Map(),requests=[];let address='';
 const server=http.createServer((req,res)=>{const name=decodeURIComponent(req.url.split('?')[0]);requests.push(name);if(tarballs.has(name)){res.end(tarballs.get(name));return}const versions=catalog.get(name.slice(1));if(!versions){res.statusCode=404;res.end('{"error":"not found"}');return}const keys=[...versions.keys()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));res.setHeader('content-type','application/json');res.end(JSON.stringify({name:name.slice(1),'dist-tags':{latest:keys.at(-1)},versions:Object.fromEntries([...versions].map(([version,m])=>[version,{...m.manifest,dist:{tarball:address+m.route,shasum:m.shasum}}]))}))});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));address=`http://127.0.0.1:${server.address().port}`;t.after(()=>new Promise(resolve=>server.close(resolve)));
 async function pack(name,version,body,extra={}){const base=`registry/${name}-${version}`,manifest={name,version,type:'module',exports:{'.':{import:'./index.js',default:'./wrong.cjs'}},...extra};await f.put(base+'/package.json',JSON.stringify(manifest));await f.put(base+'/index.js',body);await f.put(base+'/wrong.cjs',`throw Error('WRONG_EXPORT_CONDITION');`);const r=await f.run(['pack','--ignore-scripts','--json'],{program:'npm',cwd:path.join(f.root,base)});ok(r);const [meta]=JSON.parse(r.stdout),bytes=await readFile(path.join(f.root,base,meta.filename)),route=`/${name}/-/${meta.filename}`;tarballs.set(route,bytes);if(!catalog.has(name))catalog.set(name,new Map());catalog.get(name).set(version,{manifest,route,shasum:createHash('sha1').update(bytes).digest('hex')});}
 await pack('leaf','1.0.0',`export const value='leaf-one';`);await pack('peerhost','1.0.0',`export const value='peer';`);
 const plugin=marker=>`import {value as leaf} from 'leaf';import {value as peer} from 'peerhost';export const value={marker:'${marker}',leaf,peer};`;
 const dependencies={dependencies:{leaf:'^1'},peerDependencies:{peerhost:'^1.0.0','absent-peer':'^1.0.0'},peerDependenciesMeta:{'absent-peer':{optional:true}},optionalDependencies:{'absent-optional':'1.0.0'}};
 await pack('real-plugin','1.0.0',plugin('one'),dependencies);await pack('real-plugin','2.0.0',plugin('two'),dependencies);
 const env={npm_config_registry:address,npm_config_cache:path.join(f.root,'empty-cache')};
 for(const [project,range,expected]of [['one','^1','one'],['two','^2','two']]){await f.put(project+'/package.json','{"type":"module"}');await f.put(project+'/jmake.js',`export const install={modules:{alias:'npm:real-plugin@${range}'}};export default async({use,task})=>{const {value}=await use('alias');task('probe',()=>value);};`);ok(await f.run(['-P',path.join(f.root,project),'install'],{env}));const r=await f.run(['-P',path.join(f.root,project),'probe','--json'],{env});ok(r);assert.deepEqual(JSON.parse(r.stdout),{marker:expected,leaf:'leaf-one',peer:'peer'});}
 const lock=await f.text('one/jmodules-lock.json');await f.put('lock-before.json',lock);await pack('real-plugin','1.1.0',plugin('one-new'),dependencies);
 await pack('leaf','1.1.0',`export const value='leaf-new';`);
 await f.put('fresh/jmake.js',await f.text('one/jmake.js'));await f.put('fresh/jmodules-lock.json',lock);
 const restored=await f.run(['-P',path.join(f.root,'fresh'),'install'],{env:{...env,npm_config_cache:path.join(f.root,'fresh-registry-cache')}});ok(restored);assert.match(restored.stdout+restored.stderr,/npm ci/);
 const restoredValue=await f.run(['-P',path.join(f.root,'fresh'),'probe','--json']);ok(restoredValue);assert.deepEqual(JSON.parse(restoredValue.stdout),{marker:'one',leaf:'leaf-one',peer:'peer'});
 assert.equal(await f.text('fresh/jmodules-lock.json'),lock);
 ok(await f.run(['-P',path.join(f.root,'one'),'install'],{env}));assert.equal(await f.text('one/jmodules-lock.json'),lock);
 await f.put('one/jmake.js',`export const install={modules:{alias:'npm:real-plugin@^1',peerhost:'^1'}};export default async({use,task})=>{const {value}=await use('alias');task('probe',()=>value);};`);ok(await f.run(['-P',path.join(f.root,'one'),'install'],{env}));const afterManifest=await f.run(['-P',path.join(f.root,'one'),'probe','--json'],{env});ok(afterManifest);assert.equal(JSON.parse(afterManifest.stdout).marker,'one','adding a declaration refreshed an unrelated locked range');
 const before=requests.length;ok(await f.run(['-P',path.join(f.root,'one'),'probe','--json'],{env}));ok(await f.run(['-P',path.join(f.root,'one'),'install','--list','--json'],{env}));assert.equal(requests.length,before,'query/Task unexpectedly accessed registry');
 ok(await f.run(['-P',path.join(f.root,'one'),'install','--update'],{env}));const updated=await f.run(['-P',path.join(f.root,'one'),'probe','--json'],{env});ok(updated);assert.equal(JSON.parse(updated.stdout).marker,'one-new');assert.notEqual(await f.text('one/jmodules-lock.json'),lock);
 const other=await f.run(['-P',path.join(f.root,'two'),'probe','--json'],{env});ok(other);assert.equal(JSON.parse(other.stdout).marker,'two');await f.put('registry-requests.json',JSON.stringify(requests,null,2));await f.put('lock-after.json',await f.text('one/jmodules-lock.json'));
});

test('P3 review Git prepare runs on isolated sources and moving refs require explicit update',async t=>{
 const f=await fixture(t,'git-prepare');const prepare=marker=>`import {mkdirSync,writeFileSync,appendFileSync} from 'node:fs';mkdirSync('dist',{recursive:true});writeFileSync('dist/index.js',${JSON.stringify("export const marker='" )}+${JSON.stringify(marker)}+"';");if(process.env.JMAKE_PREPARE_TRACE)appendFileSync(process.env.JMAKE_PREPARE_TRACE,'${marker}\\n');`;
 const origin=await source(f,'plugin-git',{'package.json':JSON.stringify({name:'prepared',version:'1.0.0',type:'module',exports:'./dist/index.js',files:['dist'],scripts:{prepare:'node prepare.mjs'}}),'prepare.mjs':prepare('one')});
 await f.put('package.json','{"type":"module"}');await f.put('jmake.js',`export const install={modules:{prepared:${JSON.stringify('git+file://'+origin+'#main')}}};export default async({use,task})=>{const {marker}=await use('prepared');task('probe',()=>({marker}));};`);
 const env={npm_config_cache:path.join(f.root,'cache'),JMAKE_PREPARE_TRACE:path.join(f.root,'prepare-trace')};ok(await f.run(['install'],{env}));let r=await f.run(['probe','--json']);ok(r);assert.equal(JSON.parse(r.stdout).marker,'one');assert.equal(f.exists('plugin-git/dist/index.js'),false);
 const lock=await f.text('jmodules-lock.json');await f.put('git-lock-before.json',lock);await f.put('plugin-git/prepare.mjs',prepare('two'));await commit(f,'plugin-git','two');ok(await f.run(['install'],{env}));r=await f.run(['probe','--json']);ok(r);assert.equal(JSON.parse(r.stdout).marker,'one');assert.equal(await f.text('jmodules-lock.json'),lock);
 ok(await f.run(['install','--update'],{env}));r=await f.run(['probe','--json']);ok(r);assert.equal(JSON.parse(r.stdout).marker,'two');assert.notEqual(await f.text('jmodules-lock.json'),lock);assert.match(await f.text('prepare-trace'),/one/);assert.match(await f.text('prepare-trace'),/two/);
 await f.put('fresh/package.json','{"type":"module"}');await f.put('fresh/jmake.js',await f.text('jmake.js'));await f.put('fresh/jmodules-lock.json',lock);
 ok(await f.run(['-P',path.join(f.root,'fresh'),'install'],{env:{...env,npm_config_cache:path.join(f.root,'fresh-empty-cache')}}));r=await f.run(['-P',path.join(f.root,'fresh'),'probe','--json']);ok(r);assert.equal(JSON.parse(r.stdout).marker,'one','fresh project did not restore copied locked Git commit');
});

test('P3 review JS child-first initialization, failure-safe lock and read-only status',async t=>{
 const f=await fixture(t,'js-initialization');const hook=name=>`async ctx=>{if(!ctx.name||!ctx.source||!ctx.ref||!ctx.commit||!ctx.paths.projectDir||!ctx.paths.packageDir||!ctx.signal||!ctx.exec)throw Error('missing ctx field');if(process.cwd()!==ctx.paths.packageDir)throw Error('wrong cwd');if('${name}'==='parent'&&existsSync(ctx.paths.projectDir+'/fail-parent'))throw Error('PARENT_FAULT');appendFileSync(ctx.paths.projectDir+'/events','${name}\\n');}`;
 const child=await source(f,'child',{'source':'child','jmake.js':`import {appendFileSync,existsSync} from 'node:fs';export const install={spm:{init:${hook('child')}}};export default()=>{throw Error('不得执行子仓default')};`});
 const parent=await source(f,'parent',{'jmake.js':`import {appendFileSync,existsSync} from 'node:fs';export const install={spm:{dependencies:{child:${JSON.stringify(child+'#main')}},init:${hook('parent')}}};`});
 const config={version:1,dependencies:{parent:parent+'#main'}};await spmConfig(f,config);await f.put('fail-parent','');let r=await f.run(['install']);bad(r);assert.match(r.stdout+r.stderr,/PARENT_FAULT/);assert.equal(f.exists('spm-lock.json'),false);assert.equal(await f.text('events'),'child\n');
 await rm(path.join(f.root,'fail-parent'));ok(await f.run(['install']));assert.equal(await f.text('events'),'child\nparent\n');const lock=JSON.parse(await f.text('spm-lock.json'));assert.equal(lock.version,1);assert.ok(lock.packages['deps/parent/deps/child']);
 const before=await f.text('spm-lock.json');ok(await maintain(f,{action:'status'}));assert.equal(await f.text('spm-lock.json'),before);
});

test('P3 review source maintenance clean prune reinit and local-work protection',async t=>{
 const f=await fixture(t,'maintenance-matrix');const hook=name=>`import {appendFileSync} from 'node:fs';export const install={spm:{init:ctx=>appendFileSync(ctx.paths.projectDir+'/events','${name}\\n')}};`;
 const a=await source(f,'source-a',{'source':'a','jmake.js':hook('a')}),b=await source(f,'source-b',{'source':'b'}),child=await source(f,'source-child',{'source':'child'}),dev=await source(f,'source-dev',{'source':'dev','jmake.js':`export const install={spm:{dependencies:{child:${JSON.stringify(child+'#main')}}}};`});
 let config={branch:'work',dependencies:{a:a+'#main',b:b+'#main'},devDependencies:{dev:dev+'#main'}};await spmConfig(f,config);ok(await f.run(['install']));let initial=JSON.parse(await f.text('spm-lock.json'));assert.equal(initial.packages['deps/dev/deps/child'].dev,true);
 await f.put('events','');ok(await maintain(f,{action:'reinit',selector:'a'}));assert.equal(await f.text('events'),'a\n');
 await f.put('deps/a/source','dirty');bad(await maintain(f,{update:true,selector:'a'}));assert.equal(await f.text('deps/a/source'),'dirty');
 await commit(f,'deps/a','local');const local=await f.git('deps/a','rev-parse','HEAD');bad(await maintain(f,{update:true,selector:'a',force:true}));assert.equal(await f.git('deps/a','rev-parse','HEAD'),local);
 await f.git('deps/a','reset','--hard',initial.packages['deps/a'].commit);
 await f.git('deps/a','remote','set-url','origin',b);bad(await maintain(f,{}));await f.git('deps/a','remote','set-url','origin',a);
 await f.put('deps/b/source','dirty');bad(await maintain(f,{action:'clean'}));assert.equal(f.exists('deps/a'),true);await f.git('deps/b','reset','--hard',initial.packages['deps/b'].commit);
 const devHead=await f.git('deps/dev/deps/child','rev-parse','HEAD');await f.put('source-child/source','child-new');await commit(f,'source-child','child-new');ok(await maintain(f,{update:true,noDev:true}));assert.equal(await f.git('deps/dev/deps/child','rev-parse','HEAD'),devHead);
 config={branch:'work',dependencies:{a:a+'#main'},devDependencies:{dev:dev+'#main'}};await spmConfig(f,config);ok(await maintain(f,{action:'prune',noDev:true}));assert.equal(f.exists('deps/b'),false);assert.equal(f.exists('deps/dev/deps/child'),true);
 const lock=await f.text('spm-lock.json');ok(await maintain(f,{action:'clean',selector:'a'}));assert.equal(f.exists('deps/a'),false);assert.equal(await f.text('spm-lock.json'),lock);
});

test('P3 review Installer conflicts and unknown keys fail before any handler',async t=>{
 const f=await fixture(t,'installer-conflicts');for(const name of ['first','second']){await f.put(name+'/package.json',JSON.stringify({name,version:'1.0.0',type:'module',exports:'./index.js'}));await f.put(name+'/index.js',`import {appendFileSync} from 'node:fs';export const installers={same:(_,ctx)=>appendFileSync(ctx.paths.projectDir+'/events','HANDLER')};`)}
 await f.put('jmake.js',`export const install={modules:{first:'file:./first',second:'file:./second'},same:{}};`);let r=await f.run(['install']);bad(r);assert.match(r.stdout+r.stderr,/same/);assert.equal(f.exists('events'),false);assert.equal(f.exists('.jmake/modules/ready.json'),false);
 await f.put('jmake.js',`export const install={modules:{first:'file:./first'},unknown:{}};`);r=await f.run(['install']);bad(r);assert.match(r.stdout+r.stderr,/unknown/);assert.equal(f.exists('events'),false);
 await f.put('first/index.js',`export const installers={modules:()=>{throw Error('HANDLER_MUST_NOT_RUN')}};`);r=await f.run(['install']);bad(r);assert.match(r.stdout+r.stderr,/modules/);assert.doesNotMatch(r.stdout+r.stderr,/HANDLER_MUST_NOT_RUN/);
});

test('P3 review JS initialization validates config, retains failure state and can retry',async t=>{
 const f=await fixture(t,'js-init-retry');const plain=await source(f,'plain',{source:'plain'}),initialized=await source(f,'initialized',{'jmake.js':`import {existsSync} from 'node:fs';export const install={spm:{init:ctx=>{if(existsSync(ctx.paths.projectDir+'/fail-init'))throw Error('INIT_FAULT')}}};`});
 await spmConfig(f,{dependencies:{plain:plain+'#main'}});ok(await maintain(f,{}));
 await f.put('fail-init','');await spmConfig(f,{dependencies:{plain:plain+'#main',initialized:initialized+'#main'}});const r=await maintain(f,{update:true});bad(r);assert.match(r.stdout+r.stderr,/INIT_FAULT/);const state=JSON.parse(await f.text('.jmake/spm/state.json'));assert.equal(state.packages['deps/initialized']?.initialized,undefined);assert.equal(state.packages['deps/plain'].initialized,true);
 await rm(path.join(f.root,'fail-init'));ok(await maintain(f,{update:true}));assert.equal(JSON.parse(await f.text('.jmake/spm/state.json')).packages['deps/initialized'].initialized,true);
});

test('P3 review cancelling Git package preparation leaves no writer after the CLI returns',async t=>{
 const f=await fixture(t,'cancel-prepare');const origin=await source(f,'origin',{'package.json':JSON.stringify({name:'pause-prepare',version:'1.0.0',type:'module',exports:'./dist.js',scripts:{prepare:'node prepare.mjs'}}),
 'prepare.mjs':`import {writeFileSync,existsSync} from 'node:fs';if(process.env.JMAKE_PREPARE_MARKER){writeFileSync(process.env.JMAKE_PREPARE_MARKER,String(process.pid));while(existsSync(process.env.JMAKE_PREPARE_HOLD))await new Promise(resolve=>setTimeout(resolve,20));writeFileSync(process.env.JMAKE_PREPARE_FINISHED,'finished');}writeFileSync('dist.js','export const value=1;');`});
 await f.put('hold','');await f.put('jmake.js',`export const install={modules:{'pause-prepare':${JSON.stringify('git+file://'+origin+'#main')}}};`);const env={npm_config_cache:path.join(f.root,'cache'),JMAKE_PREPARE_MARKER:path.join(f.root,'prepare-pid'),JMAKE_PREPARE_HOLD:path.join(f.root,'hold'),JMAKE_PREPARE_FINISHED:path.join(f.root,'prepare-finished')};
 const active=f.start(['install'],{env});const deadline=Date.now()+10000;while(!f.exists('prepare-pid')&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));assert.ok(f.exists('prepare-pid'),'prepare did not start');const pid=Number(await f.text('prepare-pid'));active.child.kill('SIGINT');
 await new Promise(resolve=>setTimeout(resolve,1200));const survived=existsSync('/proc/'+pid);await f.put('cancellation-observation.json',JSON.stringify({pid,survived,cliExitCode:active.child.exitCode}));if(survived)try{process.kill(pid,'SIGKILL')}catch{}await rm(path.join(f.root,'hold'));const result=await active.done;
 assert.equal(result.code,130,result.stdout+result.stderr);assert.equal(survived,false,'Git prepare writer survived cancellation');assert.equal(f.exists('.jmake/modules/ready.json'),false);
});

test('P3 review recursive cycles, development overlap and redirected install paths fail safely',async t=>{
 const f=await fixture(t,'recursive-path-rejection');const origin=await source(f,'origin',{'source':'keep'});await f.put('origin/jmake.js',`export const install={spm:{dependencies:{again:${JSON.stringify(origin+'#main')}}}};`);await commit(f,'origin','cycle');
 await spmConfig(f,{dependencies:{root:origin+'#main'}});let r=await f.run(['install']);bad(r);assert.match(r.stdout+r.stderr,/环|cycle/);assert.equal(f.exists('spm-lock.json'),false);
 await spmConfig(f,{dependencies:{normal:{git:origin,ref:'main',path:'deps/shared'}},devDependencies:{dev:{git:origin,ref:'main',path:'deps/shared/child'}}});r=await f.run(['install']);bad(r);assert.match(r.stdout+r.stderr,/重叠|overlap/);
 await rm(path.join(f.root,'deps'),{recursive:true,force:true});await f.put('outside/keep','unchanged');await symlink(path.join(f.root,'outside'),path.join(f.root,'deps'));await spmConfig(f,{dependencies:{sample:origin+'#main'}});r=await f.run(['install']);bad(r);assert.match(r.stdout+r.stderr,/重定向|Symbolic/);assert.equal(await f.text('outside/keep'),'unchanged');
});

test('P3 JS initialization cancellation terminates ctx.exec writer and retains incomplete state',async t=>{
 const f=await fixture(t,'cancel-js-init');const origin=await source(f,'origin',{
  'jmake.js':`export const install={spm:{init:async ctx=>{await ctx.exec(process.execPath,['writer.mjs',ctx.paths.projectDir])}}};`,
  'writer.mjs':`import {writeFileSync,existsSync} from 'node:fs';const root=process.argv[2];writeFileSync(root+'/writer-pid',String(process.pid));while(existsSync(root+'/hold'))await new Promise(resolve=>setTimeout(resolve,20));writeFileSync(root+'/writer-finished','finished');`
 });
 await spmConfig(f,{dependencies:{sample:origin+'#main'}});await f.put('hold','');const install=f.start(['install']);
 const deadline=Date.now()+6000;while(!f.exists('writer-pid')&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));assert(f.exists('writer-pid'),'JS initialization writer did not start');const pid=Number(await f.text('writer-pid'));
 install.child.kill('SIGINT');const result=await install.done;assert.equal(result.code,130,result.stdout+result.stderr);assert.equal(existsSync('/proc/'+pid),false);assert.equal(f.exists('spm-lock.json'),false);assert.equal(JSON.parse(await f.text('.jmake/spm/state.json')).packages['deps/sample']?.initialized,undefined);
 await rm(path.join(f.root,'hold'));await new Promise(resolve=>setTimeout(resolve,100));assert.equal(f.exists('writer-finished'),false);
});
