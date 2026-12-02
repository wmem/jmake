import {readFile,readdir,stat,writeFile} from 'node:fs/promises';
import path from 'node:path';

const marker='\n# Jmake 命令文件依赖：';
// 仅拆分保存的命令，不执行 shell，也不展开变量或命令替换。
function words(command:string):string[] {
 const result:string[]=[];let word='',quote='',escaped=false;
 for(const char of command){
  if(escaped){word+=char;escaped=false;continue;}
  if(char==='\\'&&quote!=="'"){escaped=true;continue;}
  if(quote){if(char===quote)quote='';else word+=char;continue;}
  if(char==='"'||char==="'"){quote=char;continue;}
  if(/[\s;|&()<>]/.test(char)){if(word)result.push(word);word='';}
  else word+=char;
 }
 if(escaped)word+='\\';if(word)result.push(word);return result;
}
function makeWord(file:string) {
 if(/[\r\n\0]/.test(file))throw Error('Invalid Kbuild dependency path: '+file);
 return file.replace(/[$\\\s#:%*?\[\]]/g,char=>char==='$'?'$$':'\\'+char);
}

/** 将实际命令引用的文件补进 Kbuild 的 .cmd，包含独立的 modfinal 链接阶段。 */
export async function trackCommandInputs(root:string,kernelDir:string,env:NodeJS.ProcessEnv) {
 const cache=new Map<string,Promise<boolean>>();
 const regular=(file:string)=>{
  let value=cache.get(file);if(!value){value=stat(file).then(info=>info.isFile(),()=>false);cache.set(file,value);}return value;
 };
 async function scan(directory:string):Promise<void>{
  const entries=await readdir(directory,{withFileTypes:true}).catch((error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return [];throw error;});
  for(const entry of entries){
   const file=path.join(directory,entry.name);
   if(entry.isDirectory())await scan(file);
   else if(entry.isFile()&&/^\..+\.(?:o|ko)\.cmd$/.test(entry.name))await extend(file);
  }
 }
 async function extend(file:string){
  const text=await readFile(file,'utf8'),cut=text.indexOf(marker),body=cut<0?text:text.slice(0,cut);
  const saved=body.match(/^(?:savedcmd|cmd)_(.+?)\s*:=\s*(.*)$/m);if(!saved)return;
  const target=saved[1];
  if('.'+path.basename(target)+'.cmd'!==path.basename(file))return;
  // 新内核在模块输出目录执行命令，旧内核的目标使用绝对路径，在内核目录执行。
  const cwd=path.isAbsolute(target)?kernelDir:path.resolve(path.dirname(file),path.relative(path.dirname(path.resolve('/',target)),'/'));
  const output=path.join(path.dirname(file),path.basename(target));
  const dependencies=new Set<string>(cut<0?[]:JSON.parse(text.slice(cut+marker.length).split('\n')[0]));
  const responses=new Set<string>();
  async function collect(command:string){
   for(let token of words(command.replaceAll('$(pound)','#').replaceAll('$$','$'))){
    const response=token.startsWith('@');
    if(response)token=token.slice(1);
    else if(token.startsWith('-T')&&token.length>2)token=token.slice(2);
    else if(/^--?(?:script|default-script|version-script|specs|plugin|fplugin)=/.test(token))token=token.slice(token.indexOf('=')+1);
    else if(token.startsWith('-')||token.includes('='))continue;
    if(!token||token.includes('$'))continue;
    const local=path.resolve(cwd,token);
    // 源码、头文件及对象列表已由 Kbuild 管理；重复添加绝对路径别名会干扰隐式规则。
    if(/\.(?:[cChsS]|o|ko|a|mod|mod\.c|d|cmd)$/.test(token)||['Module.symvers','modules.order'].includes(path.basename(token)))continue;
    const searchPath=!response&&!token.includes('/');
    const candidates=[local,...(searchPath?(env.PATH??'').split(path.delimiter).map(dir=>path.resolve(cwd,dir,token)):[])];
    for(const candidate of candidates){
     if(candidate===output||!await regular(candidate))continue;
     dependencies.add(candidate);
     if(response&&!responses.has(candidate)){
      responses.add(candidate);await collect(await readFile(candidate,'utf8'));
     }
     // 裸命令按 PATH 查找，当前目录的同名普通文件不能遮蔽真正的工具。
     if(!searchPath||candidate!==local)break;
    }
   }
  }
  await collect(saved[2]);
  const inputs=[...dependencies].sort();if(!inputs.length)return;
  // 与 fixdep 一样为空缺依赖生成规则，使路径或参数变化仍可触发当前命令重新构建。
  const names=inputs.map(makeWord).join(' ');
  // 缺失文件时使保存的命令失效：执行当前命令后由编译器/链接器诊断，也允许切换脚本路径。
  let missing=false;for(const input of inputs)if(!await regular(input))missing=true;
  const invalidate=missing?saved[0].slice(0,saved[0].indexOf(':='))+':=\n':'';
  const updated=body+marker+JSON.stringify(inputs)+'\n'+makeWord(target)+': '+names+'\n'+names+':\n'+invalidate;
  if(updated!==text)await writeFile(file,updated);
 }
 await scan(root);
}
