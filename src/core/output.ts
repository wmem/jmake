import {AsyncLocalStorage} from 'node:async_hooks';
import type {OutputHandler} from './types.js';
const outputs=new AsyncLocalStorage<OutputHandler>();
export const currentOutput=()=>outputs.getStore();
export function withOutput<T>(handler:OutputHandler|undefined,fn:()=>T):T{
 if(handler!==undefined&&typeof handler!=='function')throw Error('onOutput 必须是函数');
 const selected=handler??outputs.getStore();return selected?outputs.run(selected,fn):fn();
}
