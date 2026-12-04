import {beginTrace,traceAsync,traceSync,traceMetric,traceEnabled,flushTrace} from './core/trace.js';
import path from 'node:path';
import {withPathContext} from './core/paths.js';
import {readFile,copyFile,mkdir} from 'node:fs/promises';
import {loadProject} from './core/config.js';
import {CORE_COMMANDS,collectCommands,commandHelp,coreOptions,parseOptions} from './core/commands.js';
import {Registry} from './core/registry.js';
import {ModuleManager} from './core/modules.js';
import {Lifecycle} from './core/lifecycle.js';
import {prepareGraph,cleanGraph,validateGraph} from './core/graph.js';
import {withProjectLock} from './core/lock.js';
import {BuildError} from './core/types.js';
import {withBuildJobs} from './core/jobs.js';

const globalHelp=`Usage: jmake [-P DIR] <command> [options] [arguments]

Commands:
  install  Prepare declared modules and run installers
  build    Build targets or query their graph
  clean    Remove owned build outputs
  help     Show global or command help
  version  Show the installed version

  -P DIR       Use exactly this project directory
  -h, --help   Show help
  --version    Show version

Project Tasks and installed direct module Commands are available by name.
Use jmake help NAME for project command options.`;

function globals(argv:string[]):{projectDir:string;args:string[]} {
 let projectDir=process.cwd();const args:string[]=[];
 for(let i=0;i<argv.length;i++) {
  const token=argv[i];
  if(token==='--') {args.push(...argv.slice(i));break}
  if(token==='-P'||token==='--project') {const value=argv[++i];if(!value||value.startsWith('-'))throw new Error(`${token} requires a directory`);projectDir=path.resolve(value)}
  else if(token.startsWith('--project=')) {const value=token.slice(10);if(!value)throw new Error('--project requires a directory');projectDir=path.resolve(value)}
  else args.push(token);
 }
 return {projectDir,args};
}
function wantsHelp(args:string[]):boolean {const end=args.indexOf('--');return args.slice(0,end<0?undefined:end).some(arg=>arg==='--help'||arg==='-h')}
async function version():Promise<string> {return JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version}

