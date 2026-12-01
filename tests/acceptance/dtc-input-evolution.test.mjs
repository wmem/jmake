import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const repo=path.resolve(import.meta.dirname,'../..');
const cli=process.env.JMAKE_DTC_INPUT_CLI ?? path.join(repo,'bin/jmake.mjs');
const legacy=process.env.JMAKE_DTC_INPUT_LEGACY_CLI;
const evidence=path.resolve(process.env.JMAKE_DTC_INPUT_EVIDENCE ?? path.join(repo,'evidence/ky3134-dtc-producer'));
const phase=process.env.JMAKE_DTC_INPUT_PHASE ?? 'fixed';
await fs.mkdir(path.join(evidence,'scratch'),{recursive:true});
const statTime=async file=>(await fs.stat(file,{bigint:true})).mtimeNs.toString();
const success=result=>assert.equal(result.status,0,result.stdout+'\n'+result.stderr);
const conflict=result=>{assert.equal(result.status,1,result.stdout+'\n'+result.stderr);assert.match(result.stderr,/producer conflict/);};
const ran=result=>assert.match(result.stderr,/DTC 生成/,'changed dependency collection must run the real edge');

async function fixture(t,name) {
  const root=await fs.mkdtemp(path.join(evidence,'scratch/'+name+'-')),commands=[],observations=[];
  const put=async(file,value)=>{await fs.mkdir(path.dirname(path.join(root,file)),{recursive:true});await fs.writeFile(path.join(root,file),value);};
  const run=(args,program=cli)=>{const result=spawnSync(process.execPath,[program,'-P',root,...args],{encoding:'utf8',maxBuffer:16*1024*1024});commands.push({program:process.execPath,args:[program,'-P',root,...args],cwd:root,code:result.status,stdout:result.stdout,stderr:result.stderr});return result;};
  const text=()=>fs.readFile(path.join(root,'build/shared.txt'),'utf8');
  t.after(async()=>fs.writeFile(path.join(evidence,phase+'-'+name+'.json'),JSON.stringify({root,commands,observations},null,2)+'\n'));
  await put('package.json','{"type":"module"}\n');await put('input-list.json','["value.txt"]');await put('variant.json','{}');await put('value.txt','<&one');
  await put('data.mjs',`import {readFileSync} from 'node:fs';export default {board:{enable:true,match:'*.tpl',value:readFileSync(new URL('./value.txt',import.meta.url),'utf8')}};`);
  await put('other.mjs',`export default {board:{enable:true,match:'*.tpl',value:'OTHER'}};`);
  await put('tpl/base.tpl','{{ root.name ?? "NO_METADATA" }}|{{ value }}');await put('tpl/other.tpl','OTHER_TEMPLATE:{{ value }}');
  await put('wrapper','PREFIX\n{{.}}\nSUFFIX');
  await put('jmake.js',`import {readFileSync} from 'node:fs';const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));export const dtc={data:'data.mjs',inputs:read('./input-list.json'),tpl:[{files:['tpl/base.tpl'],out:'build/shared.txt'}],debugDataOut:'build/debug.json',...read('./variant.json')};export default async({use,rule,target})=>{const {dtcRules}=await use('@jmake/dtc');const rules=await dtcRules(dtc,{projectDir:import.meta.dirname});rules.forEach(rule);for(const name of ['a','b'])target(name,{outputs:rules.flatMap(item=>item.outputs),artifacts:{primary:rules[0].outputs[0]}});};`);
  return {root,put,run,text,observations};
}

