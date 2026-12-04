import type {CommandSpec, Hook, OptionSpec} from './types.js';

export const CORE_COMMANDS=['install','build','clean','help','version'] as const;
export const coreOptions:Record<string,Record<string,OptionSpec>>={
 build:{jobs:{type:'number',alias:'j',description:'Maximum parallel actions'},verbose:{type:'boolean',alias:'v'},explain:{type:'boolean'},list:{type:'boolean'},show:{type:'boolean'},plan:{type:'boolean'},generate:{type:'boolean'},output:{type:'string'},json:{type:'boolean'}},
 clean:{all:{type:'boolean'},'all-profiles':{type:'boolean'},json:{type:'boolean'}},
 install:{list:{type:'boolean'},update:{type:'boolean'},json:{type:'boolean'}},help:{},version:{json:{type:'boolean'}}
};
export interface RegisteredCommand {name:string; source:string; spec:CommandSpec}
const reservedDomains=new Set(['install','default','beforeBuild','afterBuild']);
export function collectCommands(modules:Array<{name:string;module:any}>,tasks:Map<string,Hook|CommandSpec>,filename:string):Map<string,RegisteredCommand> {
 const candidates:RegisteredCommand[]=[];
 const errors:string[]=[];
 const domains=new Map<string,string>();
 for(const {name,module} of modules) {
  if(module.commands===undefined) continue;
  if(!module.commands||typeof module.commands!=='object'||Array.isArray(module.commands)) {errors.push(`${name}: commands must be an object`);continue}
  for(const [command,value] of Object.entries(module.commands)) {
   const spec=value as CommandSpec;
   if(!/^[A-Za-z][A-Za-z0-9_-]*$/.test(command)||!spec||typeof spec.run!=='function') {errors.push(`${name}: invalid command ${command}`);continue}
   if(spec.errorExitCode!==undefined&&(!Number.isInteger(spec.errorExitCode)||spec.errorExitCode<1||spec.errorExitCode>255))errors.push(`${name}:${command}: invalid errorExitCode`);
   if(spec.configKey!==undefined) {
    if(typeof spec.configKey!=='string'||!spec.configKey||reservedDomains.has(spec.configKey)) errors.push(`${name}:${command}: reserved or invalid configKey ${String(spec.configKey)}`);
    else {const prior=domains.get(spec.configKey);if(prior&&prior!==name) errors.push(`Configuration domain ${spec.configKey} is claimed by ${prior} and ${name}`);domains.set(spec.configKey,name)}
   }
   candidates.push({name:command,source:`module ${name}`,spec});
  }
 }
 for(const [name,task] of tasks) candidates.push({name,source:`Task in ${filename}`,spec:typeof task==='function'?{run:task}:task});
 const groups=new Map<string,RegisteredCommand[]>();
 for(const command of candidates) {const group=groups.get(command.name)??[];group.push(command);groups.set(command.name,group)}
 for(const [name,group] of groups) {
  const sources=group.map(c=>c.source);
  if((CORE_COMMANDS as readonly string[]).includes(name)) sources.unshift('Core');
  if(sources.length>1) errors.push(`Command ${name} conflicts: ${sources.join(', ')}`);
 }
 if(errors.length) throw new Error(`Command registration failed for ${filename}:\n${errors.join('\n')}`);
 return new Map(candidates.map(command=>[command.name,command]));
}

export function parseOptions(argv:string[],schema:Record<string,OptionSpec>={}):{options:Record<string,any>;args:string[]} {
 const options:Record<string,any>={}, args:string[]=[];
 const aliases=new Map<string,string>(),seen=new Set<string>();
 for(const [name,spec] of Object.entries(schema)) {
  if(!spec||!['string','number','boolean'].includes(spec.type)) throw new Error(`Invalid option specification --${name}`);
  if(spec.alias) {if(aliases.has(spec.alias)) throw new Error(`Duplicate option alias -${spec.alias}`);aliases.set(spec.alias,name)}
  if(spec.repeatable!==undefined&&typeof spec.repeatable!=='boolean')throw new Error(`Invalid repeatable option --${name}`);
  if(spec.default!==undefined)options[name]=spec.repeatable?(Array.isArray(spec.default)?[...spec.default]:[spec.default]):spec.default;
 }
 const convert=(name:string,value:string|boolean) => {
  const spec=schema[name];
  if(spec.type==='boolean') {if(value!==true&&value!==false&&value!=='true'&&value!=='false') throw new Error(`--${name} requires a boolean`);return value===true||value==='true'}
  if(typeof value!=='string') throw new Error(`--${name} requires a value`);
  if(spec.type==='number') {if(!value.trim()||!Number.isFinite(Number(value))) throw new Error(`--${name} requires a number`);return Number(value)}
  return value;
 };
 for(let i=0;i<argv.length;i++) {
  const token=argv[i];
  if(token==='--') {args.push(...argv.slice(i+1));break}
  if(!token.startsWith('-')||token==='-') {args.push(token);continue}
  let name:string, value:string|boolean|undefined;
  if(token.startsWith('--')) {const eq=token.indexOf('=');name=token.slice(2,eq<0?undefined:eq);if(eq>=0)value=token.slice(eq+1)}
  else {const short=token.slice(1,2);name=aliases.get(short)??'';if(token.length>2)value=token.slice(2)}
  if(!name||!Object.hasOwn(schema,name)) throw new Error(`Unknown option ${token}`);
  if(schema[name].type==='boolean'&&value===undefined) value=true;
  if(value===undefined) {value=argv[++i];if(value===undefined||value==='--'||value.startsWith('--')) throw new Error(`--${name} requires a value`)}
  const converted=convert(name,value);
  if(schema[name].repeatable){if(!seen.has(name))options[name]=[];(options[name]??=[]).push(converted)}else options[name]=converted;
  seen.add(name);
 }
 for(const [name,spec] of Object.entries(schema)) if(spec.required&&options[name]===undefined) throw new Error(`Missing required option --${name}`);
 if(options.jobs!==undefined&&(!Number.isSafeInteger(options.jobs)||options.jobs<1)) throw new Error('--jobs must be a positive safe integer');
 return {options,args};
}
export function commandHelp(name:string,spec:CommandSpec|undefined,schema:Record<string,OptionSpec>=spec?.options??{}):string {
 const lines=[`Usage: jmake ${name} [options] [arguments]`];
 if(spec?.summary)lines.push(spec.summary);
 lines.push('  -h, --help  Show help');
 for(const [key,opt] of Object.entries(schema)) lines.push(`  ${opt.alias?`-${opt.alias}, `:''}--${key}${opt.type==='boolean'?'':` <${opt.type}>`}${opt.required?' (required)':''}${opt.description?`  ${opt.description}`:''}${opt.default!==undefined?` [default: ${String(opt.default)}]`:''}`);
 return lines.join('\n');
}
