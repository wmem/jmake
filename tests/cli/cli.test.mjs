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
 }
 assert.match((await run(dir,['build','--plan','--show','--json','-j2'])).stderr,/mutually exclusive/);
 const where=JSON.parse(successful(await run(dir,['where','--json'])).stdout);
 // A Task declares --json only when it wishes to consume it; here it is passed as a command output mode.
 assert.equal(where.project,dir);assert.equal(where.cwd,root);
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