export async function main(argv:string[]=process.argv.slice(2)):Promise<number> {
 const cwd=process.cwd();
 const finishTrace=beginTrace('cli.main');
 const originalWrite=process.stdout.write.bind(process.stdout);
 const json=argv.slice(0,argv.indexOf('--')<0?undefined:argv.indexOf('--')).some(arg=>arg==='--json'||arg==='--json=true');
 const print=(value:unknown)=>{const text=traceSync('cli.serialize',()=>`${typeof value==='string'?value:JSON.stringify(value)}\n`);if(traceEnabled)traceMetric('cli.outputBytes',Buffer.byteLength(text));traceSync('cli.write',()=>originalWrite(text))};
 if(json)process.stdout.write=process.stderr.write.bind(process.stderr) as typeof process.stdout.write;
 const controller=new AbortController();let interrupted=false,failureCode=1;
 const cancel=()=>{interrupted=true;controller.abort(new Error('Cancelled by SIGINT'))};
 const terminate=()=>{interrupted=true;controller.abort(new Error('Cancelled by SIGTERM'))};
 process.on('SIGINT',cancel);process.on('SIGTERM',terminate);
 try {
  const {projectDir,args}=globals(argv);
  return await withPathContext({projectDir,cwd},async()=>{
  let command=args[0]??'help',tail=args.slice(1);
  if(command==='--version'||command==='-V')command='version';
  if(command==='--help'||command==='-h')command='help';
  const core=(CORE_COMMANDS as readonly string[]).includes(command);
  if(command==='help'&&!tail.length) {print(globalHelp);return 0}
  if(core&&wantsHelp(tail)) {print(commandHelp(command,undefined,coreOptions[command]));return 0}
  if(command==='help'&&tail.length===1&&(CORE_COMMANDS as readonly string[]).includes(tail[0])) {print(commandHelp(tail[0],undefined,coreOptions[tail[0]]));return 0}
  if(command==='version') {const parsed=parseOptions(tail,coreOptions.version);if(parsed.args.length)throw new Error('version does not accept arguments');const value=await version();print(parsed.options.json?{version:value}:value);return 0}
  if(command.startsWith('-'))throw new Error(`Unknown global option ${command}`);
  const project=await traceAsync('cli.loadProject',()=>loadProject(projectDir));
  const modules=new ModuleManager(project.projectDir,project.exports);
  const registry=new Registry(project.projectDir,project.exports,name=>modules.use(name));
  const lifecycle=new Lifecycle(project.projectDir,project.exports,registry,modules,json,controller.signal);
  if(command==='install') {
   const {options,args:positionals}=parseOptions(tail,coreOptions.install);if(positionals.length)throw new Error('install does not accept arguments');
   if(options.list) {const state=await modules.list();print(options.json?state:JSON.stringify(state,null,2));return 0}
   const context=lifecycle.context('install');context.update=!!options.update;
   const result=await withProjectLock(project.projectDir,()=>modules.install(context),controller.signal);
   print(options.json?result:'Install complete');return 0;
  }
  await traceAsync('cli.configure',()=>registry.configure());
  if(command==='build') {
   const {options,args:refs}=parseOptions(tail,coreOptions.build);
   const queries=['list','show','plan','generate'].filter(mode=>options[mode]);
   if(queries.length>1)throw new Error('--list, --show, --plan, and --generate are mutually exclusive');
   if(options.output&&!options.generate)throw new Error('--output requires --generate');
   if(options.list) {
    if(refs.length)await traceAsync('cli.select',()=>registry.select(refs));
    const names=refs.length?new Set(refs.map(ref=>ref.split(':')[0])):undefined;
    const data=[...registry.targets].filter(([name])=>!names||names.has(name)).map(([name,spec])=>({name,default:spec.default!==false,defaultProfile:spec.defaultProfile??null,profiles:Object.keys(spec.profiles??{})}));
    print(options.json?data:data.map(target=>`${target.name}${target.defaultProfile?`:${target.defaultProfile}`:''}`).join('\n'));return 0;
   }
   if(queries.length) {
    const {instances,plan}=await withBuildJobs(options.jobs,async()=>{
     const instances=await traceAsync('cli.select',()=>registry.select(refs));
     const plan=await traceAsync('cli.resolve',()=>registry.resolve(instances));
     return {instances,plan};
    });
    if(options.show) {print(options.json?instances:JSON.stringify(instances,null,2));return 0}
    if(options.plan) {await validateGraph(plan);print(options.json?plan:JSON.stringify(plan,null,2));return 0}
    const ninjaFile=await withProjectLock(project.projectDir,async()=>{
     const graph=await prepareGraph(plan,{jobs:options.jobs,signal:controller.signal});
     if(!options.output)return graph.ninjaFile;
     const output=path.resolve(project.projectDir,options.output);await mkdir(path.dirname(output),{recursive:true});await copyFile(graph.ninjaFile,output);return output;
    },controller.signal);
    print(options.json?{ninjaFile}:ninjaFile);return 0;
   }
   const result=await lifecycle.build(refs,{jobs:options.jobs,verbose:options.verbose,explain:options.explain,signal:controller.signal});
   if(options.json)print(result);return 0;
  }
  if(command==='clean') {
   const {options,args:refs}=parseOptions(tail,coreOptions.clean);
   if(options.all&&refs.length)throw new Error('clean --all does not accept target arguments');
   if(options.all&&options['all-profiles'])throw new Error('--all and --all-profiles are mutually exclusive');
   const selected=refs.length?refs:[...registry.targets].filter(([,spec])=>spec.default!==false).map(([name])=>name);
   const keys=selected.map(ref=>{
    if(!/^[A-Za-z0-9_][A-Za-z0-9_.-]*(?::[A-Za-z0-9_.-]*)?$/.test(ref)||ref.split(':').some(part=>part==='.'||part==='..'))throw new Error(`Invalid clean target ${ref}`);
    if(options['all-profiles'])return ref.split(':')[0];
    if(ref.includes(':'))return ref;
    return `${ref}:${registry.targets.get(ref)?.defaultProfile??''}`;
   });
   if(!options.all&&!keys.length){if(options.json)print([]);return 0}
   const result=await withProjectLock(project.projectDir,()=>cleanGraph(project.projectDir,registry.buildRoot,keys,!!options.all),controller.signal);
   if(options.json)print(result??{status:'success'});return 0;
  }
  const commands=collectCommands(await modules.discover(),registry.tasks,project.filename);
  if(command==='help') {if(tail.length!==1)throw new Error('help accepts one command name');command=tail[0];tail=['--help']}
  const selected=commands.get(command);
  if(!selected)throw new Error(`Unknown command ${command} in ${project.filename}. Use help or install --list to inspect available modules.`);
  const declaredErrorCode=selected.spec.errorExitCode??1;
  if(!Number.isInteger(declaredErrorCode)||declaredErrorCode<1||declaredErrorCode>255)throw new Error('Invalid command errorExitCode');
  failureCode=declaredErrorCode;
  if(wantsHelp(tail)) {print(commandHelp(command,selected.spec,{json:{type:'boolean',description:'Write a JSON result'},...selected.spec.options}));return 0}
  const parsed=parseOptions(tail,{json:{type:'boolean'},...selected.spec.options});
  const context=lifecycle.context(selected.source.startsWith('Task')?'task':'command',undefined,parsed.options,parsed.args);
  const result=await selected.spec.run(context,selected.spec.configKey===undefined?undefined:project.exports[selected.spec.configKey]);
  let code=0,data=result,explicitResult=false;
  if(result!==null&&typeof result==='object'&&'kind' in result&&result.kind==='jmake.command-result'){
   if(!('code' in result)||!Number.isInteger(result.code)||Number(result.code)<0||Number(result.code)>255||!('data' in result))throw new Error('Invalid CommandResult code/data');
   code=Number(result.code);data=result.data;explicitResult=true;
  }
  if(json){
   const encoded=JSON.stringify(data===undefined?(explicitResult?null:{status:'success'}):data);
   if(encoded===undefined)throw new Error('Command result is not JSON serializable');
   originalWrite(encoded+'\n');
  }
  return interrupted?130:code;
  });
 } catch(error) {
  if(error instanceof BuildError) {if(json)print(error.result);process.stderr.write(`${error.message}\n`)}
  else {if(json)print({status:interrupted?'cancelled':'failed',error:error instanceof Error?error.message:String(error)});process.stderr.write(`${error instanceof Error?error.message:String(error)}\n`)}
  return interrupted?130:failureCode;
 } finally {
  process.removeListener('SIGINT',cancel);process.removeListener('SIGTERM',terminate);
  process.stdout.write=originalWrite as typeof process.stdout.write;
  finishTrace();flushTrace();
 }
}
