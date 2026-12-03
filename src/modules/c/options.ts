export interface Replacement<T=unknown> {readonly $replace:T[]}
export function replace<T>(values:T[]):Replacement<T> {if(!Array.isArray(values))throw new Error('replace requires an array');return {$replace:[...values]}}
export interface Entry {source:string;value:any;protected:boolean}
export type Provenance=Record<string,Entry[]>;
export const arrays=['files','exclude','includes','defines','headers','inputs','orderOnly','cflags','cxxflags','asflags','ldflags','links','linkdirs','linkFiles','deps','linkOutputs','perSource'] as const;
export const scalars=['toolchain','linkerScript','output','cwd','abi','responseFile','language','compileOutputs'] as const;
export interface Layer {source:string;value:any;protected?:boolean}
export function list(value:any,field:string):any[] {
 if(value===undefined)return [];
 if(field==='defines'&&value&&typeof value==='object'&&!Array.isArray(value)&&!('$replace' in value))return Object.entries(value).map(([key,v])=>v===true||v===null?key:`${key}=${v===false?'0':v}`);
 if(!Array.isArray(value))throw new Error(`${field} must be an array`);return value;
}
export function merge(layers:Layer[]):{value:Record<string,any>;provenance:Provenance} {
 const provenance:Provenance={},value:Record<string,any>={};
 for(const layer of layers) {
  if(!layer.value)continue;
  for(const key of arrays) {
   let item=layer.value[key];if(item===undefined)continue;
   let entries=provenance[key]??[];
   if(item&&typeof item==='object'&&!Array.isArray(item)&&'$replace' in item) {entries=entries.filter(entry=>entry.protected);item=item.$replace}
   entries.push(...list(item,key).map(value=>({source:layer.source,value,protected:!!layer.protected})));
   provenance[key]=entries;value[key]=entries.map(entry=>entry.value);
  }
  for(const key of scalars)if(layer.value[key]!==undefined) {value[key]=layer.value[key];provenance[key]=[{source:layer.source,value:layer.value[key],protected:!!layer.protected}]}
  if(layer.value.env!==undefined) {value.env={...value.env,...layer.value.env};provenance.env=[...(provenance.env??[]),{source:layer.source,value:layer.value.env,protected:!!layer.protected}]}
 }
 return {value,provenance};
}
export function checkDefines(flags:string[]):void {
 const macros=new Map<string,string>();
 for(let i=0;i<flags.length;i++) {
  const flag=flags[i];let text:string|undefined;
  if(flag==='-D')text=flags[++i];else if(flag.startsWith('-D'))text=flag.slice(2);
  if(text===undefined)continue;
  const at=text.indexOf('='),name=at<0?text:text.slice(0,at),value=at<0?'1':text.slice(at+1);
  const prior=macros.get(name);if(prior!==undefined&&prior!==value)throw new Error(`Conflicting macro ${name}: ${prior} versus ${value}`);macros.set(name,value);
 }
}
