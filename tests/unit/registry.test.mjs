import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Registry} from '../../dist/core/registry.js';
test('双 Profile、显式基础与菱形按实例去重，resolve 读取依赖产物',async()=>{
 const seen=[];
 const r=new Registry('/tmp/jmake-registry',{default({target}){
 target('dep',{profiles:{base:{}},defaultProfile:'base',outputs:['build/lib'],artifacts:{lib:'build/lib'}});
 target('a',{deps:['dep'],resolve(ctx){seen.push(ctx.target('dep').profile);return {outputs:['build/a']}}});
 target('b',{deps:['dep'],outputs:['build/b']});
 target('app',{deps:['a','b','dep:'],profiles:{debug:{outputs:['build/debug']}},outputs:['build/app']});
 }},async()=>{});
 await r.configure();const instances=await r.select(['app','app:debug']);
 assert.deepEqual(instances.map(i=>i.key),['dep:base','a:','b:','dep:','app:','app:debug']);
 const plan=await r.resolve(instances);assert.deepEqual(seen,['base']);assert.equal(plan.instances.length,6);
 assert.equal(r.get('app:debug').outputs[0],'/tmp/jmake-registry/build/debug');
});
test('声明冲突、引用与环有诊断',async()=>{
 const r=new Registry('/tmp/jmake-registry',{default({target}){target('a',{deps:['b'],outputs:[]});target('b',{deps:['a'],outputs:[]})}},async()=>{});
 await r.configure();await assert.rejects(r.select(['a']),/环/);await assert.rejects(r.select(['a:no']),/Profile/);
 const c=new Registry('/tmp/jmake-registry',{default({task}){task('build',()=>{})}},async()=>{});await assert.rejects(c.configure(),/冲突/);
});
test('选择不扫描，resolve 每请求重跑',async()=>{
 let calls=0;const r=new Registry('/tmp/jmake-registry',{default({target}){target('x',{resolve(){calls++;return {outputs:[]}}})}},async()=>{});
 await r.configure();const a=await r.select();assert.equal(calls,0);assert.throws(()=>r.get('x'),/尚未解析/);await r.resolve(a);await r.resolve(await r.select());assert.equal(calls,2);
});

test('resolve 不可消费未声明依赖的旁支，factory 不能绕过约束',async()=>{
 for(const withFactory of [false,true]){
 const r=new Registry('/tmp/jmake-registry',{default({target}){target('other',{outputs:['build/other'],artifacts:{primary:'build/other'}});target('consumer',{resolve(ctx){ctx.target('other');return {outputs:[]}}})}},async()=>{});
 await r.configure();if(withFactory)r.contextFactory=()=>({target:ref=>r.get(ref)});
 await assert.rejects(r.resolve(await r.select(['other','consumer'])),/未声明实例依赖/);
 }
});
