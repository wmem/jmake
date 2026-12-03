import {prepareDTC,dtcRules,dtcTarget,evaluate,query,prepareGeneration,type DTCGroups} from '../../dist/modules/dtc/index.js';
const groups:DTCGroups={app:{data:'app.mjs',tpl:[{files:['value.tpl'],out:'build/app.h'}]}};
const prepared=await prepareDTC(groups,{group:'app',projectDir:'.'});
prepared.groups.app.tree;
prepared.rules[0].outputs;
await dtcRules(groups,{group:'app'});
dtcTarget(groups,{group:'app'});
dtcTarget(async ctx=>({...groups,boot:{data:ctx.profile+'.mjs'}}),{group:'boot'});
await evaluate(groups.app);
await query(groups.app,'value');
await prepareGeneration(groups.app);
// @ts-expect-error 生成 API 只接收命名分组。
await prepareDTC(groups.app);
// @ts-expect-error 返回值不再包含单个 generation。
prepared.generation;
// @ts-expect-error 组名必须是字符串。
await dtcRules(groups,{group:1});
// @ts-expect-error Target 的工程目录由 Context 提供。
dtcTarget(groups,{projectDir:'.'});
