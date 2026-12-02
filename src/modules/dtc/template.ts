import {beginTrace,traceCount} from '../../core/trace.js';
import {Script} from 'node:vm';
export interface RenderOptions {escape?:boolean;filename?:string;nodePath?:string}
function output(value:any):string{return value==null?'':typeof value==='function'?output(value()):String(value)}
function escape(value:any):string {if(typeof value!=='string')return output(value);const entities:Record<string,string>={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','/':'&#47;'};return value.replace(/[&<>"'/]/g,c=>entities[c])}
export function compile(source:string,options:RenderOptions={}){
 const end=beginTrace('dtc.template.compile');traceCount('dtc.template.compile');try{
 if(typeof source!=='string')throw Error('DTC template source 必须是字符串');
 const filename=options.filename??'dtc-template',parts:string[]=[],mapping:number[]=[];
 const line=(position:number)=>1+(source.slice(0,position).match(/\n/g)?.length??0);
 const add=(code:string,sourceLine:number)=>{parts.push(code);for(let i=0;i<code.split('\n').length;i++)mapping.push(sourceLine+i)};
 const literal=(text:string,at:number)=>{if(text)add(`__jmakeChunks.push(${JSON.stringify(text)});`,line(at))};
 add('(function(context,__jmakeRuntime){',1);add('const __jmakeChunks=[]; const echo=(...values)=>{for(const v of values)__jmakeChunks.push(__jmakeRuntime.output(v))};',1);add('with(context){',1);
 let pos=0,search=0;
 for(;;){
  const open=source.indexOf('{',search);if(open<0){literal(source.slice(pos),pos);break}
  if(open>0&&source[open-1]==='\\'){literal(source.slice(pos,open-1),pos);literal('{',open);pos=search=open+1;continue}
  const marker=source[open+1],closer:Record<string,string>={'{':'}}','*':'*}','%':'%}','#':'#}'};
  if(!Object.hasOwn(closer,marker)){search=open+1;continue}
  const close=source.indexOf(closer[marker],open+2);if(close<0)throw Error(`${filename}:${line(open)}: 未闭合模板标签`);
  const end=close+2,before=source.slice(0,open).split(/[\r\n]/).at(-1)!,after=source.slice(end).split(/[\r\n]/)[0];
  const standalone=(marker==='%'||marker==='#')&&/^[ \t\v\0]*$/.test(before)&&/^[ \t\v\0]*$/.test(after);
  literal(standalone?source.slice(pos,open).replace(/[ \t\v\0]+$/,''):source.slice(pos,open),pos);
  const raw=source.slice(open+2,close),body=raw.trim(),bodyLine=line(open+2)+(raw.slice(0,raw.indexOf(body)).match(/\n/g)?.length??0);
  if(marker==='{'||marker==='*')add(`__jmakeChunks.push(__jmakeRuntime.${marker==='{'&&options.escape!==false?'escape':'output'}((${body})));`,bodyLine);
  else if(marker==='%'&&body)add(body,bodyLine);
  let next=end;if(standalone){while(source[next]===' '||source[next]==='\t')next++;if(source.slice(next,next+2)==='\r\n')next+=2;else if(source[next]==='\n')next++}
  pos=search=next;
 }
 add('}return __jmakeChunks.join("");})',line(source.length));
 const locate=(error:any)=>{
  const escaped=filename.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),match=String(error?.stack??'').match(new RegExp(escaped+':(\\d+)(?::(\\d+))?'));
  const sourceLine=match?mapping[Number(match[1])-1]??1:1;
  return new Error(`${filename}:${sourceLine}${options.nodePath?` at ${options.nodePath}`:''}: ${error?.message??String(error)}`,{cause:error});
 };
 let fn:(context:any,runtime:any)=>string;try{fn=new Script(parts.join('\n'),{filename}).runInThisContext()}catch(error){throw locate(error)}
 return (context:Record<string,any>={})=>{
  const rendered=beginTrace('dtc.template.render');traceCount('dtc.template.render');try{
  const locals=new Proxy(context,{has(target,key){return typeof key==='string'&&(key.startsWith('__jmake')||key==='echo')?false:Reflect.has(target,key)}});
  try{return fn(locals,{output,escape})}catch(error){throw locate(error)}
  }finally{rendered()}
 };
 }finally{end()}
}
export function render(source:string,context:Record<string,any>={},options:RenderOptions={}){return compile(source,options)(context)}
