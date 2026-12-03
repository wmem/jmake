import test from 'node:test';
import assert from 'node:assert/strict';
import {splitCommand,resolveCommand} from '../../dist/modules/c/command.js';
import {requestParameters} from '../../dist/core/parameters.js';

test('包装命令只做参数分词，保留引号、空参数和转义，拒绝隐式 shell 操作',async()=>{
 assert.deepEqual(splitCommand(`env KEY='a b' "path with spaces/cc" -D'A=$x' ''`),['env','KEY=a b','path with spaces/cc','-DA=$x','']);
 assert.deepEqual(splitCommand('cc "a\\q" "a\\\\b"'),['cc','a\\q','a\\b']);
 for(const command of ['',"'cc",'cc\\','env $CC','cc; touch sentinel','cc | tee x','cc\n--version','cc\0'])assert.throws(()=>splitCommand(command));
 const resolved=await resolveCommand('env cc',process.cwd(),{});assert.match(resolved[0],/\/env$/);assert.deepEqual(resolved.slice(1),['cc']);
 await assert.rejects(resolveCommand([],process.cwd(),{}));
});

test('请求参数复制并递归冻结，拒绝循环或有状态对象',()=>{
 const input={linux:{kernelDir:'/kernel',extraSymbols:['a']}};const copied=requestParameters(input);input.linux.extraSymbols.push('b');assert.deepEqual(copied.linux.extraSymbols,['a']);
 assert.throws(()=>copied.linux.extraSymbols.push('c'),TypeError);assert.throws(()=>requestParameters({bad:new Date()}));assert.throws(()=>requestParameters({bad:undefined}));const cyclic={};cyclic.self=cyclic;assert.throws(()=>requestParameters(cyclic));
});
