import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {evaluateDetailed,evaluate} from '../../dist/modules/dtc/data.js';
import {render} from '../../dist/modules/dtc/template.js';
async function fixture(t,files){const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-dtc-data-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));for(const [p,value] of Object.entries(files)){await fs.mkdir(path.dirname(path.join(root,p)),{recursive:true});await fs.writeFile(path.join(root,p),value)}return root}
test('DTC同步include调用者/模块只执行一次/default显式合并/活动引用/隔离',async t=>{
 const root=await fixture(t,{'root.mjs':`import {run} from './nested/helper.mjs';import './pure.mjs';run();dtc_include('./nested/child.mjs');const live=dtc_get('chip');dtc_update('chip.clock',48);export default {seen:live.clock,board:{enable:true}}`,
 'nested/helper.mjs':`export function run(){dtc_include('./child.mjs')}`,'nested/child.mjs':`dtc_get_root().runs=(dtc_get_root().runs??0)+1;export default {chip:{clock:24}}`,'pure.mjs':`export default {notMerged:true}`});
 const config={data:'root.mjs',metadata:false};const value=await evaluateDetailed(config,{projectDir:root});assert.deepEqual(value.tree,{runs:1,chip:{clock:48},seen:48,board:{enable:true}});assert.equal(value.files.length,4);assert.equal(globalThis.dtc_include,undefined);
 await fs.writeFile(path.join(root,'nested/child.mjs'),`export default {chip:{clock:2}}`);assert.equal((await evaluate(config,{projectDir:root})).chip.clock,48);
});
test('DTC import-only、类型/循环、跨依赖TLA、不可传递字段明确诊断',async t=>{
 const root=await fixture(t,{'root.mjs':`import './child.mjs'; const n=dtc_get_root().runs; dtc_include('./child.mjs');export default {early:n}`,'child.mjs':`dtc_get_root().runs=1;export default {merged:true}`,
 'a.mjs':`dtc_include('./b.mjs')`,'b.mjs':`dtc_include('./a.mjs')`,'bad.mjs':`dtc_update_root({a:{n:1}});export default {a:2}`,'await.mjs':`await Promise.resolve();export default {}`,'transitive.mjs':`import './await.mjs';export default {}`,'function.mjs':`export default {bad:{f(){}}}`});
 assert.deepEqual(await evaluate({data:'root.mjs',metadata:false},{projectDir:root}),{runs:1,merged:true,early:1});
 await assert.rejects(evaluate('a.mjs',{projectDir:root}),/cycle.*a\.mjs.*b\.mjs/s);await assert.rejects(evaluate('bad.mjs',{projectDir:root}),/a/);await assert.rejects(evaluate('transitive.mjs',{projectDir:root}),/top-level await/);await assert.rejects(evaluate('function.mjs',{projectDir:root}),/root.bad.f/);
});
test('DTC四标签/跨块JS/escape/raw/独占行/CRLF/Unicode/转义opener',()=>{
 const source='头\r\n  {# comment #}\r\n{% for(const v of items){ %}\r\n{{ v }}:{* v *}\r\n{% } %}\r\n\\{{ literal }}';
 assert.equal(render(source,{items:['<&/']},{}),'头\r\n&lt;&amp;&#47;:<&/\r\n{{ literal }}');
 assert.equal(render('{{ value }}',{value:'<a>'},{escape:false}),'<a>');assert.equal(render('{% echo("a",2); %}',{}),'a2');
});
test('DTC模板错误保留源文件行和节点',()=>{
 assert.throws(()=>render('first\n{{ bad.value }}',{}, {filename:'/tmp/test.tpl',nodePath:'root.board'}),/test\.tpl:2.*root.board/);
 assert.throws(()=>render('a\n{% for( %}',{},{filename:'compile.tpl'}),/compile\.tpl:2/);
});
test('DTC原数据操作：数组覆盖/零索引/null/缺路径/嵌套replace与remove/非对象update',async t=>{
 const root=await fixture(t,{'root.mjs':`dtc_update_root({chip:{items:[1,2],n:1,nil:null,old:true}});const live=dtc_get('chip');dtc_update('chip',{items:[3]});dtc_update('chip.n',2);dtc_update('chip.nil',null);dtc_remove('chip.old');dtc_remove('missing.path');dtc_replace('board.clock',48);export default {seen:[live.n,dtc_get('chip.items.0'),dtc_get('board.clock')]}`,'missing.mjs':`dtc_update('never',1)`,'array.mjs':`dtc_update_root({a:[1]});dtc_get('a.no')`});
 assert.deepEqual(await evaluate({data:'root.mjs',metadata:false},{projectDir:root}),{chip:{items:[3],n:2,nil:null},board:{clock:48},seen:[2,3,48]});
 await assert.rejects(evaluate('missing.mjs',{projectDir:root}),/does not exist/);await assert.rejects(evaluate('array.mjs',{projectDir:root}),/non-numeric/);
});

test('DTC include把普通#/%文件名按路径解释，显式file URL正常解码',async t=>{
 const root=await fixture(t,{'root.mjs':`dtc_include('./child # %25.mjs');dtc_include(new URL('./other%23.mjs',import.meta.url).href);export default {seen:dtc_get('child.n')}`,'child # %25.mjs':`export default {child:{n:5}}`,'other#.mjs':`export default {url:true}`});
 assert.deepEqual(await evaluate({data:'root.mjs',metadata:false},{projectDir:root}),{child:{n:5},url:true,seen:5});
});
