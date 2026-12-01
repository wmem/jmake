import ts from 'typescript';
import {Script} from 'node:vm';
export type TagKind='expression'|'raw'|'code'|'comment';
export interface Tag {kind:TagKind;start:number;bodyStart:number;bodyEnd:number;end:number;open:string;close:string;closed:boolean}
export interface Issue {start:number;end:number;message:string}
export interface Segment {generatedStart:number;generatedEnd:number;sourceStart:number;tag:Tag}
export interface Projection {code:string;segments:Segment[]}
const markers:Record<string,[TagKind,string]>={'{':['expression','}}'],'*':['raw','*}'],'%':['code','%}'],'#':['comment','#}']};
/** Core DTC uses the first literal closer, even inside a JS string/comment. */
export function scanTags(source:string):Tag[] {
 const tags:Tag[]=[];let pos=0;
 while((pos=source.indexOf('{',pos))!==-1){const marker=markers[source[pos+1]];if(source[pos-1]==='\\'||!marker){pos++;continue}const[kind,close]=marker,at=source.indexOf(close,pos+2),closed=at!==-1,bodyEnd=closed?at:source.length;tags.push({kind,start:pos,bodyStart:pos+2,bodyEnd,end:closed?at+2:source.length,open:source.slice(pos,pos+2),close,closed});pos=closed?at+2:source.length}
 return tags;
}
export const isSlot=(source:string,tag:Tag)=>tag.kind==='expression'&&source.slice(tag.bodyStart,tag.bodyEnd)==='.';
export function project(source:string,tags=scanTags(source),markerPrefix?:string,lexicalCompletion=false):Projection {
 let prefix='__jtpl';while(source.includes(prefix))prefix+='_';
 let code=`function ${prefix}Render(context){\n${lexicalCompletion?'':'with(context)'}{\n`;let pos=0;const segments:Segment[]=[];
 for(const[tagIndex,tag]of tags.entries()){
  const before=source.slice(0,tag.start).match(/[^\r\n]*$/)?.[0]??'',after=source.slice(tag.end).match(/^[^\r\n]*/)?.[0]??'';
  const standalone=(tag.kind==='code'||tag.kind==='comment')&&/^[ \t\v\0]*$/.test(before)&&/^[ \t\v\0]*$/.test(after);
  let literal=source.slice(pos,tag.start);if(standalone)literal=literal.replace(/[ \t\v\0]+$/,'');if(literal)code+=`${prefix}Literal();\n`;
  if(tag.kind!=='comment'){
   if(markerPrefix)code+=`// ${markerPrefix}${tagIndex}_begin\n`;
   const raw=source.slice(tag.bodyStart,tag.bodyEnd),body=raw.trim(),slot=isSlot(source,tag);
   if(tag.kind!=='code')code+=`${prefix}Emit((`;
   const generatedStart=code.length;
   code+=slot?'undefined':body;
   segments.push({generatedStart,generatedEnd:code.length,sourceStart:tag.bodyStart+(body?raw.indexOf(body):0),tag});
   code+=tag.kind==='code'?'\n':'));\n';
   if(markerPrefix)code+=`// ${markerPrefix}${tagIndex}_end\n`;
  }
  pos=tag.end;if(standalone){while(source[pos]===' '||source[pos]==='\t')pos++;if(source.slice(pos,pos+2)==='\r\n')pos+=2;else if(source[pos]==='\n')pos++}
 }
 if(pos<source.length)code+=`${prefix}Literal();\n`;
 code+='}\n}\n';return{code,segments};
}
export function sourceOffset(projection:Projection,index:number,sourceLength:number):number {
 const segment=projection.segments.find(s=>index>=s.generatedStart&&index<=s.generatedEnd)??[...projection.segments].reverse().find(s=>s.generatedStart<=index)??projection.segments[0];
 return segment?Math.min(sourceLength,segment.sourceStart+Math.max(0,Math.min(index-segment.generatedStart,Math.max(0,segment.generatedEnd-segment.generatedStart-1)))):0;
}
export function diagnose(source:string):Issue[]{
 const tags=scanTags(source),unclosed=tags.filter(t=>!t.closed).map(t=>({start:t.start,end:t.bodyStart,message:`未闭合的 ${t.open} 标签，应以 ${t.close} 结束。`}));if(unclosed.length)return unclosed;
 const projection=project(source,tags),file=ts.createSourceFile('template.js',projection.code,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 const parsed=(file as ts.SourceFile&{parseDiagnostics:readonly ts.DiagnosticWithLocation[]}).parseDiagnostics;
 let index=0,message='';
 if(parsed.length){index=parsed[0].start??0;message=ts.flattenDiagnosticMessageText(parsed[0].messageText,'\n')}
 else try{new Script(projection.code,{filename:'jmake-template.js'});return[]}catch(error){
  const err=error as Error;message=err.message;const lines=String(err.stack).split('\n'),line=Number(lines[0].match(/:(\d+)$/)?.[1]??1),column=Math.max(0,(lines[2]??'').indexOf('^'));index=projection.code.split('\n').slice(0,line-1).reduce((n,s)=>n+s.length+1,0)+column;
 }
 const start=sourceOffset(projection,index,source.length);return[{start,end:Math.min(source.length,start+1),message:`JavaScript 语法错误：${message}`}];
}
export function tagAt(tags:Tag[],offset:number):Tag|undefined{return tags.find(t=>offset>=t.start&&(offset<t.end||(!t.closed&&offset===t.end)))}
/** Scanner retains comments/string tokens, unlike ad-hoc regular expressions. */
export function lexJS(source:string):{blocked:boolean}{
 const scanner=ts.createScanner(ts.ScriptTarget.Latest,false,ts.LanguageVariant.Standard,source);let kind:ts.SyntaxKind,last:ts.SyntaxKind=ts.SyntaxKind.Unknown,end=0;
 while((kind=scanner.scan())!==ts.SyntaxKind.EndOfFileToken){
  if((kind===ts.SyntaxKind.SlashToken||kind===ts.SyntaxKind.SlashEqualsToken)&&[ts.SyntaxKind.Unknown,ts.SyntaxKind.EqualsToken,ts.SyntaxKind.OpenParenToken,ts.SyntaxKind.OpenBracketToken,ts.SyntaxKind.OpenBraceToken,ts.SyntaxKind.CommaToken,ts.SyntaxKind.ColonToken,ts.SyntaxKind.ReturnKeyword,ts.SyntaxKind.EqualsGreaterThanToken].includes(last))kind=scanner.reScanSlashToken();
  if(kind!==ts.SyntaxKind.WhitespaceTrivia&&kind!==ts.SyntaxKind.NewLineTrivia){last=kind;end=scanner.getTextPos()}
 }
 return{blocked:end===source.length&&([ts.SyntaxKind.StringLiteral,ts.SyntaxKind.RegularExpressionLiteral,ts.SyntaxKind.NoSubstitutionTemplateLiteral,ts.SyntaxKind.SingleLineCommentTrivia,ts.SyntaxKind.MultiLineCommentTrivia].includes(last)||(last===ts.SyntaxKind.TemplateHead&&!source.endsWith('${')))};
}
