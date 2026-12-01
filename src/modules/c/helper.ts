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
 const [ar,output,...objects]=args,temp=output+'.new';
 await fs.rm(temp,{force:true});
 const code=await new Promise<number>((resolve,reject)=>{const child=spawn(ar,['rcs',temp,...objects],{stdio:'inherit'});child.once('error',reject);child.once('close',code=>resolve(code??1))});
 if(code!==0)process.exitCode=code;else await fs.rename(temp,output);
} else throw new Error(`Unknown C helper mode ${mode}`);