test('DTC normal dependency input membership evolves across dual owners and active Command with old mtimes',async t=>{
  const f=await fixture(t,'input-members');
  const initialPlan=f.run(['dtc','--plan','--json']);success(initialPlan);const key=JSON.parse(initialPlan.stdout).rules[0].producerKey;
  success(f.run(['build','a','b','-j','2','--json']));success(f.run(['dtc','--json']));assert.equal(await f.text(),'root|<&one');
  const before=await statTime(path.join(f.root,'build/shared.txt'));
  await f.put('older','not a generation setting');await fs.utimes(path.join(f.root,'older'),1,1);
  assert(BigInt(await statTime(path.join(f.root,'older')))<BigInt(before));await f.put('input-list.json','["value.txt","older"]');
  const added=f.run(['build','a','-j','2','--json']);success(added);ran(added);assert.equal(await statTime(path.join(f.root,'build/shared.txt')),before);
  const plan=f.run(['dtc','--plan','--json']);success(plan);assert.equal(JSON.parse(plan.stdout).rules[0].producerKey,key);
  const noop=f.run(['build','a','-j','2','--json']);success(noop);assert.doesNotMatch(noop.stderr,/DTC 生成/);
  await f.put('input-list.json','["value.txt"]');await fs.rm(path.join(f.root,'older'));
  const removed=f.run(['build','b','-j','2','--json']);success(removed);ran(removed);assert.equal(await statTime(path.join(f.root,'build/shared.txt')),before);
  await f.put('command-older','command dependency');await fs.utimes(path.join(f.root,'command-older'),1,1);await f.put('input-list.json','["value.txt","command-older"]');
  const commandAdded=f.run(['dtc','--json']);success(commandAdded);ran(commandAdded);assert.equal(await statTime(path.join(f.root,'build/shared.txt')),before);
  await f.put('input-list.json','["value.txt"]');await fs.rm(path.join(f.root,'command-older'));
  const commandRemoved=f.run(['dtc','--json']);success(commandRemoved);ran(commandRemoved);
  await f.put('value.txt','<&two');const changed=f.run(['build','a','-j','2','--json']);success(changed);ran(changed);assert.equal(await f.text(),'root|<&two');
  const current=await statTime(path.join(f.root,'build/shared.txt'));const last=f.run(['build','b','-j','2','--json']);success(last);assert.doesNotMatch(last.stderr,/DTC 生成/);assert.equal(await statTime(path.join(f.root,'build/shared.txt')),current);
  f.observations.push({result:'success',oldMtimeAddRemoveExecuted:true,commandAndBuildShare:true,noOp:true,contentChanged:true,producerKeyStable:true});
});

test('DTC real generation configuration remains a distinct shared producer',async t=>{
  const f=await fixture(t,'real-configuration');success(f.run(['build','a','b','-j','2','--json']));success(f.run(['dtc','--json']));
  const before=await f.text(),ownerBefore=await fs.readFile(path.join(f.root,'build/.jmake/ownership.json'),'utf8');
  const variants=[
    {name:'data-entry',value:{data:'other.mjs'}},
    {name:'metadata',value:{metadata:false}},
    {name:'global-escape',value:{escape:true}},
    {name:'template-selection',value:{tpl:[{files:['tpl/other.tpl'],out:'build/shared.txt'}]}},
    {name:'task-escape',value:{tpl:[{files:['tpl/base.tpl'],out:'build/shared.txt',escape:true}]}},
    {name:'wrapper',value:{tpl:[{files:['tpl/base.tpl'],out:'build/shared.txt',input_template:'wrapper'}]}},
    {name:'output-group',value:{tpl:[{files:['tpl/base.tpl'],out:'build/other.txt'}]}},
    {name:'debug-output-group',value:{debugDataOut:'build/other-debug.json'}},
  ];
  for(const variant of variants){await f.put('variant.json',JSON.stringify(variant.value));const result=f.run(['build','a','-j','2','--json']);conflict(result);assert.equal(await f.text(),before);assert.equal(await fs.readFile(path.join(f.root,'build/.jmake/ownership.json'),'utf8'),ownerBefore);f.observations.push({configuration:variant.name,code:result.status,oldOutputUnchanged:true,ownershipUnchanged:true});}
  const command=f.run(['dtc','--json']);conflict(command);assert.equal(await f.text(),before);
  await f.put('variant.json','{}');success(f.run(['build','a','-j','2','--json']));assert.equal(await f.text(),before);
});

test('DTC old persisted inputs-bearing keys use joint-owner upgrade or public clean', {skip:!legacy},async t=>{
  const f=await fixture(t,'legacy-keys');assert.match(f.run(['--version'],legacy).stdout,/0\.1\.0-dev\.3/);
  success(f.run(['build','a','b','-j','2','--json'],legacy));
  const one=f.run(['build','a','-j','2','--json']);conflict(one);assert.equal(await f.text(),'root|<&one');
  success(f.run(['build','a','b','-j','2','--json']));
  await f.put('old-after-upgrade','old');await fs.utimes(path.join(f.root,'old-after-upgrade'),1,1);await f.put('input-list.json','["value.txt","old-after-upgrade"]');success(f.run(['build','a','-j','2','--json']));
  const g=await fixture(t,'legacy-command-key');success(g.run(['build','a','b','-j','2','--json'],legacy));success(g.run(['dtc','--json'],legacy));
  conflict(g.run(['build','a','b','-j','2','--json']));success(g.run(['clean','--all','--json']));success(g.run(['build','a','b','-j','2','--json']));
  g.observations.push({legacyCommandOwnerRequiresClean:true});f.observations.push({singleOwnerRejected:true,jointOwnersUpgrade:true,postUpgradeInputEvolution:true});
});
