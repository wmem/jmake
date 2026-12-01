import {prepareGeneration,publishGeneration} from './generator.js';
const [raw,projectDir,planned]=process.argv.slice(2);
try{
 const generation=await prepareGeneration(JSON.parse(raw),{projectDir});
 const allowed=new Set<string>(JSON.parse(planned));
 const extra=generation.inputs.filter(p=>!allowed.has(p));
 if(extra.length)throw Error(`DTC 运行时新增未规划依赖，请补充 dtc.inputs: ${extra.join(', ')}`);
 await publishGeneration(generation);
}catch(error){process.stderr.write(`${String(error)}\n`);process.exitCode=1}
