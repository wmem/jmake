import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {parseOptions,collectCommands} from '../../dist/core/commands.js';
const root=fileURLToPath(new URL('../../',import.meta.url));
const cli=path.join(root,'bin/jmake.mjs');
async function fixture(source,packageType='module') {const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-cli-'));await fs.writeFile(path.join(dir,'package.json'),JSON.stringify({type:packageType}));await fs.writeFile(path.join(dir,'jmake.js'),source);return dir}
async function run(dir,args=[],opts={}) {return await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[cli,'-P',dir,...args],{cwd:opts.cwd??root});let stdout='',stderr='';child.stdout.on('data',chunk=>stdout+=chunk);child.stderr.on('data',chunk=>stderr+=chunk);child.on('error',reject);child.on('close',(code,signal)=>resolve({code,signal,stdout,stderr}));opts.child?.(child)})}
const successful=result=>{assert.equal(result.code,0,JSON.stringify(result));return result};

test('options preserve passthrough, defaults, types, and diagnose unknown/required',()=>{
 const schema={flag:{type:'boolean',default:false},count:{type:'number',alias:'n'},name:{type:'string',required:true}};
 assert.deepEqual(parseOptions(['--name=x','-n2','--flag','first','--','--unknown','-h'],schema),{options:{flag:true,count:2,name:'x'},args:['first','--unknown','-h']});
 assert.throws(()=>parseOptions(['--name','x','--unknown'],schema),/Unknown option/);
 assert.throws(()=>parseOptions([],schema),/required/);
 assert.throws(()=>parseOptions(['--name=x','-nNaN'],schema),/number/);
 assert.throws(()=>parseOptions(['--name=x','--flag=maybe'],schema),/boolean/);
});

test('command conflicts report every source and reserve Core config domains',()=>{
 const modules=[{name:'one',module:{commands:{report:{run(){}}}}},{name:'two',module:{commands:{report:{run(){}}}}}];
 assert.throws(()=>collectCommands(modules,new Map([['report',()=>{}]]),'/p/jmake.js'),error=>/one/.test(error.message)&&/two/.test(error.message)&&/Task/.test(error.message));
 assert.throws(()=>collectCommands([{name:'one',module:{commands:{bad:{configKey:'beforeBuild',run(){}}}}}],new Map(),'/p/jmake.js'),/reserved/);
 assert.throws(()=>collectCommands([{name:'one',module:{commands:{build:{run(){}}}}}],new Map(),'/p/jmake.js'),/Core/);
});

test('global and Core help bypass poisoned project; only selected directory is searched',async()=>{
 const dir=await fixture(`throw new Error('poison');`);
 for(const args of [[],['help'],['version'],['build','--help'],['help','clean'],['install','--help']])successful(await run(dir,args));
 const nested=path.join(dir,'nested');await fs.mkdir(nested);
 assert.match((await run(nested,['build','-j2'])).stderr,/No jmake.js/);
 assert.match((await run(dir,['build','-j2'])).stderr,/Cannot load.*jmake.js.*poison/);
});

test('explicit CommonJS package uses a unique same-directory mjs entry',async()=>{
 const dir=await fixture(`export default ({task})=>task('say',ctx=>ctx.log('hello'));`,'commonjs');
 assert.match((await run(dir,['say'])).stderr,/CommonJS.*rename/);
 await fs.rename(path.join(dir,'jmake.js'),path.join(dir,'jmake.mjs'));
 assert.equal(successful(await run(dir,['say'])).stdout.trim(),'hello');
 await fs.writeFile(path.join(dir,'jmake.js'),'');
 assert.match((await run(dir,['say'])).stderr,/Conflicting configuration/);
});

const graphProject=`
import fs from 'node:fs';
const mark = (ctx,event) => fs.appendFileSync(ctx.paths.projectDir+'/events',event+'\\n');
export const beforeBuild=ctx=>mark(ctx,'project.before');
export const afterBuild=ctx=>mark(ctx,'project.after');
export default ({target,task}) => {
 console.log('configuration log');
 target('pair', {before:ctx=>mark(ctx,'pair.before'), after:ctx=>mark(ctx,'pair.after'),
 outputs:['build/pair/base/out'],artifacts:{primary:'build/pair/base/out'},rules:[{
 outputs:['build/pair/base/out'],command:[process.execPath,'-e',"require('fs').mkdirSync('build/pair/base',{recursive:true});require('fs').writeFileSync('build/pair/base/out','ok')"]}]});
 task('twice',async ctx=>{const a=await ctx.build(['pair'],{jobs:2});const b=await ctx.build(['pair'],{jobs:2});return [a,b]});
 task('where',ctx=>({cwd:process.cwd(),project:ctx.paths.projectDir}));
 task('raw',{options:{name:{type:'string',required:true},flag:{type:'boolean'}},run:ctx=>({options:ctx.options,args:ctx.args})});
 task('managed',async ctx=>ctx.managed([{outputs:['build/generated'],command:[process.execPath,'-e',"require('fs').mkdirSync('build',{recursive:true});require('fs').writeFileSync('build/generated','managed')"]}],{jobs:2,owner:'generator'}));
};`;

