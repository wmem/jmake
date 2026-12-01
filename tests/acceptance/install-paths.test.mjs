import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
const cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
for(const kind of ['root','lock'])test('安装拒绝重定向受管'+kind+'且保留外部文件',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-install-path-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const project=path.join(dir,'project'),outside=path.join(dir,'outside');await fs.mkdir(project);await fs.mkdir(outside);await fs.writeFile(path.join(project,'jmake.js'),'export const install={}');await fs.writeFile(path.join(outside,'package.json'),'KEEP');
 if(kind==='root'){await fs.mkdir(path.join(project,'.jmake'));await fs.symlink(outside,path.join(project,'.jmake/modules'))}else{await fs.mkdir(path.join(project,'.jmake/modules'),{recursive:true});await fs.symlink(path.join(outside,'package.json'),path.join(project,'.jmake/modules/package-lock.json'))}
 const result=spawnSync(process.execPath,[cli,'-P',project,'install','--json'],{encoding:'utf8'});assert.notEqual(result.status,0);assert.match(result.stderr,/符号链接/);assert.equal(JSON.parse(result.stdout).status,'failed');assert.equal(await fs.readFile(path.join(outside,'package.json'),'utf8'),'KEEP');
});
