// Static documentation checks. JS/Shell fences are parsed, never executed.
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]??path.join(import.meta.dirname,'static-current.json'));
const roots=['README.md','AGENTS.md','docs/index.mdoc','docs/guide','docs/spec','docs/reference','docs/agent','docs/agents','docs/routing','docs/development/index.mdoc','docs/plan/index.mdoc'];
for(const name of ['jmake-ctest','jmake-firmware','jmake-pyocd','jmake-console'])for(const file of ['README.md','AGENTS.md','docs/usage','docs/agent','docs/agents','docs/routing'])roots.push('packages/'+name+'/'+file);
const files=new Set();
async function collect(p){try{const stat=await fs.stat(p);if(stat.isDirectory()){for(const name of await fs.readdir(p))await collect(path.join(p,name));}else if(/\.(md|mdoc)$/.test(p))files.add(p);}catch(error){if(error.code!=='ENOENT')throw error;}}
for(const name of roots)await collect(path.join(root,name));
const result={root,createdAt:new Date().toISOString(),scope:'Current README/AGENTS, Guide/Spec/reference/routing, current directory entries and package usage; no execution of arbitrary fences',files:[],links:{checked:0,missing:[]},fences:[],notes:['Fence parse failures require distinguishing deliberate fragments/placeholders from executable examples; parser success does not prove API behavior.','Link existence checks do not prove the linked fact or a rendered anchor; final HTML navigation is separate.']};
for(const file of [...files].sort()){
 const text=await fs.readFile(file,'utf8'),name=path.relative(root,file),record={file:name,chars:[...text].length,sha256:createHash('sha256').update(text).digest('hex')};result.files.push(record);
 const withoutFences=text.replace(/^```[^\n]*\n([\s\S]*?)^```\s*$/gm,match=>'\n'.repeat(match.split('\n').length-1));
 for(const m of withoutFences.matchAll(/\[[^\]]*\]\((?:<([^>]+)>|([^\s)]+))(?:\s+"[^"]*")?\)/g)){
  const target=m[1]??m[2];if(/^(https?:|mailto:|#|data:)/.test(target))continue;
  const clean=decodeURIComponent(target.split(/[?#]/)[0]).replace(/:\d+(?:-\d+)?$/,'');if(!clean)continue;
  const absolute=path.resolve(path.dirname(file),clean);result.links.checked++;
  try{await fs.access(absolute)}catch{result.links.missing.push({file:name,line:withoutFences.slice(0,m.index).split('\n').length,target,resolved:absolute});}
 }
 for(const m of text.matchAll(/^```([^\n]*)\n([\s\S]*?)^```\s*$/gm)){
  const language=m[1].trim().split(/\s/)[0],body=m[2],line=text.slice(0,m.index).split('\n').length+1;let program,args;
  if(['js','javascript','mjs'].includes(language)){program=process.execPath;args=['--check','--input-type=module'];}
  else if(['sh','shell','bash'].includes(language)){program='bash';args=['-n'];}else continue;
  const r=spawnSync(program,args,{input:body,encoding:'utf8',cwd:root});result.fences.push({file:name,line,language,program,args,code:r.status,stderr:r.stderr,chars:[...body].length});
 }
}
result.summary={files:result.files.length,chars:result.files.reduce((n,f)=>n+f.chars,0),linksChecked:result.links.checked,missingLinks:result.links.missing.length,fencesParsed:result.fences.length,syntaxFailures:result.fences.filter(f=>f.code!==0).length};
await fs.writeFile(out,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({summary:result.summary,missing:result.links.missing,syntaxFailures:result.fences.filter(f=>f.code!==0)},null,2));
