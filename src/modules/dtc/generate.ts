import {withPathContext} from '../../core/paths.js';
import {beginTrace,traceCount,flushTrace} from '../../core/trace.js';
import {prepareGeneration,publishGeneration} from './generator.js';
import {readGenerationArguments} from './transport.js';
import {groupName} from './groups.js';
const end=beginTrace('dtc.generate.execute');traceCount('dtc.generate.execute');
let group:string|undefined;
try{
 if(process.argv[2]!=='--jmake-path-context')throw Error('DTC 生成器缺少路径上下文');
 await withPathContext(JSON.parse(process.argv[3]),async()=>{
 if(process.argv[4]!=='--group')throw Error('DTC 生成器缺少组名');group=process.argv[5];groupName(group);
 const {raw,projectDir,planned}=readGenerationArguments(process.argv.slice(6));
 const generation=await prepareGeneration(JSON.parse(raw),{projectDir});
 const allowed=new Set<string>(JSON.parse(planned));
 const extra=generation.inputs.filter(p=>!allowed.has(p));
 if(extra.length)throw Error(`DTC 运行时新增未规划依赖，请补充 dtc[${JSON.stringify(group)}].inputs: ${extra.join(', ')}`);
 await publishGeneration(generation);
 });
}catch(error){process.stderr.write(`DTC 组 ${group??'?'}：${String(error)}\n`);process.exitCode=1}finally{end();flushTrace()}
