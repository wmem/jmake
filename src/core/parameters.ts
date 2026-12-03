/** 构建请求数据独立复制、递归冻结，不允许把对象状态泄漏到其他请求。 */
export function requestParameters(input:Readonly<Record<string,any>>={}):Readonly<Record<string,any>>{
 const active=new Set<object>();
 function copy(value:any):any{
  if(value===null||typeof value==='string'||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value))return value;
  if(typeof value!=='object'||active.has(value))throw Error('Build parameters require finite JSON data without cycles');
  if(!Array.isArray(value)&&Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null)throw Error('Build parameters require plain objects');
  active.add(value);
  const result=Array.isArray(value)?value.map(copy):Object.fromEntries(Object.entries(value).map(([key,item])=>[key,copy(item)]));
  active.delete(value);return Object.freeze(result);
 }
 if(!input||Array.isArray(input)||typeof input!=='object')throw Error('Build parameters require an object');
 return copy(input);
}
