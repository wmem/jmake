import ts from 'typescript';
import {lexJS,project,scanTags,tagAt,isSlot} from './template';
export interface Suggestion {label:string;detail:string;callable?:boolean}
export const contextDocs:Record<string,string>={context:'传入模板的完整上下文；字段也可直接使用。',name:'DTC 补充的当前数据节点名称。',parent:'DTC 父节点（根节点没有 parent）。',root:'DTC 完整数据树。',template:'当前模板信息。',output:'输出信息。','template.name':'当前模板 basename。','template.path':'当前模板的规范化路径。','output.path':'当前任务输出路径。',echo:'echo(...values) 将值直接追加输出。'};
const filename='/__jmake_editor__/template.js';let code='',version=0;
const snapshots=new Map<string,ts.IScriptSnapshot>();
const service=ts.createLanguageService({getCompilationSettings:()=>({allowJs:true,checkJs:false,target:ts.ScriptTarget.ES2022,lib:['lib.es2022.d.ts'],module:ts.ModuleKind.None}),getScriptFileNames:()=>[filename],getScriptVersion:file=>file===filename?String(version):'0',getScriptSnapshot:file=>{if(file===filename)return ts.ScriptSnapshot.fromString(code);if(!snapshots.has(file)){const text=ts.sys.readFile(file);if(text!==undefined)snapshots.set(file,ts.ScriptSnapshot.fromString(text))}return snapshots.get(file)},getCurrentDirectory:()=>'/__jmake_editor__',getDefaultLibFileName:options=>ts.getDefaultLibFilePath(options),fileExists:file=>file===filename||ts.sys.fileExists(file),readFile:ts.sys.readFile,readDirectory:ts.sys.readDirectory,directoryExists:dir=>dir==='/__jmake_editor__'||ts.sys.directoryExists(dir)});
export function suggest(source:string,offset:number,extra:Record<string,string>={}):Suggestion[]{
 const tags=scanTags(source),tag=tagAt(tags,offset);if(!tag||tag.kind==='comment'||offset<tag.bodyStart||offset>tag.bodyEnd||isSlot(source,tag))return[];
 const before=source.slice(tag.bodyStart,offset);if(lexJS(before).blocked)return[];
 // TypeScript disables useful member inference inside dynamic `with`. For
 // completion only, retain its lexical block and supply documented context
 // fields separately. Diagnostics/formatting use the actual runtime with block.
 const projection=project(source,tags,undefined,true),segment=projection.segments.find(s=>s.tag===tag);if(!segment)return[];
 const header='var name, parent, root; var template={name:"",path:""},output={path:""}; function echo(...values){}\n';
 code=header+projection.code;version++;
 const position=header.length+segment.generatedStart+Math.max(0,Math.min(offset-segment.sourceStart,segment.generatedEnd-segment.generatedStart));
 const entries=service.getCompletionsAtPosition(filename,position,{includeCompletionsForModuleExports:false,includeCompletionsWithInsertText:false})?.entries??[];
 const found=new Map<string,Suggestion>();
 for(const entry of entries)if(!entry.name.startsWith('__jtpl')&&entry.kind!==ts.ScriptElementKind.warning)found.set(entry.name,{label:entry.name,detail:`JavaScript ${entry.kind}${entry.source?' '+entry.source:''}`,callable:entry.kind===ts.ScriptElementKind.functionElement||entry.kind===ts.ScriptElementKind.memberFunctionElement});
 const identifier='[$_\\p{ID_Start}][$\\u200C\\u200D\\p{ID_Continue}]*';
 const match=before.match(new RegExp(`((?:${identifier}\\.)*)(${identifier})?$`,'u')),qualifier=match?.[1]??'',prefix=match?.[2]??'';
 for(const[field,detail]of Object.entries({...contextDocs,...extra})){
  const parts=field.split('.');for(let i=1;i<=parts.length;i++){
   const key=parts.slice(0,i).join('.');if(key.startsWith(qualifier+prefix)&&!key.slice(qualifier.length).includes('.'))found.set(key.slice(qualifier.length),{label:key.slice(qualifier.length),detail:i===parts.length?detail:`上下文字段 ${key}`});
  }
 }
 return [...found.values()].filter(item=>item.label.startsWith(prefix)).sort((a,b)=>a.label.localeCompare(b.label));
}