test('queries emit parseable JSON without Hook or file execution; P preserves process cwd',async()=>{
 const dir=await fixture(graphProject);
 for(const query of ['--list','--show','--plan','--generate']) {
  const result=successful(await run(dir,['build',query,'--json','-j2']));JSON.parse(result.stdout);assert.match(result.stderr,/configuration log/);
  await assert.rejects(fs.access(path.join(dir,'events')));await assert.rejects(fs.access(path.join(dir,'build/pair/base/out')));
  if(query!=='--generate') {await assert.rejects(fs.access(path.join(dir,'build')));await assert.rejects(fs.access(path.join(dir,'.jmake-lock')))}
 }
 assert.match((await run(dir,['build','--plan','--show','--json','-j2'])).stderr,/mutually exclusive/);
 const where=JSON.parse(successful(await run(dir,['where','--json'])).stdout);
 // A Task declares --json only when it wishes to consume it; here it is passed as a command output mode.
 assert.equal(where.project,dir);assert.equal(where.cwd,path.resolve(root));
});

test('Task option parsing and -- passthrough share command parsing and help',async()=>{
 const dir=await fixture(graphProject);
 const help=successful(await run(dir,['help','raw']));assert.match(help.stdout,/--name.*required/);
 const result=successful(await run(dir,['raw','--name=hi','--flag','--','-h','--json']));
 assert.equal(result.stdout.trim(),'configuration log');
 assert.match((await run(dir,['raw'])).stderr,/required/);
 assert.match((await run(dir,['raw','--unknown'])).stderr,/Unknown option/);
});

test('Task builds are separate requests, no-op after runs, and managed execution skips Hook',async()=>{
 const dir=await fixture(graphProject);
 const twice=successful(await run(dir,['twice','--json']));const results=JSON.parse(twice.stdout);
 assert.equal(results.length,2);assert.notEqual(results[0].requestId,results[1].requestId);
 for(const result of results) {assert.equal(result.status,'success');assert.equal(result.instances[0].files,'success');assert.equal(result.instances[0].lifecycle,'success');assert.equal(result.instances[0].artifacts.primary,path.join(dir,'build/pair/base/out'))}
 assert.equal(await fs.readFile(path.join(dir,'events'),'utf8'),'project.before\npair.before\npair.after\nproject.after\n'.repeat(2));
 await fs.rm(path.join(dir,'events'));successful(await run(dir,['managed','--json']));
 await assert.rejects(fs.access(path.join(dir,'events')));assert.equal(await fs.readFile(path.join(dir,'build/generated'),'utf8'),'managed');
 successful(await run(dir,['clean','pair','--json']));await assert.rejects(fs.access(path.join(dir,'build/pair/base/out')));
});

test('prepared direct plugin command dispatch, config forwarding, and Task conflict diagnostics',async()=>{
 const dir=await fixture(`export const install={modules:{'plugin-one':'file:./plugin-one'}};export const reports={value:42};export default ({task})=>task('mine',ctx=>ctx.log('mine'));`);
 const pkg=path.join(dir,'plugin-one');await fs.mkdir(pkg);
 await fs.writeFile(path.join(pkg,'package.json'),JSON.stringify({name:'plugin-one',version:'1.0.0',type:'module',exports:'./index.js'}));
 await fs.writeFile(path.join(pkg,'index.js'),`export const commands={report:{summary:'A report',configKey:'reports',options:{name:{type:'string',default:'world'}},run:(ctx,config)=>({name:ctx.options.name,config,args:ctx.args})}};`);
 const missing=await run(dir,['report','--help']);assert.notEqual(missing.code,0);assert.match(missing.stderr,/install/);
 successful(await run(dir,['install','--json']));
 const result=successful(await run(dir,['report','--name=hello','--json','argument']));assert.deepEqual(JSON.parse(result.stdout),{name:'hello',config:{value:42},args:['argument']});
 await fs.writeFile(path.join(dir,'jmake.js'),`export const install={modules:{'plugin-one':'file:./plugin-one'}};export default ({task})=>task('report',()=>{throw new Error('handler ran')});`);
 const conflict=await run(dir,['report']);assert.notEqual(conflict.code,0);assert.match(conflict.stderr,/plugin-one/);assert.match(conflict.stderr,/Task/);assert.doesNotMatch(conflict.stderr,/handler ran/);
});

