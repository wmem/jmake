import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {withProjectLock,runLockedCommand} from '../../dist/core/lock.js';
const cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
async function fixture(t){const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-output-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));await fs.writeFile(path.join(root,'package.json'),'{"type":"module"}');return root;}
test('构建输出回调接管 Ninja、Hook 和嵌套 managed，显式 pipe 保持私有，JSON 无泄漏',async t=>{
 const root=await fixture(t),script=String.raw`import fs from 'node:fs';
 export const beforeBuild=async ctx=>{ctx.log('HOOK_LOG');await ctx.exec(process.execPath,['-e',"process.stdout.write('HOOK_OUT\\n');process.stderr.write('HOOK_ERR\\n')"]);const r=await ctx.exec(process.execPath,['-p',"'PRIVATE_PIPE'"],{stdio:'pipe'});if(r.stdout.trim()!=='PRIVATE_PIPE')throw Error('pipe 失效')};
 export default({target,task})=>{target('one',{outputs:['build/one'],rules:[{outputs:['build/one'],command:[process.execPath,'-e',"process.stdout.write('BUILD_中文\\n');require('fs').writeFileSync('build/one','ok')"]}],after:ctx=>ctx.managed([{outputs:['build/nested'],command:[process.execPath,'-e',"process.stderr.write('NESTED_LOG\\n');require('fs').writeFileSync('build/nested','ok')"]}],{owner:'nested'})});
 task('collect',{async run(ctx){const logs=[];const result=await ctx.build(['one'],{onOutput:(channel,text)=>logs.push({channel,text})});return {status:result.status,logs}}});};`;
 await fs.writeFile(path.join(root,'jmake.js'),script);
 const result=spawnSync(process.execPath,[cli,'-P',root,'collect','--json'],{encoding:'utf8'});assert.equal(result.status,0,result.stdout+result.stderr);
 const output=JSON.parse(result.stdout),text=output.logs.map(row=>row.text).join('');assert.equal(output.status,'success');for(const marker of ['HOOK_LOG','HOOK_OUT','HOOK_ERR','BUILD_中文','NESTED_LOG'])assert.ok(text.includes(marker),text);assert.doesNotMatch(text,/PRIVATE_PIPE/);assert.doesNotMatch(result.stderr,/HOOK_|BUILD_|NESTED_/);
});
test('同一个锁内连续请求输出隔离，UTF8 分块完整，完成前收尽最后输出',async t=>{
 const root=await fixture(t),collected=[];
 await withProjectLock(root,async()=>{for(const name of ['FIRST','SECOND']){
  const chunks={stdout:'',stderr:''};const code=await runLockedCommand([process.execPath,'-e',`const fs=require('fs');fs.writeSync(1,Buffer.alloc(65535,65));const text=Buffer.from('中文');fs.writeSync(1,text.subarray(0,1));setTimeout(()=>{fs.writeSync(1,text.subarray(1));fs.writeSync(2,'${name}_END');},25);`],undefined,(channel,text)=>chunks[channel]+=text);
  assert.equal(code,0);assert.equal(chunks.stdout,'A'.repeat(65535)+'中文');assert.equal(chunks.stderr,name+'_END');collected.push(chunks);
 }});assert.doesNotMatch(collected[1].stdout+collected[1].stderr,/FIRST|�/);
});
test('输出接管下取消仍回收写入者，回调失败也结束请求并释放锁',async t=>{
 const root=await fixture(t),controller=new AbortController();let text='';
 const code=await withProjectLock(root,()=>runLockedCommand([process.execPath,'-e',`require('fs').writeFileSync(${JSON.stringify(path.join(root,'pid'))},String(process.pid));process.stdout.write('STARTED');setTimeout(()=>{},30000);`],controller.signal,(_channel,value)=>{text+=value;if(text.includes('STARTED'))controller.abort();}),controller.signal);
 assert.equal(code,130);assert.match(text,/STARTED/);const pid=Number(await fs.readFile(path.join(root,'pid'),'utf8'));assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
 await assert.rejects(withProjectLock(root,()=>runLockedCommand([process.execPath,'-e',"process.stdout.write('callback');setTimeout(()=>{},30000)"],undefined,()=>{throw Error('日志写入失败')})),/日志写入失败/);
 assert.equal(await withProjectLock(root,()=>runLockedCommand([process.execPath,'-e','process.exit(0)'])),0);
});


test('文件图输出回调异常不会挂起构建或签发成功角色',async t=>{
 const root=await fixture(t);await fs.writeFile(path.join(root,'jmake.js'),`export default({target,task})=>{target('one',{outputs:['build/one'],rules:[{outputs:['build/one'],command:[process.execPath,'-e',"require('fs').writeFileSync('build/one','ok')"]}]});task('broken',ctx=>ctx.build(['one'],{onOutput(){throw Error('OUTPUT_SINK_FAILURE')}}));};`);
 const result=spawnSync(process.execPath,[cli,'-P',root,'broken','--json'],{encoding:'utf8',timeout:10000});assert.equal(result.status,1,result.stdout+result.stderr);assert.match(result.stderr,/OUTPUT_SINK_FAILURE/);assert.equal(JSON.parse(result.stdout).status,'failed');
 const recovered=spawnSync(process.execPath,[cli,'-P',root,'build','one','--json'],{encoding:'utf8',timeout:10000});assert.equal(recovered.status,0,recovered.stdout+recovered.stderr);
});
