import {access, readFile} from 'node:fs/promises';
import path from 'node:path';
import {withPathContext,pathContext,type PathContext} from './paths.js';
import {pathToFileURL} from 'node:url';

export interface ProjectConfig {projectDir:string; filename:string; exports:Record<string,any>}
async function exists(file:string):Promise<boolean> {try {await access(file); return true} catch {return false}}
export async function loadProject(directory:string,scope?:PathContext):Promise<ProjectConfig> {
 const projectDir=path.resolve(directory),paths=scope??pathContext(projectDir);
 const js=path.join(projectDir,'jmake.js'), mjs=path.join(projectDir,'jmake.mjs');
 const [hasJS,hasMJS]=await Promise.all([exists(js),exists(mjs)]);
 if(hasJS&&hasMJS) throw new Error(`Conflicting configuration entries: ${js} and ${mjs}; keep exactly one`);
 if(!hasJS&&!hasMJS) throw new Error(`No jmake.js configuration in ${projectDir} (only this directory is searched)`);
 let packageType:string|undefined;
 for(let dir=projectDir;;dir=path.dirname(dir)) {
  const file=path.join(dir,'package.json');
  if(await exists(file)) {try {packageType=JSON.parse(await readFile(file,'utf8')).type} catch(error) {throw new Error(`Cannot read package boundary ${file}: ${String(error)}`)} break}
  if(path.dirname(dir)===dir) break;
 }
 if(hasJS&&packageType==='commonjs') throw new Error(`${js} is inside an explicit CommonJS package; rename the ESM configuration to ${mjs}`);
 if(hasMJS&&packageType!=='commonjs') throw new Error(`${mjs} is only supported in an explicit CommonJS package; use ${js}`);
 const filename=hasJS?js:mjs;
 try {return {projectDir,filename,exports:await withPathContext(paths,()=>import(pathToFileURL(filename).href))}}
 catch(error) {throw new Error(`Cannot load ${filename}: ${String(error)}. If a package is not installed, keep install as a plain export and load packages with await use(name) inside callbacks.`,{cause:error})}
}
