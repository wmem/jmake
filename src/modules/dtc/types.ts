export interface TemplateTask {files:string[];out:string;escape?:boolean;input_template?:string}
export interface DTCConfig {data:string;tpl?:TemplateTask[];inputs?:string[];debugDataOut?:string;debugMatchOut?:string;metadata?:boolean;escape?:boolean}
export interface DataOptions {projectDir?:string;signal?:AbortSignal;metadata?:boolean;escape?:boolean}
export interface DataResult {tree:Record<string,any>;files:string[]}
