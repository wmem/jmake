import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
const cli=path.resolve(import.meta.dirname,'../../bin/jmake.mjs');
for(const header of ["header '$ 空格.h",'header\\name.h','header\\\\name.h','header\\ space.h','header\\#hash.h','header:colon.h','header\\$value.h','header\\\\ space.h']){
 test('原生GCC依赖流首编/no-op/改头：'+JSON.stringify(header),async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'jmake-native-deps-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const put=value=>fs.writeFile(path.join(root,header),'#define VALUE '+value+'\n');await put(1);
  await fs.writeFile(path.join(root,'source file.c'),'#include "'+header+'"\n#include <stdio.h>\nint main(){printf("%d\\n",VALUE);return 0;}\n');
  await fs.writeFile(path.join(root,'jmake.js'),`export default ({rule,target})=>{rule({inputs:['source file.c'],outputs:['build/main'],depfile:'build/main.d',command:['gcc','-MMD','-MP','-MF','build/main.d','source file.c','-o','build/main']});target('x',{outputs:['build/main'],artifacts:{primary:'build/main'}})}`);
  const run=()=>{const r=spawnSync(process.execPath,[cli,'-P',root,'build','x','-j','2'],{encoding:'utf8'});assert.equal(r.status,0,r.stdout+r.stderr)};
  run();const output=path.join(root,'build/main'),before=(await fs.stat(output,{bigint:true})).mtimeNs;assert.equal(spawnSync(output,{encoding:'utf8'}).stdout,'1\n');
  run();assert.equal((await fs.stat(output,{bigint:true})).mtimeNs,before);
  await delay(5);await put(2);run();assert.notEqual((await fs.stat(output,{bigint:true})).mtimeNs,before);assert.equal(spawnSync(output,{encoding:'utf8'}).stdout,'2\n');
 });
}
