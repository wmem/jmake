import {defaultProjectDir} from '../../core/paths.js';
import {beginTrace,traceCount,traceEnabled} from '../../core/trace.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {evaluateDetailed} from './data.js';
import {compile} from './template.js';
import {applyObjectMetadata} from './reference/object-meta.js';
import type {DTCConfig,DataOptions} from './types.js';
export interface Generation {inputs:string[];outputs:string[];files:Array<{path:string;content:string}>;matches:any[];tree:Record<string,any>}
const plain=(v:any)=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function matchSegment(text:string,pattern:string){return new RegExp('^'+[...pattern].map(c=>c==='*'?'.*':c==='?'?'.':c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('')+'$','u').test(text)}
function matchPath(text:string,pattern:string){const a=text.split('/'),b=pattern.split('/');const visit=(i:number,j:number):boolean=>j===b.length?i===a.length:b[j]==='**'?(j===b.length-1||Array.from({length:a.length-i+1},(_,n)=>i+n).some(n=>visit(n,j+1))):i<a.length&&matchSegment(a[i],b[j])&&visit(i+1,j+1);return visit(0,0)}
async function present(p:string){traceCount('dtc.fs.stat');try{return (await fs.stat(p)).isFile()}catch(e:any){if(e.code==='ENOENT')return false;throw e}}
async function walk(dir:string):Promise<string[]>{traceCount('dtc.fs.readdir');const result:string[]=[];for(const item of await fs.readdir(dir,{withFileTypes:true})){const full=path.join(dir,item.name);if(item.isDirectory())result.push(...await walk(full));else if(item.isFile())result.push(full)}return result}
export async function discover(projectDir:string,patterns:string[]){
 const end=beginTrace('dtc.template.discover');traceCount('dtc.template.discover');try{
 if(!Array.isArray(patterns)||!patterns.length)throw Error('dtc.tpl.files 需要非空数组');
 const result:string[]=[],seen=new Set<string>();
 for(const item of patterns){if(typeof item!=='string'||!item)throw Error('DTC 模板pattern需要非空字符串');const full=path.resolve(projectDir,item),wild=full.search(/[*?]/);let found:string[]=[];
  if(wild<0){if(await present(full))found=[full]}
  else {const slash=full.lastIndexOf(path.sep,wild),base=full.slice(0,slash)||path.sep,pattern=full.slice(slash+1);let candidates:string[]=[];try{candidates=await walk(base)}catch(e:any){if(e.code!=='ENOENT')throw e}found=candidates.filter(p=>matchPath(path.relative(base,p).split(path.sep).join('/'),pattern)).sort()}
  for(const file of found)if(!seen.has(file)){seen.add(file);result.push(file)}
 }traceCount('dtc.template.discoveredFiles',result.length);return result;
 }finally{end()}
}
function entries(root:Record<string,any>){const result:Array<{node:any;parent:any;path:string}>=[];const visit=(node:any,parent:any,at:string)=>{if(!plain(node))return;if(node.enable===true&&typeof node.match==='string'&&node.match)result.push({node,parent,path:at});for(const key of Object.keys(node).sort())if(plain(node[key]))visit(node[key],node,at+'.'+key)};visit(root,null,'root');return result}
export async function prepareGeneration(config:DTCConfig,options:DataOptions={}):Promise<Generation>{
 const end=beginTrace('dtc.prepareGeneration');traceCount('dtc.prepareGeneration');try{
 if(!config||typeof config!=='object'||!Array.isArray(config.tpl)||!config.tpl.length)throw Error('dtc.tpl 必须是非空模板任务数组');
 const projectDir=defaultProjectDir(options.projectDir),data=await evaluateDetailed(config,{...options,projectDir,metadata:false}),nodes:ReturnType<typeof entries>=[],inputs=new Set([...data.files,...(config.inputs??[]).map(p=>path.resolve(projectDir,p))]),files:Generation['files']=[],matches:any[]=[];
 traceCount('dtc.inputs.declared',config.inputs?.length??0);traceCount('dtc.inputs.observedData',data.files.length);traceCount('dtc.template.tasks',config.tpl.length);
 const rawTree=structuredClone(data.tree);
 if((options.metadata??config.metadata)!==false)applyObjectMetadata(data.tree);
 nodes.push(...entries(data.tree));
 const outputs=new Set<string>();const add=(p:string,content:string)=>{const full=path.resolve(projectDir,p);if(outputs.has(full))throw Error(`DTC 重复输出 ${full}`);outputs.add(full);files.push({path:full,content})};
 for(const [index,task] of config.tpl.entries()){
  if(!task||typeof task.out!=='string'||!task.out)throw Error(`dtc.tpl[${index}].out 必须是非空路径`);
  if(task.escape!==undefined&&typeof task.escape!=='boolean')throw Error(`dtc.tpl[${index}].escape 必须是boolean`);
  const output=path.resolve(projectDir,task.out),templates=await discover(projectDir,task.files),fragments:string[]=[],debug:any[]=[];
  for(const template of templates){inputs.add(template);const templateName=path.basename(template),matched=nodes.filter(n=>matchSegment(templateName,n.node.match));debug.push({template,matched_paths:matched.map(n=>n.path),templatePath:template,matchedObjects:matched.map(n=>structuredClone(n.node))});const source=(await readTemplate(template,'dtc.template.read')).replace(/\r\n/g,'\n');
   for(const entry of matched){traceCount('dtc.template.fragments');const context={...entry.node,parent:entry.parent,root:data.tree,template:{name:templateName,path:template},output:{path:output}};const rendered=compile(source,{escape:(task.escape??config.escape)===true,filename:template,nodePath:entry.path})(context);fragments.push(rendered.replace(/[\r\n]+$/,''))}
  }
  let content=fragments.join('\n'),wrapperApplied=false;
  if(task.input_template!==undefined){if(typeof task.input_template!=='string'||!task.input_template)throw Error(`dtc.tpl[${index}].input_template 必须是路径`);const wrapper=path.resolve(projectDir,task.input_template);if(await present(wrapper)){inputs.add(wrapper);const text=(await readTemplate(wrapper,'dtc.wrapper.read')).replace(/\r\n/g,'\n');if(!text.includes('{{.}}'))throw Error(`DTC wrapper ${wrapper} 缺少 {{.}}`);content=text.split('{{.}}').join(content);wrapperApplied=true}}
  add(output,content);matches.push({index:index+1,output,templates,input_template:task.input_template?path.resolve(projectDir,task.input_template):undefined,input_template_applied:wrapperApplied,debug});
 }
 if(config.debugDataOut)add(config.debugDataOut,JSON.stringify(rawTree,null,2)+'\n');
 if(config.debugMatchOut)add(config.debugMatchOut,JSON.stringify(matches.flatMap(task=>task.debug.map((item:any)=>({templatePath:item.templatePath,matchedObjects:item.matchedObjects}))),null,2)+'\n');
 traceCount('dtc.inputs.prepared',inputs.size);traceCount('dtc.outputs.prepared',outputs.size);
 return {inputs:[...inputs],outputs:[...outputs],files,matches,tree:data.tree};
 }finally{end()}
}
async function readTemplate(file:string,label:string){const end=beginTrace(label);traceCount(label);try{const source=await fs.readFile(file,'utf8');if(traceEnabled)traceCount(label+'.bytes',Buffer.byteLength(source));return source}finally{end()}}
export async function publishGeneration(generation:Generation){
 const end=beginTrace('dtc.publishGeneration');traceCount('dtc.publishGeneration');
 const staged:Array<{temp:string;file:string}>=[];
 try{
  for(const file of generation.files){await fs.mkdir(path.dirname(file.path),{recursive:true});const current=await fs.readFile(file.path).catch((e:any)=>{if(e.code!=='ENOENT')throw e;return undefined});if(current?.equals(Buffer.from(file.content))){traceCount('dtc.outputs.unchanged');continue;}traceCount('dtc.outputs.written');const temp=file.path+'.'+randomUUID()+'.tmp';await fs.writeFile(temp,file.content);staged.push({temp,file:file.path})}
  for(const item of staged)await fs.rename(item.temp,item.file);
 }finally{try{for(const item of staged)await fs.rm(item.temp,{force:true})}finally{end()}}
}
export async function runtimeFiles(){return [fileURLToPath(new URL('../../core/paths.js',import.meta.url)),fileURLToPath(new URL('./index.js',import.meta.url)),...await walk(fileURLToPath(new URL('./',import.meta.url)))].filter(p=>p.endsWith('.js')).sort()}
