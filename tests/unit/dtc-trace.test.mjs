import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

test('optional DTC traces preserve fresh workers, read-only preparation, bytes and errors',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-dtc-trace-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const trace=path.join(root,'trace.jsonl'),data=pathToFileURL(path.resolve('dist/modules/dtc/data.js')).href,generator=pathToFileURL(path.resolve('dist/modules/dtc/generator.js')).href;
 await fs.writeFile(path.join(root,'root.mjs'),`dtc_include('./child.mjs');export default {enable:true,match:'*.tpl'}`);
 await fs.writeFile(path.join(root,'value.tpl'),'头\n{# hidden #}\n{% for(const n of [value]){ %}\n{{ n }}:{* n *}\n{% } %}\n');
 await fs.writeFile(path.join(root,'wrapper'),'before\n{{.}}\nafter\n');
 await fs.writeFile(path.join(root,'bad.mjs'),'export default {bad(){}}');
 const script=`import fs from 'node:fs/promises';import {evaluateDetailed} from ${JSON.stringify(data)};import {prepareGeneration,publishGeneration} from ${JSON.stringify(generator)};
 const projectDir=${JSON.stringify(root)},options={projectDir},config={data:'root.mjs',metadata:false,tpl:[{files:['*.tpl'],out:'out/value.h',input_template:'wrapper'}]};
 await fs.rm(projectDir+'/out',{recursive:true,force:true});
 await fs.writeFile(projectDir+'/child.mjs','export default {value:1}');
 const first=await evaluateDetailed(config,options);
 await fs.writeFile(projectDir+'/child.mjs','export default {value:2}');
 const second=await evaluateDetailed(config,options);
 const generation=await prepareGeneration(config,options);
 const readOnly=await fs.stat(projectDir+'/out').then(()=>false,e=>e.code==='ENOENT');
 await publishGeneration(generation);const before=(await fs.stat(projectDir+'/out/value.h')).mtimeMs;await publishGeneration(generation);
 let error;try{await evaluateDetailed('bad.mjs',options)}catch(e){error=e.message}
 console.log(JSON.stringify({first,second,readOnly,content:await fs.readFile(projectDir+'/out/value.h','utf8'),unchanged:before===(await fs.stat(projectDir+'/out/value.h')).mtimeMs,error}));`;
 const runner=path.join(root,'runner.mjs');await fs.writeFile(runner,script);
 const run=enabled=>{const env={...process.env};delete env.JMAKE_TRACE_FILE;if(enabled)env.JMAKE_TRACE_FILE=trace;const result=spawnSync(process.execPath,[runner],{env,encoding:'utf8'});assert.equal(result.status,0,result.stderr);assert.equal(result.stderr,'');return JSON.parse(result.stdout)};
 const quiet=run(false);assert.equal(await fs.stat(trace).then(()=>true,()=>false),false);
 const observed=run(true);assert.deepEqual(observed,quiet);assert.equal(observed.first.tree.value,1);assert.equal(observed.second.tree.value,2);assert.equal(observed.readOnly,true);assert.equal(observed.unchanged,true);assert.match(observed.content,/2:2/);assert.match(observed.error,/非可序列化/);
 const records=(await fs.readFile(trace,'utf8')).trim().split('\n').map(JSON.parse);
 const workers=records.filter(record=>record.threadId!==0);assert.equal(workers.length,4,'each terminated worker flushed its own success/error record');
 for(const record of workers){assert.equal(record.spans['dtc.worker.execute'].calls,1);assert.ok(record.spans['dtc.worker.include'].calls>=1)}
 const main=records.find(record=>record.threadId===0);assert.equal(main.counts['dtc.worker.created'],4);assert.equal(main.spans['dtc.evaluateDetailed'].calls,4);assert.equal(main.spans['dtc.template.compile'].calls,1);assert.equal(main.spans['dtc.template.render'].calls,1);assert.equal(main.counts['dtc.outputs.written'],1);assert.equal(main.counts['dtc.outputs.unchanged'],1);
 // Diagnostics must not turn an otherwise successful generation into an error.
 const unavailable=spawnSync(process.execPath,[runner],{env:{...process.env,JMAKE_TRACE_FILE:path.join(root,'missing','trace')},encoding:'utf8'});assert.equal(unavailable.status,0,unavailable.stderr);assert.deepEqual(JSON.parse(unavailable.stdout),quiet);
});
