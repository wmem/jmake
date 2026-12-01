// Source navigation check only. Main separately validates/render the combined edoc.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const docsRepo=path.resolve(import.meta.dirname,'../../..'),sourceRepo=path.resolve(process.argv[2]??docsRepo);
const list=async directory=>{const files=[];for(const entry of await fs.readdir(directory,{withFileTypes:true})){const file=path.join(directory,entry.name);if(entry.isDirectory())files.push(...await list(file));else if(/\.(md|mdoc)$/.test(file))files.push(file)}return files};
const owned=['README.md','docs/index.mdoc','docs/spec/index.mdoc','docs/plan/index.mdoc','docs/development/index.mdoc',...(await list(path.join(docsRepo,'docs/guide'))).map(file=>path.relative(docsRepo,file)),...(await list(path.join(docsRepo,'docs/plan'))).map(file=>path.relative(docsRepo,file))];
const present=async file=>{try{return(await fs.stat(file)).isFile()}catch{return false}};
const sources=new Map(),results=[];
for(const relative of [...new Set(owned)]){
 const file=path.join(docsRepo,relative),body=(await fs.readFile(file,'utf8')).replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm,'');
 for(const match of body.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)){
  const target=match[1];if(/^(https?:|mailto:|#)/.test(target))continue;
  const local=path.resolve(path.dirname(file),target.split('#')[0]);let found=await present(local)?local:null;
  if(!found){const fallback=path.resolve(sourceRepo,path.relative(docsRepo,local));if(await present(fallback))found=fallback}
  results.push({file:relative,kind:'markdown',target,found});assert.ok(found,`${relative}: missing ${target}`);
 }
 for(const match of body.matchAll(/{% reference project="([^"]+)" id="([^"]+)" label="([^"]+)" \/%}/g)){
  const[,project,id,label]=match;if(!sources.has(project)){
   const base=path.join(sourceRepo,'packages',project,'docs'),files=await list(base);sources.set(project,await Promise.all(files.map(async file=>({file,body:await fs.readFile(file,'utf8')}))));
  }
  const found=sources.get(project).find(source=>source.body.includes(`id="${id}"`))?.file??null;
  results.push({file:relative,kind:'weak-reference',project,id,label,found});assert.ok(found,`${relative}: missing stable target ${project}/${id}`);
 }
}
await fs.writeFile(path.join(import.meta.dirname,'links.json'),JSON.stringify({status:'success',scope:'source targets / stable section IDs only; no claim of edoc rendering or browser behavior',docsRepo,sourceRepo,files:[...new Set(owned)].length,results},null,2)+'\n');console.log(JSON.stringify({status:'success',files:[...new Set(owned)].length,targets:results.length}));
