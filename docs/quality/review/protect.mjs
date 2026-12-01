// Read-only guard for the documentation task. Does not rebuild or unpack release.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=path.resolve(process.argv[2]);let source=path.join(root,'.cache/docs-quality/baseline.json'),text;
try{text=await fs.readFile(source,'utf8')}catch(error){if(error.code!=='ENOENT')throw error;source=path.join(import.meta.dirname,'baseline-protection.json');text=await fs.readFile(source,'utf8')}
const baseline=JSON.parse(text);
const result={root,baselineSource:source,createdAt:new Date().toISOString(),scope:'Existing sealed release and implementation files must remain byte-identical',checked:{},errors:[]};
for(const group of ['release','protected']){
 result.checked[group]=0;
 for(const [file,wanted] of Object.entries(baseline[group])){
  try{const actual=createHash('sha256').update(await fs.readFile(path.join(root,file))).digest('hex');assert.equal(actual,wanted,file);result.checked[group]++;}catch(error){result.errors.push({file,error:error.message});}
 }
}
result.status=result.errors.length?'FAIL':'PASS';
await fs.writeFile(path.join(import.meta.dirname,process.argv[3]??'protected-current.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));if(result.errors.length)process.exitCode=1;