test('after failure preserves successful files, blocks dependent lifecycle, and retains independent result',async()=>{
 const dir=await fixture(`import fs from 'node:fs';
 const mark=(ctx,event)=>fs.appendFileSync(ctx.paths.projectDir+'/events',event+'\\n');
 export const afterBuild=ctx=>mark(ctx,'project.after');
 export default ({target})=>{
  const declare=(name,extra={})=>target(name,{outputs:['build/'+name],artifacts:{primary:'build/'+name},rules:[{outputs:['build/'+name],command:[process.execPath,'-e',"require('fs').mkdirSync('build',{recursive:true});require('fs').writeFileSync('build/"+name+"','ok')"]}],...extra});
  declare('dependency',{after:()=>{throw new Error('after failed')}});
  declare('consumer',{deps:['dependency'],after:ctx=>mark(ctx,'consumer.after')});
  declare('independent',{after:ctx=>mark(ctx,'independent.after')});
 };`);
 const failed=await run(dir,['build','--json','-j2']);assert.equal(failed.code,1,JSON.stringify(failed));
 const result=JSON.parse(failed.stdout);assert.equal(result.status,'failed');
 const states=Object.fromEntries(result.instances.map(instance=>[instance.name,instance]));
 assert.equal(states.dependency.files,'success');assert.equal(states.dependency.lifecycle,'failed');assert.deepEqual(states.dependency.artifacts,{});
 assert.equal(states.consumer.files,'success');assert.equal(states.consumer.lifecycle,'blocked');assert.deepEqual(states.consumer.artifacts,{});
 assert.equal(states.independent.files,'success');assert.equal(states.independent.lifecycle,'success');assert.equal(states.independent.artifacts.primary,path.join(dir,'build/independent'));
 assert.equal(await fs.readFile(path.join(dir,'events'),'utf8'),'independent.after\n');
});

test('before failure runs no file graph and Hook recursive build rejects instead of deadlocking',async()=>{
 const dir=await fixture(`export const beforeBuild=ctx=>ctx.build();export default ({target})=>target('one',{outputs:['build/one'],rules:[{outputs:['build/one'],command:['touch','build/one']}]});`);
 const result=await run(dir,['build','--json','-j2']);assert.equal(result.code,1);assert.match(result.stderr,/ctx.build is not allowed during beforeBuild/);
 assert.equal(JSON.parse(result.stdout).status,'failed');await assert.rejects(fs.access(path.join(dir,'build/one')));
});

test('SIGINT reaches ctx.exec child and the formal CLI returns 130',async()=>{
 const dir=await fixture(`export default ({task})=>task('wait',ctx=>ctx.exec(process.execPath,['-e',"require('fs').writeFileSync('child.pid',String(process.pid));setTimeout(()=>require('fs').writeFileSync('late-output','bad'),10000)"]));`);
 let child;
 const completion=run(dir,['wait','--json'],{child:process=>{child=process}});
 let childPID;
 for(let i=0;i<250;i++) {try {childPID=Number(await fs.readFile(path.join(dir,'child.pid'),'utf8'));break}catch{await new Promise(resolve=>setTimeout(resolve,20))}}
 assert.ok(childPID,'child did not start');child.kill('SIGINT');
 const result=await completion;assert.equal(result.code,130,JSON.stringify(result));assert.equal(JSON.parse(result.stdout).status,'cancelled');
 assert.throws(()=>process.kill(childPID,0),error=>error.code==='ESRCH');await assert.rejects(fs.access(path.join(dir,'late-output')));
});

test('exported bare Ninja executes in another cwd without JavaScript Hook',async()=>{
 const dir=await fixture(graphProject),external=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-bare-'));
 const ninjaFile=path.join(external,'export.ninja');
 successful(await run(dir,['build','pair','--generate','--json','--output',ninjaFile,'-j2']));
 const result=await new Promise((resolve,reject)=>{
  const process=spawn('ninja',['-f',ninjaFile,'-j2'],{cwd:external});let stdout='',stderr='';
  process.stdout.on('data',data=>stdout+=data);process.stderr.on('data',data=>stderr+=data);
  process.on('error',reject);process.on('close',code=>resolve({code,stdout,stderr}));
 });
 successful(result);assert.equal(await fs.readFile(path.join(dir,'build/pair/base/out'),'utf8'),'ok');await assert.rejects(fs.access(path.join(dir,'events')));
});

