import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const extension=path.resolve(import.meta.dirname,'..'),repo=path.resolve(extension,'../..');
const cache=path.resolve(process.env.JTPL_HOST_CACHE??path.join(repo,'.cache/editor-host'));
const evidence=path.resolve(process.env.JTPL_HOST_EVIDENCE??path.join(repo,'evidence/g5-editor/host'));await fs.mkdir(evidence,{recursive:true});
const code=path.join(cache,'runtime/VSCode-linux-x64/bin/code'),xvfb=path.join(cache,'runtime/xvfb/usr/bin/Xvfb');
const desktop=path.join(cache,'runtime/VSCode-linux-x64/code');
const run=path.join(cache,'run-'+Date.now());await fs.mkdir(run,{recursive:true});
const profile=path.join(run,'user'),extensions=path.join(run,'extensions'),workspace=path.join(run,'workspace'),probe=path.join(run,'probe');
for(const directory of [profile,extensions,probe,path.join(workspace,'.vscode'),path.join(workspace,'tpl'),path.join(workspace,'lua'),path.join(run,'runtime')])await fs.mkdir(directory,{recursive:true,mode:0o700});
const settings={'files.associations':{'**/tpl/*.tpl':'jmake-js-template'},'[jmake-js-template]':{'editor.defaultFormatter':'jmake.vs-xtpl-js'},'security.workspace.trust.enabled':false,'extensions.autoCheckUpdates':false,'extensions.autoUpdate':false,'update.mode':'none','telemetry.telemetryLevel':'off','workbench.enableExperiments':false,'workbench.startupEditor':'none'};
await fs.mkdir(path.join(profile,'User'),{recursive:true});await fs.writeFile(path.join(profile,'User/settings.json'),JSON.stringify(settings,null,2));await fs.writeFile(path.join(workspace,'.vscode/settings.json'),JSON.stringify(settings,null,2));
await fs.writeFile(path.join(workspace,'tpl/board.h.tpl'),'{{ tem }}');await fs.writeFile(path.join(workspace,'lua/legacy.xtpl'),'{{ name }}');
await fs.writeFile(path.join(probe,'package.json'),JSON.stringify({name:'jtpl-isolated-host-tests',publisher:'local-test',version:'0.0.0',engines:{vscode:'^1.96.0'},main:'main.cjs',activationEvents:[]}));await fs.writeFile(path.join(probe,'main.cjs'),'exports.activate=()=>{};');
const env={...process.env,XDG_CACHE_HOME:path.join(run,'cache'),XDG_CONFIG_HOME:path.join(run,'config'),XDG_DATA_HOME:path.join(run,'data'),XDG_STATE_HOME:path.join(run,'state'),XDG_RUNTIME_DIR:path.join(run,'runtime'),JTPL_HOST_RESULT:path.join(evidence,'result.json'),JTPL_HOST_EXTENSIONS:extensions,JTPL_HOST_RUN_ID:path.basename(run)};
for(const key of ['VSCODE_IPC_HOOK_CLI','VSCODE_PID','VSCODE_CWD','VSCODE_NLS_CONFIG','ELECTRON_RUN_AS_NODE','VSCODE_GIT_IPC_HANDLE','VSCODE_AGENT_FOLDER','VSCODE_PORTABLE','DBUS_SESSION_BUS_ADDRESS'])delete env[key];
const commands=[];
async function execute(program,args,limit=120000){
 const child=spawn(program,args,{cwd:run,env,stdio:['ignore','pipe','pipe'],detached:true});let stdout='',stderr='';child.stdout.on('data',chunk=>stdout+=chunk);child.stderr.on('data',chunk=>stderr+=chunk);
 const timer=setTimeout(()=>{try{process.kill(-child.pid,'SIGKILL')}catch{}},limit);
 const[code,signal]=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve([code,signal]))});clearTimeout(timer);commands.push({program,args,code,signal,stdout,stderr});await fs.writeFile(path.join(evidence,'commands.json'),JSON.stringify(commands,null,2)+'\n');assert.equal(code,0,stdout+'\n'+stderr);return stdout;
}
const base=['--no-sandbox','--user-data-dir',profile,'--extensions-dir',extensions];
const old=process.env.JTPL_OLD_VSIX??'/home/mem/work/project/common/tools/xmake/vs-xtpl/artifacts/vs-xtpl-0.1.0.vsix';
const current=path.join(extension,'artifacts/vs-xtpl-js-0.1.0.vsix');
const artifacts=[];for(const file of [old,current])artifacts.push({file,bytes:(await fs.stat(file)).size,sha256:createHash('sha256').update(await fs.readFile(file)).digest('hex')});
const version=await execute(code,['--version']);await execute(code,[...base,'--install-extension',old,'--force']);await execute(code,[...base,'--install-extension',current,'--force']);const installed=await execute(code,[...base,'--list-extensions','--show-versions']);
const server=spawn(xvfb,['-displayfd','1','-screen','0','1280x800x24','-nolisten','tcp'],{cwd:run,env,stdio:['ignore','pipe','pipe']});let serverOutput='',serverError='';server.stdout.on('data',chunk=>serverOutput+=chunk);server.stderr.on('data',chunk=>serverError+=chunk);
try{
 const display=await new Promise((resolve,reject)=>{let interval;const finish=(error,value)=>{clearTimeout(timer);clearInterval(interval);error?reject(error):resolve(value)};const timer=setTimeout(()=>finish(new Error('Xvfb display startup timeout: '+serverError)),10000);server.once('error',error=>finish(error));server.once('exit',code=>finish(new Error('Xvfb exited '+code+': '+serverError)));interval=setInterval(()=>{const match=serverOutput.match(/^(\d+)\s*$/m);if(match)finish(undefined,':'+match[1])},50)});env.DISPLAY=display;
 // Launch Electron itself: bin/code intentionally detaches after dispatching a
 // window, so its exit code cannot certify Extension Host completion.
 await fs.rm(env.JTPL_HOST_RESULT,{force:true});
 await execute(desktop,[...base,'--disable-gpu','--disable-dev-shm-usage','--skip-welcome','--skip-release-notes','--disable-workspace-trust','--extensionDevelopmentPath='+probe,'--extensionTestsPath='+path.join(extension,'scripts/host-suite.cjs'),workspace]);
 const result=JSON.parse(await fs.readFile(env.JTPL_HOST_RESULT,'utf8'));assert.equal(result.runId,env.JTPL_HOST_RUN_ID);assert.equal(result.status,'success');
 await fs.writeFile(path.join(evidence,'environment.json'),JSON.stringify({version,installed,cache,run,display,artifacts,xvfb:{program:xvfb,stdout:serverOutput,stderr:serverError},globalProfileModified:false,systemPackagesInstalled:false,manualKeyboardAndThemeInspection:false},null,2)+'\n');console.log(JSON.stringify(result,null,2));
}finally{server.kill('SIGTERM');await fs.writeFile(path.join(evidence,'xvfb.log'),serverError)}
