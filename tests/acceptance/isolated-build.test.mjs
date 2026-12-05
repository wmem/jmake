import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
const cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
async function fixture(t,source){const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-isolated-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));await fs.writeFile(root+'/jmake.js',source);return root;}
async function command(root,args){return new Promise((resolve,reject)=>{const child=spawn(process.execPath,[cli,'-P',root,...args]);let stdout='',stderr='';child.stdout.on('data',v=>stdout+=v);child.stderr.on('data',v=>stderr+=v);child.on('error',reject);child.on('close',code=>resolve({code,stdout,stderr}));});}

test('隔离构建根并行执行真实文件图，请求/参数/日志独立，一个失败不影响其他请求',{timeout:15000},async t=>{
 const root=await fixture(t,String.raw`import fs from 'node:fs/promises';
 export const beforeBuild=ctx=>fs.appendFile(ctx.paths.projectDir+'/hooks',ctx.parameters.marker+':before\n');
 export const afterBuild=ctx=>fs.appendFile(ctx.paths.projectDir+'/hooks',ctx.parameters.marker+':after\n');
 export default({task})=>task('parallel',async ctx=>{
  const logs={a:'',b:''};
  const build=async(name,fail)=>{const isolated=ctx.isolateBuild(name),output=isolated.paths.buildRoot+'/out';
   const script="const fs=require('fs');const p=process.argv[1],name=process.argv[2];fs.writeFileSync(name+'.started','');const other=name==='a'?'b':'a';let tries=0;const tick=()=>{if(!fs.existsSync(other+'.started')){if(tries++>300)process.exit(4);setTimeout(tick,5);return;}console.log(name+'_LOG');if(process.argv[3]==='fail')process.exit(7);fs.writeFileSync(p,name);};tick();";
   try{return await isolated.buildTransient({generated:{outputs:[output],artifacts:{primary:output},metadata:{identity:name},rules:[{outputs:[output],command:[process.execPath,'-e',script,output,name,fail?'fail':'pass']}] }},undefined,{parameters:{marker:name},onOutput:(_channel,text)=>logs[name]+=text});}catch(error){return error.result;}
  };const [a,b]=await Promise.all([build('a',false),build('b',true)]);return {a,b,logs};
 });`);
 const result=await command(root,['parallel','--json']);assert.equal(result.code,0,result.stdout+result.stderr);const {a,b,logs}=JSON.parse(result.stdout);
 assert.equal(a.status,'success');assert.equal(b.status,'failed');assert.notEqual(a.requestId,b.requestId);assert.notEqual(a.buildRoot,b.buildRoot);assert.match(a.instances[0].artifacts.primary,/\.jmake\/isolated\/a\/out$/);assert.deepEqual(b.instances[0].artifacts,{});
 assert.match(logs.a,/a_LOG/);assert.doesNotMatch(logs.a,/b_LOG/);assert.match(logs.b,/b_LOG/);assert.doesNotMatch(logs.b,/a_LOG/);
 const hooks=await fs.readFile(root+'/hooks','utf8');assert.match(hooks,/a:after/);assert.doesNotMatch(hooks,/b:after/);
 const clean=await command(root,['clean','--all','--json']);assert.equal(clean.code,0,clean.stderr);await assert.rejects(fs.access(a.instances[0].artifacts.primary));
});

test('同名隔离上下文互斥',{timeout:15000},async t=>{
 const root=await fixture(t,String.raw`export default({task})=>task('serialize',async ctx=>{
  const make=async marker=>{const scope=ctx.isolateBuild('shared'),out=scope.paths.buildRoot+'/out';return scope.buildTransient({one:{outputs:[out],rules:[{outputs:[out],always:true,command:[process.execPath,'-e',"const fs=require('fs');fs.appendFileSync('trace',process.argv[1]+':start\\n');setTimeout(()=>{fs.appendFileSync('trace',process.argv[1]+':end\\n');fs.writeFileSync(process.argv[2],'ok');},100)",marker,out]}]}})};
  const first=make('a');await new Promise(r=>setTimeout(r,30));const second=make('b');
  await Promise.all([first,second]);return {status:'ok'};
 });`);
 const result=await command(root,['serialize','--json']);assert.equal(result.code,0,result.stdout+result.stderr);
 const trace=(await fs.readFile(root+'/trace','utf8')).trim().split('\n').filter(Boolean);assert.deepEqual(trace,['a:start','a:end','b:start','b:end']);
});

