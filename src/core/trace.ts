// Optional, request-local observation. Not exported as a product API or used as state.
import {appendFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {threadId} from 'node:worker_threads';

const output=process.env.JMAKE_TRACE_FILE;
export const traceEnabled=!!output;
const started=performance.now(),cpu=process.cpuUsage();
const spans=new Map<string,{calls:number;totalMs:number;maxMs:number;meta?:unknown}>();
const counts=new Map<string,number>();
const metrics=new Map<string,unknown>();
const noop=()=>{};
export function beginTrace(name:string,meta?:unknown):()=>void {
 if(!traceEnabled)return noop;
 const start=performance.now();let ended=false;
 return ()=>{if(ended)return;ended=true;const ms=performance.now()-start;
  const value=spans.get(name)??{calls:0,totalMs:0,maxMs:0};value.calls++;value.totalMs+=ms;value.maxMs=Math.max(value.maxMs,ms);if(meta!==undefined)value.meta=meta;spans.set(name,value);
 };
}
export function traceCount(name:string,n=1):void {if(traceEnabled)counts.set(name,(counts.get(name)??0)+n)}
export function traceMetric(name:string,value:unknown):void {if(traceEnabled)metrics.set(name,value)}
export function traceSync<T>(name:string,fn:()=>T):T {if(!traceEnabled)return fn();const end=beginTrace(name);try{return fn()}finally{end()}}
export function traceAsync<T>(name:string,fn:()=>Promise<T>):Promise<T> {
 if(!traceEnabled)return fn();const end=beginTrace(name);try{return fn().finally(end)}catch(error){end();throw error}
}
export function flushTrace():void {
 if(!output||(!spans.size&&!counts.size&&!metrics.size))return;
 const usage=process.cpuUsage(cpu),record={kind:'jmake.phase-trace',version:1,pid:process.pid,threadId,argv:process.argv,
  elapsedMs:performance.now()-started,cpuMs:{user:usage.user/1000,system:usage.system/1000},
  cpuScope:'process-wide since module load; Worker rows overlap and must not be summed',
  timing:'inclusive aggregated wall time; nested/concurrent phases must not be summed',
  spans:Object.fromEntries(spans),counts:Object.fromEntries(counts),metrics:Object.fromEntries(metrics)};
 try{appendFileSync(output,JSON.stringify(record)+'\n')}catch{} // observation cannot change a command's result
 spans.clear();counts.clear();metrics.clear();
}
if(traceEnabled)process.once('exit',flushTrace);
