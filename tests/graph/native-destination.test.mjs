import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {prepareGraph,recoverGraph} from '../../dist/core/graph.js';
const runner=path.resolve(import.meta.dirname,'../../dist/jmake-runner');
async function fixture(t,preserve=false,depfile=false){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-native-dest-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 await fs.mkdir(root+'/outside');await fs.writeFile(root+'/outside/b','outside');await fs.writeFile(root+'/input','payload');
 await fs.writeFile(root+'/writer.mjs',`import fs from 'node:fs';fs.writeFileSync('started','yes');fs.writeFileSync('build/a','new-a');fs.writeFileSync('build/b','new-b');${depfile?"fs.writeFileSync('build/edge.d','build/a: input\\n');":''}`);
 const rule={inputs:['input'],outputs:['build/a','build/b'],command:[process.execPath,root+'/writer.mjs'],preserveOnFailure:preserve,...depfile?{depfile:'build/edge.d'}:{}};
 const graph=await prepareGraph({projectDir:root,buildRoot:root+'/build',rules:[rule],outputs:rule.outputs,instances:[]});
 const edge=graph.edges[0];const args=['--edge',graph.stateDir,edge.spec,edge.id];
 const run=(env=process.env)=>spawnSync(runner,args,{cwd:root,env,encoding:'utf8'});
 assert.equal(run().status,0);await fs.rm(root+'/started');
 return {root,graph,edge,run};
}
for(const preserve of [false,true])test(`native rejects a late redirected leaf before the whole writer (${preserve?'preserve':'discard'})`,async t=>{
 const {root,graph,edge,run}=await fixture(t,preserve);await fs.rm(root+'/build/b');await fs.symlink(root+'/outside/b',root+'/build/b');
 const result=run();assert.equal(result.status,65,result.stderr);assert.match(result.stderr,/unsafe output destination/);
 assert.equal(await fs.readFile(root+'/outside/b','utf8'),'outside');assert.equal(await fs.readFile(root+'/build/a','utf8'),'new-a');
 await assert.rejects(fs.access(root+'/started'));await assert.rejects(fs.access(graph.stateDir+'/confirmed/'+edge.id));
 assert.deepEqual(await fs.readdir(graph.stateDir+'/pending'),[edge.id]);
 await fs.rm(root+'/build/b');await fs.writeFile(root+'/build/b','restored');await recoverGraph(root,'build');assert.equal(run().status,0);assert.equal(await fs.readFile(root+'/started','utf8'),'yes');
});
test('native rejects a late depfile symlink without running or changing the output group',async t=>{
 const {root,run}=await fixture(t,false,true);await fs.rm(root+'/build/edge.d');await fs.symlink(root+'/outside/b',root+'/build/edge.d');
 const result=run();assert.equal(result.status,65);assert.match(result.stderr,/unsafe depfile destination/);await assert.rejects(fs.access(root+'/started'));assert.equal(await fs.readFile(root+'/outside/b','utf8'),'outside');
});
test('native rejects a redirected parent and does not certify an aliased no-op output',async t=>{
 const {root,graph,run}=await fixture(t);await fs.writeFile(root+'/outside/a','outside-a');await fs.rename(root+'/build',root+'/original-build');await fs.symlink(root+'/outside',root+'/build');
 // A stamp is the no-op confirmation path and must check parents as well as leaf.
 const result=spawnSync(runner,['--stamp',root+'/marker',root+'/build/a'],{encoding:'utf8'});assert.equal(result.status,65);await assert.rejects(fs.access(root+'/marker'));assert.equal(await fs.readFile(root+'/outside/a','utf8'),'outside-a');
 await fs.rm(root+'/build');await fs.rename(root+'/original-build',root+'/build');assert.equal(run().status,0);
});
test('native stamp never follows a redirected marker parent',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-native-stamp-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));await fs.mkdir(root+'/outside');await fs.writeFile(root+'/out','regular');await fs.symlink(root+'/outside',root+'/alias');
 const result=spawnSync(runner,['--stamp',root+'/alias/marker',root+'/out'],{encoding:'utf8'});assert.equal(result.status,65);await assert.rejects(fs.access(root+'/outside/marker'));
});

test('native rechecks the whole preserved group after depfile preparation and recovers a refused writer',async t=>{
 const {root,graph,edge,run}=await fixture(t,true,true);
 const shim=root+'/redirect.c',lib=root+'/redirect.so';
 await fs.writeFile(shim,`#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
int unlink(const char *p) {
 int (*next)(const char*)=dlsym(RTLD_NEXT,"unlink");
 const char *trigger=getenv("JMAKE_DEST_TRIGGER"),*leaf=getenv("JMAKE_DEST_LEAF"),*dest=getenv("JMAKE_DEST_OUTSIDE");
 if(trigger&&leaf&&dest&&!strcmp(p,trigger)) {unsetenv("JMAKE_DEST_TRIGGER");if(next(leaf)||symlink(dest,leaf))return -1;}
 return next(p);
}
`);
 const built=spawnSync('cc',['-shared','-fPIC','-Wall','-Wextra','-Werror',shim,'-ldl','-o',lib],{encoding:'utf8'});assert.equal(built.status,0,built.stderr);
 const result=run({...process.env,LD_PRELOAD:lib,JMAKE_DEST_TRIGGER:root+'/build/edge.d',JMAKE_DEST_LEAF:root+'/build/b',JMAKE_DEST_OUTSIDE:root+'/outside/b'});
 assert.equal(result.status,65,result.stderr);assert.match(result.stderr,/unsafe output destination/);
 await assert.rejects(fs.access(root+'/started'));assert.equal(await fs.readFile(root+'/outside/b','utf8'),'outside');
 assert.equal(await fs.readFile(root+'/build/a','utf8'),'new-a');assert.deepEqual(await fs.readdir(graph.stateDir+'/pending'),[edge.id]);
 await fs.rm(root+'/build/b');await recoverGraph(root,'build');assert.equal(await fs.readFile(root+'/build/b','utf8'),'new-b');
 assert.equal(run().status,0);assert.equal(await fs.readFile(root+'/started','utf8'),'yes');
});