test('普通工程独占操作等待隔离构建和写入者全部结束',{timeout:15000},async t=>{
 const root=await fixture(t,String.raw`import fs from 'node:fs/promises';export default({task})=>{
 task('isolated',ctx=>{const scope=ctx.isolateBuild('guard'),output=scope.paths.buildRoot+'/out';return scope.buildTransient({one:{outputs:[output],rules:[{outputs:[output],command:[process.execPath,'-e',"const fs=require('fs');fs.writeFileSync('started','');const tick=()=>{if(!fs.existsSync('release')){setTimeout(tick,5);return;}fs.writeFileSync(process.argv[1],'ok');fs.writeFileSync('finished','');};tick();",output]}]}})});
 task('exclusive',ctx=>ctx.withProjectLock(async()=>{await fs.access(ctx.paths.projectDir+'/finished');await fs.writeFile(ctx.paths.projectDir+'/exclusive','ok');return {status:'ok'};}));
 };`);
 const running=command(root,['isolated','--json']);
 for(let i=0;i<400;i++){if(await fs.access(root+'/started').then(()=>true,()=>false))break;await new Promise(r=>setTimeout(r,5));}
 await fs.access(root+'/started');const exclusive=command(root,['exclusive','--json']);await new Promise(r=>setTimeout(r,50));await assert.rejects(fs.access(root+'/exclusive'));
 await fs.writeFile(root+'/release','');assert.equal((await running).code,0);const result=await exclusive;assert.equal(result.code,0,result.stdout+result.stderr);await fs.access(root+'/exclusive');
});

test('取消一个隔离请求不终止其他请求，监督进程回收后允许普通工程锁',{timeout:15000},async t=>{
 const root=await fixture(t,String.raw`import fs from 'node:fs/promises';export default({task})=>task('cancel',async ctx=>{
  const controller=new AbortController();const make=async(name,signal)=>{const scope=ctx.isolateBuild(name),output=scope.paths.buildRoot+'/out';try{return await scope.buildTransient({one:{outputs:[output],rules:[{outputs:[output],command:[process.execPath,'-e',"const fs=require('fs');const name=process.argv[1];fs.writeFileSync(name+'.pid',String(process.pid));setTimeout(()=>{fs.writeFileSync(process.argv[2],'ok');},name==='a'?30000:150);",name,output]}]}},undefined,{signal});}catch(e){return e.result;}};
  const a=make('a',controller.signal),b=make('b');for(let i=0;i<500;i++){if(await fs.access(ctx.paths.projectDir+'/a.pid').then(()=>true,()=>false))break;await new Promise(r=>setTimeout(r,5));}
  controller.abort();const result=await Promise.all([a,b]);const pid=Number(await fs.readFile(ctx.paths.projectDir+'/a.pid','utf8'));let dead=false;try{process.kill(pid,0)}catch(e){dead=e.code==='ESRCH'}
  await ctx.withProjectLock(()=>{});return {result,dead};
 });`);
 const result=await command(root,['cancel','--json']);assert.equal(result.code,0,result.stdout+result.stderr);const value=JSON.parse(result.stdout);assert.equal(value.result[0].status,'cancelled');assert.equal(value.result[1].status,'success');assert(value.dead);
});

test('隔离范围拒绝固定外部输出、跨根图写入、工程锁升级及非法名称，失败后普通构建可恢复',{timeout:15000},async t=>{
 const root=await fixture(t,String.raw`export default({task})=>task('limits',async ctx=>{
  const errors=[];for(const name of ['../escape','a/b',''])try{ctx.isolateBuild(name)}catch(e){errors.push(String(e))}
  const isolated=ctx.isolateBuild('safe');try{isolated.isolateBuild('nested')}catch(e){errors.push(String(e))}
  try{await isolated.buildTransient({escape:{outputs:['build/out'],rules:[{outputs:['build/out'],command:['touch','build/out']}]}})}catch(e){errors.push(String(e))}
  try{await isolated.buildTransient({upgrade:{outputs:[],before:c=>c.withProjectLock(()=>{})}})}catch(e){errors.push(String(e))}
  try{await isolated.buildTransient({otherRoot:{outputs:[],before:async c=>{const {recoverGraph}=await import(${JSON.stringify(new URL('../../dist/core/graph.js',import.meta.url).href)});await recoverGraph(c.paths.projectDir,c.paths.projectDir+'/build');}}})}catch(e){errors.push(String(e))}
  const ordinary=await ctx.buildTransient({ok:{outputs:[]}});return {errors,ordinary};
 });`);
 const result=await command(root,['limits','--json']);assert.equal(result.code,0,result.stdout+result.stderr);const value=JSON.parse(result.stdout);
 assert.equal(value.errors.length,7);assert.match(value.errors.join('\n'),/outside managed build root/);assert.match(value.errors.join('\n'),/不能升级/);assert.match(value.errors.join('\n'),/不能访问其他构建根/);assert.equal(value.ordinary.status,'success');
});
