import {AsyncLocalStorage} from 'node:async_hooks';
// The active call chain, rather than the origin of a borrowed Context, determines
// whether starting another lifecycle is legal. Managed file operations remain
// usable in Hook/Installer scopes and do not become recursive build requests.
const phases=new AsyncLocalStorage<string>();
export function withPhase<T>(phase:string,fn:()=>T):T{return phases.run(phase,fn)}
export function assertBuildAllowed():void{const phase=phases.getStore();if(phase)throw new Error(`Build requests are not allowed during active ${phase}`)}
export function assertManagedAllowed():void{const phase=phases.getStore();if(phase==='planning'||phase==='configuration')throw new Error(`Managed writes are not allowed during active ${phase}`)}
