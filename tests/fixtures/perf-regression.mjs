// Explicit, isolated prerequisites for the full P0/P1 Core regression.
// This launcher never builds or packs a plugin from the formal source tree.
import fs from 'node:fs/promises';
import path from 'node:path';
import {release} from 'node:os';
import assert from 'node:assert/strict';
import {spawnSync, spawn} from 'node:child_process';

const root=path.resolve(import.meta.dirname,'../..');
const phase=process.argv[2]??'prepare';
assert.match(phase,/^[a-z0-9-]+$/);
const evidence=path.join(root,'evidence/perf-p0-p1/regression-docs',phase);
await fs.mkdir(evidence,{recursive:true});
const env={...process.env,
 JMAKE_ROOT:root,
 JMAKE_C_EVIDENCE:path.join(evidence,'c'),
 JMAKE_LONG_EVIDENCE_DIR:path.join(evidence,'dtc-long-argv'),
 JMAKE_DTC_INPUT_CLI:path.join(root,'bin/jmake.mjs'),
 JMAKE_LONG_CLI:path.join(root,'bin/jmake.mjs'),
 JMAKE_TEST_HOST_KERNEL_DIR:process.env.JMAKE_TEST_HOST_KERNEL_DIR??path.join('/lib/modules',release(),'build'),
 JMAKE_G2_EVIDENCE:path.join(evidence,'c-spm'),
 JMAKE_G3_EVIDENCE:path.join(evidence,'dtc'),
 JMAKE_LINUX_EVIDENCE:path.join(evidence,'linux'),
 JMAKE_DTC_INPUT_EVIDENCE:path.join(evidence,'dtc-input-evolution'),
};
const checks=[];
function check(program,args){const result=spawnSync(program,args,{cwd:root,env,encoding:'utf8'});checks.push({program,args,code:result.status,stdout:result.stdout,stderr:result.stderr});assert.equal(result.status,0,`${program} ${args.join(' ')}\n${result.stdout}\n${result.stderr}`);return result.stdout.trim();}
await fs.access(path.join(env.JMAKE_TEST_HOST_KERNEL_DIR,'Module.symvers'));
for(const [program,args] of [['ninja',['--version']],['gcc',['--version']],['clang',['--version']],['arm-none-eabi-gcc',['--version']],['xmake',['--version']]])check(program,args);
await fs.writeFile(path.join(evidence,'environment.json'),JSON.stringify({root,phase,node:process.version,coreRef:check('git',['rev-parse','HEAD']),configuration:{requested:'gpt-6.1-sol/high/Fast',actualTier:'unknown'},overrides:Object.fromEntries(Object.entries(env).filter(([k])=>k.startsWith('JMAKE_'))),checks},null,2)+'\n');
if(phase==='prepare'){console.log(`Prerequisites ready: ${evidence}`);process.exit(0);}
async function run(program,args,name){console.log(`Running ${name}`);const out=await fs.open(path.join(evidence,name+'.stdout'),'w'),err=await fs.open(path.join(evidence,name+'.stderr'),'w');const start=new Date().toISOString();const child=spawn(program,args,{cwd:root,env,stdio:['ignore',out.fd,err.fd]});const result=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve({program,args,start,end:new Date().toISOString(),code,signal}));});await out.close();await err.close();await fs.writeFile(path.join(evidence,name+'.json'),JSON.stringify(result,null,2)+'\n');return result;}
assert.equal((await run('npm',['run','build'],'build')).code,0,'Core build failed');
const files=[];for(const dir of ['unit','graph','cli','acceptance'])for(const name of (await fs.readdir(path.join(root,'tests',dir))).sort())if(name.endsWith('.test.mjs'))files.push(`tests/${dir}/${name}`);
const result=await run(process.execPath,['--test','--test-concurrency=1',...files],'tests');
const tap=await fs.readFile(path.join(evidence,'tests.stdout'),'utf8');
const counts={};for(const key of ['tests','pass','fail','cancelled','skipped','todo']){const matches=[...tap.matchAll(new RegExp(`^ℹ ${key} (\\d+)$|^# ${key} (\\d+)$`,'gm'))];assert(matches.length,`missing TAP count ${key}`);counts[key]=Number(matches.at(-1)[1]??matches.at(-1)[2]);}
await fs.writeFile(path.join(evidence,'summary.json'),JSON.stringify({...result,counts,files},null,2)+'\n');
console.log(JSON.stringify({code:result.code,counts,evidence}));
assert.equal(result.code,0);for(const key of ['fail','cancelled','skipped','todo'])assert.equal(counts[key],0,`unexpected ${key}`);assert.equal(counts.pass,counts.tests);
