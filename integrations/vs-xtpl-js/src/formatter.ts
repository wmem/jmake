import ts from 'typescript';
import prettier from 'prettier';
import {diagnose,isSlot,project,scanTags} from './template';
export interface OffsetEdit {start:number;end:number;text:string}
export interface FormatOptions {tabSize:number;insertSpaces:boolean;columnWidth?:number}
export function applyEdits(source:string,edits:OffsetEdit[]):string{for(const edit of [...edits].sort((a,b)=>b.start-a.start))source=source.slice(0,edit.start)+edit.text+source.slice(edit.end);return source}
function structure(code:string):string {
 const file=ts.createSourceFile('template.js',code,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 const visit=(node:ts.Node):unknown=>{
  if(ts.isParenthesizedExpression(node))return visit(node.expression);
  const value=ts.isIdentifier(node)?node.text:ts.isStringLiteral(node)||ts.isNumericLiteral(node)||ts.isBigIntLiteral(node)?node.text:
   [ts.SyntaxKind.NoSubstitutionTemplateLiteral,ts.SyntaxKind.TemplateHead,ts.SyntaxKind.TemplateMiddle,ts.SyntaxKind.TemplateTail,ts.SyntaxKind.RegularExpressionLiteral].includes(node.kind)?node.getText(file):undefined;
  const children:unknown[]=[];ts.forEachChild(node,child=>{children.push(visit(child))});return[node.kind,value,(ts.isPrefixUnaryExpression(node)||ts.isPostfixUnaryExpression(node))?node.operator:undefined,ts.isVariableDeclarationList(node)?node.flags&(ts.NodeFlags.Let|ts.NodeFlags.Const|ts.NodeFlags.Using|ts.NodeFlags.AwaitUsing):undefined,children];
 };
 return JSON.stringify(visit(file));
}
export async function formatEdits(source:string,options:FormatOptions,selection?:{start:number;end:number}):Promise<OffsetEdit[]>{
 const tags=scanTags(source);if(!tags.length||diagnose(source).length)return[];
 let prefix='__jtpl_boundary_';while(source.includes(prefix))prefix+='_';
 let formatted:string;try{formatted=await prettier.format(project(source,tags,prefix).code,{parser:'babel',printWidth:options.columnWidth??100,tabWidth:Math.max(1,options.tabSize),useTabs:!options.insertSpaces,endOfLine:source.includes('\r\n')?'crlf':'lf'})}catch{return[]}
 const edits:OffsetEdit[]=[];
 for(const[i,tag]of tags.entries()){
  if(tag.kind==='comment'||isSlot(source,tag)||(selection&&(tag.start<selection.start||tag.end>selection.end)))continue;
  const begin=new RegExp(`^[\\t ]*// ${prefix}${i}_begin\\r?\\n`,'m').exec(formatted),end=new RegExp(`^[\\t ]*// ${prefix}${i}_end(?=\\r?\\n|$)`,'m').exec(formatted);
  if(!begin||!end||end.index<begin.index+begin[0].length)return[];
  let body=formatted.slice(begin.index+begin[0].length,end.index).trim();
  if(tag.kind!=='code'){
   const parsed=ts.createSourceFile('expression.js',body,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),statement=parsed.statements[0];
   if(!statement||!ts.isExpressionStatement(statement)||!ts.isCallExpression(statement.expression)||statement.expression.arguments.length!==1)return[];
   let argument=statement.expression.arguments[0];while(ts.isParenthesizedExpression(argument))argument=argument.expression;
   body=argument.getText(parsed);
  }
  const eol=source.includes('\r\n')?'\r\n':'\n',line=source.lastIndexOf('\n',tag.start-1)+1,indent=source.slice(line,tag.start).match(/^[\t ]*/)?.[0]??'';
  const text=body.includes('\n')?`${tag.open}${eol}${body}${eol}${indent}${tag.close}`:`${tag.open} ${body} ${tag.close}`;
  if(text!==source.slice(tag.start,tag.end))edits.push({start:tag.start,end:tag.end,text});
 }
 const result=applyEdits(source,edits),after=scanTags(result);
 if(after.length!==tags.length||after.some((tag,i)=>tag.kind!==tags[i].kind||!tag.closed)||diagnose(result).length)return[];
 const literals=(text:string,parsed:typeof tags)=>[...parsed.map((tag,i)=>text.slice(i?parsed[i-1].end:0,tag.start)),text.slice(parsed.at(-1)?.end??0)];
 if(JSON.stringify(literals(source,tags))!==JSON.stringify(literals(result,after)))return[];
 if(structure(project(source,tags).code)!==structure(project(result,after).code))return[];
 return edits;
}
