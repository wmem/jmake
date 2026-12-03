export const builtinNames=['@jmake/c','@jmake/linux','@jmake/spm','@jmake/dtc'];
export const builtinFiles=new Map(builtinNames.map(name=>[name,new URL(`../modules/${name.slice(7)}/index.js`,import.meta.url)]));
export async function useBuiltin(name:string):Promise<any>{
 const file=builtinFiles.get(name);
 if(!file)throw Error(`jmake.use 不支持 ${String(name)}；仅加载 Core 内置模块：${builtinNames.join(', ')}；外部模块请在回调中通过 use/ctx.use 加载`);
 return import(file.href);
}
