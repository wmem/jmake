import {writeFile} from 'node:fs/promises';
import {prepareGraph,runGraph} from '../../dist/core/graph.js';
const p=process.argv[2],mode=process.argv[3];
const outputs=['build/a','build/b'];
const rules=[{outputs,command:['sh','-ec','echo $$ > writer; echo torn > build/a; echo torn > build/b; touch started; sleep 30; cp source build/a; cp source build/b']}];
const instance={key:'pair:',name:'pair',profile:null,spec:{},config:{},paths:{projectDir:p,buildRoot:p+'/build'},dependencies:[],outputs,artifacts:{},metadata:{},resolved:true};
if(mode==='after') {rules[0].command=['sh','-ec','cp source build/a; cp source build/b'];}
const graph=await prepareGraph({projectDir:p,buildRoot:p+'/build',rules,instances:[instance],outputs});
const result=await runGraph(graph,{jobs:2,onInstanceReady:mode==='after'?async()=>{await writeFile(p+'/effect','once');await new Promise(r=>setTimeout(r,30_000));}:undefined});
await writeFile(p+'/result',JSON.stringify(result));