test('SIGINT of an active build yields a cancelled BuildResult and stops its writer',async()=>{
 const dir=await fixture(`export default ({target})=>target('slow',{outputs:['build/slow'],rules:[{outputs:['build/slow'],command:[process.execPath,'-e',"require('fs').writeFileSync('writer.pid',String(process.pid));setTimeout(()=>require('fs').writeFileSync('build/slow','late'),10000)"]}]});`);
 let child;
 const completion=run(dir,['build','slow','--json','-j2'],{child:process=>{child=process}});
 let writerPID;
 for(let i=0;i<250;i++) {try {writerPID=Number(await fs.readFile(path.join(dir,'writer.pid'),'utf8'));break}catch{await new Promise(resolve=>setTimeout(resolve,20))}}
 assert.ok(writerPID,'build writer did not start');child.kill('SIGINT');
 const result=await completion;assert.equal(result.code,130,JSON.stringify(result));
 const request=JSON.parse(result.stdout);assert.equal(request.status,'cancelled');assert.equal(request.instances[0].lifecycle,'not-started');assert.deepEqual(request.instances[0].artifacts,{});
 assert.throws(()=>process.kill(writerPID,0),error=>error.code==='ESRCH');await assert.rejects(fs.access(path.join(dir,'build/slow')));
});

test('Hook managed graphs reuse the project lock without recursive lifecycle or active-edge recovery',async()=>{
 const dir=await fixture(`import fs from 'node:fs';
 const generate=(ctx,file)=>ctx.managed([{outputs:['build/'+file],command:[process.execPath,'-e',"require('fs').mkdirSync('build',{recursive:true});require('fs').writeFileSync('build/"+file+"','ok')"]}],{jobs:2,owner:'helper-'+file});
 export const beforeBuild=ctx=>generate(ctx,'seed');
 export default ({target})=>{
  target('one',{outputs:['build/one'],rules:[{inputs:['build/seed'],outputs:['build/one'],command:['cp','build/seed','build/one']}],after:ctx=>generate(ctx,'annotation')});
  target('slow',{outputs:['build/slow'],rules:[{outputs:['build/slow'],command:[process.execPath,'-e',"setTimeout(()=>require('fs').writeFileSync('build/slow','safe'),150)"]}]});
 };`);
 const result=successful(await run(dir,['build','--json','-j2']));assert.equal(JSON.parse(result.stdout).status,'success');
 assert.equal(await fs.readFile(path.join(dir,'build/one'),'utf8'),'ok');assert.equal(await fs.readFile(path.join(dir,'build/annotation'),'utf8'),'ok');assert.equal(await fs.readFile(path.join(dir,'build/slow'),'utf8'),'safe');
});

test('unconfirmed outputs are recovered before the next beforeBuild scan',async()=>{
 const dir=await fixture(`import fs from 'node:fs';
 export const beforeBuild=ctx=>{if(fs.existsSync(ctx.paths.projectDir+'/build/a'))throw new Error('stale output reached beforeBuild')};
 export default ({target})=>target('pair',{outputs:['build/a','build/b'],rules:[{outputs:['build/a','build/b'],command:[process.execPath,'-e',"require('fs').mkdirSync('build',{recursive:true});require('fs').writeFileSync('build/a','ok');"+(fs.existsSync(new URL('./omit',import.meta.url))?'':"require('fs').writeFileSync('build/b','ok')")]}]});`);
 await fs.writeFile(path.join(dir,'omit'),'');
 const first=await run(dir,['build','--json','-j2']);assert.equal(first.code,1,JSON.stringify(first));assert.equal(await fs.readFile(path.join(dir,'build/a'),'utf8'),'ok');
 await fs.rm(path.join(dir,'omit'));
 const second=successful(await run(dir,['build','--json','-j2']));assert.equal(JSON.parse(second.stdout).status,'success');assert.equal(await fs.readFile(path.join(dir,'build/b'),'utf8'),'ok');
});

test('plan validates missing inputs without preparing them; build prepares before resolve',async()=>{
 const dir=await fixture(`import fs from 'node:fs';export const beforeBuild=ctx=>fs.writeFileSync(ctx.paths.projectDir+'/source','ready');export default ({target})=>target('one',{outputs:['build/one'],rules:[{inputs:['source'],outputs:['build/one'],command:['cp','source','build/one']}]});`);
 const query=await run(dir,['build','one','--plan','--json','-j2']);assert.equal(query.code,1);assert.match(query.stderr,/Missing regular input.*source/);assert.equal(JSON.parse(query.stdout).status,'failed');
 await assert.rejects(fs.access(path.join(dir,'source')));await assert.rejects(fs.access(path.join(dir,'build')));await assert.rejects(fs.access(path.join(dir,'.jmake-lock')));
 successful(await run(dir,['build','one','--json','-j2']));assert.equal(await fs.readFile(path.join(dir,'build/one'),'utf8'),'ready');
});
