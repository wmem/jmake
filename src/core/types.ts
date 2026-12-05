export type Ref = string | {target: string; profile?: string | null};
export interface Paths {projectDir: string; buildRoot: string; targetDir?: string}
export interface Rule {inputs?: string[]; outputs: string[]; command: string[]; cwd?: string; env?: Record<string,string>; orderOnly?: string[]; depfile?: string; always?: boolean; restat?: boolean; preserveOnFailure?: boolean; producerKey?: string; pool?: string | {name:string; depth:number}; description?: string}
export interface ExecOptions {cwd?: string; env?: Record<string,string>; stdio?: 'inherit'|'pipe'; signal?: AbortSignal; allowFailure?: boolean}
export interface ExecResult {code: number; stdout: string; stderr: string}
export interface OptionSpec {type: 'string'|'boolean'|'number'; default?: string|boolean|number|(string|boolean|number)[]; repeatable?:boolean; required?: boolean; description?: string; alias?: string}
export interface Context {
 readonly parameters:Readonly<Record<string,any>>;
 /** 本次请求显式指定的构建并行度；未覆盖时各构建器读取自身默认配置。 */
 readonly jobs?:number;
 paths: Paths; name?: string; profile?: string|null; artifacts?: Record<string,string>;
 defaults?: Record<string,unknown>; config?: Record<string,any>; spec?: TargetSpec;
 options: Record<string,any>; args: string[]; signal: AbortSignal; update?: boolean;
 withProjectLock<T>(fn:()=>Promise<T>|T):Promise<T>;
 /** 显式派生独立构建根、图状态与请求上下文；不同名称可并行，同名互斥。 */
 isolateBuild(name:string):Context;
 target(ref: Ref): Readonly<Instance>; build(refs?: Ref[], options?: BuildOptions): Promise<BuildResult>;
 buildTransient(targets:Record<string,TargetSpec>,refs?:Ref[],options?:BuildOptions):Promise<BuildResult>;
 managed(rules: Rule[], options?: {owner?:string; outputs?:string[]} & BuildOptions): Promise<GraphResult>;
 use(name:string): Promise<any>; log(message: unknown): void;
 exec(program:string, args?:string[], options?:ExecOptions):Promise<ExecResult>;
}
export type Hook = (ctx:Context)=>void|Promise<void>;
export interface Resolved {outputs: string[]; artifacts?:Record<string,string>; rules?:Rule[]; metadata?:Record<string,any>}
export interface TargetSpec {default?:boolean; defaultProfile?:string; profiles?:Record<string,Record<string,any>>; deps?:Ref[]; dependencies?:(ctx:Context)=>Ref[]|Promise<Ref[]>; before?:Hook; after?:Hook; resolve?:(ctx:Context)=>Resolved|Promise<Resolved>; outputs?:string[]; artifacts?:Record<string,string>; rules?:Rule[]; metadata?:Record<string,any>; [key:string]:any}
export interface CommandResult<T=unknown> {kind:'jmake.command-result';code:number;data:T}
export interface CommandSpec {summary?:string; errorExitCode?:number; configKey?:string; options?:Record<string,OptionSpec>; run(ctx:Context, config?:any):unknown|Promise<unknown>}
export interface ConfigAPI {project(info:{name?:string; version?:string; buildRoot?:string}):void; defaults(options:Record<string,unknown>):void; use(name:string):Promise<any>; target(name:string,spec:TargetSpec):void; rule(spec:Rule):void; task(name:string,spec:Hook|CommandSpec):void; plugin(extension:((api:Pick<ConfigAPI,'rule'|'task'>)=>unknown)|{setup(api:Pick<ConfigAPI,'rule'|'task'>):unknown}):Promise<void>}
export interface Instance {key:string; name:string; profile:string|null; spec:TargetSpec; config:Record<string,any>; paths:Paths; dependencies:string[]; outputs:string[]; artifacts:Record<string,string>; metadata:Record<string,any>; resolved:boolean}
export interface Plan {projectDir:string; buildRoot:string; instances:Instance[]; rules:Rule[]; outputs:string[]}
export type OutputHandler=(channel:'stdout'|'stderr',text:string)=>void;
export interface BuildOptions {jobs?:number; verbose?:boolean; explain?:boolean; signal?:AbortSignal; parameters?:Readonly<Record<string,any>>;onOutput?:OutputHandler}
export interface GraphOptions extends BuildOptions {onInstanceReady?:(key:string)=>Promise<void>}
export interface EdgeResult {id:string; outputs:string[]; status:'success'|'failed'|'blocked'|'unknown'; error?:string}
export interface InstanceResult {key:string; name:string; profile:string|null; files:'success'|'failed'|'blocked'|'unknown'; lifecycle:'success'|'failed'|'blocked'|'not-started'|'unknown'; artifacts:Record<string,string>; metadata?:Record<string,any>; error?:string}
export interface GraphResult {status:'success'|'failed'|'cancelled'; edges:EdgeResult[]; instances?:Record<string,{files:InstanceResult['files']; lifecycle:InstanceResult['lifecycle']; error?:string}>; code:number}
export interface PreparedGraph {plan:Plan; ninjaFile:string; stateDir:string; [key:string]:any}
export interface BuildResult {requestId:string; status:'success'|'failed'|'cancelled'; projectDir:string; buildRoot:string; instances:InstanceResult[]; edges:EdgeResult[]}
export class BuildError extends Error {constructor(message:string, public result:BuildResult){super(message); this.name='BuildError'}}
