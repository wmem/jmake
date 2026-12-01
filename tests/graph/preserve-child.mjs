import {readFile,writeFile} from 'node:fs/promises';
import {prepareGraph,runGraph,recoverGraph} from '../../dist/core/graph.js';
const p=process.argv[2];
if(process.argv[3]==='recover') await recoverGraph(p,'build');
else {const plan=JSON.parse(await readFile(p+'/plan.json','utf8'));const result=await runGraph(await prepareGraph(plan),{jobs:2});await writeFile(p+'/result.json',JSON.stringify(result));process.exitCode=result.code;}
