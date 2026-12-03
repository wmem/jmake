import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';
const [mode,...args]=process.argv.slice(2);
if(mode==='write') {
 const files:Record<string,string>=JSON.parse(Buffer.from(args.join(''),'base64').toString());
 for(const [file,content] of Object.entries(files)) {
  let old;try {old=await fs.readFile(file,'utf8')}catch{}
  if(old===content)continue;
  await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,content);
 }
} else if(mode==='archive') {
 const [encoded,output,...objects]=args;
 const [ar,...fixed]:string[]=JSON.parse(encoded);
 // The graph records output pending before this process starts. A fresh archive
 // cannot retain removed source members, and has no unowned temporary output.
 await fs.rm(output,{force:true});
 const code=await new Promise<number>((resolve,reject)=>{const child=spawn(ar,[...fixed,'rcs',output,...objects],{stdio:'inherit'});child.once('error',reject);child.once('close',code=>resolve(code??1))});
 process.exitCode=code;
} else throw new Error(`Unknown C helper mode ${mode}`);
