// Optional developer evidence environment. No system install or global profile.
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const repo=path.resolve(import.meta.dirname,'../../..'),cache=path.resolve(process.env.JTPL_HOST_CACHE??path.join(repo,'.cache/editor-host'));
const evidence=path.join(repo,'evidence/g5-editor');await fs.mkdir(evidence,{recursive:true});await fs.mkdir(path.join(cache,'downloads'),{recursive:true});await fs.mkdir(path.join(cache,'runtime'),{recursive:true});
const assets=[
 {file:'vscode-1.96.0-linux-x64.tar.gz',url:'https://update.code.visualstudio.com/1.96.0/linux-x64/stable',sha256:'f35335d59b7c35f290bcb809e7a323cff217b66e6a40932b7697ddcc3db8761d'},
 {file:'xvfb_21.1.12-1ubuntu1.9_amd64.deb',url:'https://archive.ubuntu.com/ubuntu/pool/universe/x/xorg-server/xvfb_21.1.12-1ubuntu1.9_amd64.deb',sha256:'2011271eabcc2eb460e99995c5ef26e46633e87d04f570e305b62f178f7b452c'}
];
const commands=[];
function execute(program,args){const value=spawnSync(program,args,{encoding:'utf8',timeout:200000});commands.push({program,args,code:value.status,stdout:value.stdout,stderr:value.stderr});if(value.status!==0)throw Error(`${program} failed: ${value.stderr}`);return value.stdout}
const exists=async file=>{try{await fs.access(file);return true}catch{return false}};
for(const asset of assets){const file=path.join(cache,'downloads',asset.file);if(!await exists(file))execute('curl',['-fL','--connect-timeout','20','--max-time','180','--retry','2',asset.url,'-o',file]);const hash=createHash('sha256').update(await fs.readFile(file)).digest('hex');if(hash!==asset.sha256)throw Error('Unexpected archive hash '+asset.file);asset.bytes=(await fs.stat(file)).size}
const code=path.join(cache,'runtime/VSCode-linux-x64/code'),xvfb=path.join(cache,'runtime/xvfb/usr/bin/Xvfb');
if(!await exists(code))execute('tar',['-xzf',path.join(cache,'downloads',assets[0].file),'-C',path.join(cache,'runtime')]);
if(!await exists(xvfb)){await fs.mkdir(path.join(cache,'runtime/xvfb'),{recursive:true});execute('dpkg-deb',['-x',path.join(cache,'downloads',assets[1].file),path.join(cache,'runtime/xvfb')])}
const libraries={};for(const executable of [code,xvfb]){libraries[executable]=execute('ldd',[executable]);if(libraries[executable].includes('not found'))throw Error('Missing system runtime libraries; isolated preparation cannot proceed without them')}
await fs.writeFile(path.join(evidence,'host-prepare.json'),JSON.stringify({cache,assets,commands,libraries,systemInstallation:false,globalVSCodeModified:false},null,2)+'\n');console.log('Portable host ready: '+cache);
