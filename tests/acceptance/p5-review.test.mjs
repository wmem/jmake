import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
const core=path.resolve(import.meta.dirname,'../..'),cli=path.join(core,'bin/jmake.mjs');
const packages=process.env.JMAKE_P5_PACKAGES??path.dirname(core);
const evidence=path.resolve(process.env.JMAKE_G4_EVIDENCE??path.join(core,'evidence/g4-review/independent'));
async function fixture(t,name){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),`jmake-p5-${name}-中文 '$-`));const records=[];
 const put=async(file,value)=>{await fs.mkdir(path.dirname(path.join(root,file)),{recursive:true});await fs.writeFile(path.join(root,file),value)};
 const run=async(program,args,options={})=>{const started=new Date().toISOString();const result=await new Promise((resolve,reject)=>{const child=spawn(program,args,{cwd:root,...options,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',v=>stdout+=v);child.stderr.on('data',v=>stderr+=v);child.on('error',reject);child.on('close',(code,signal)=>resolve({pid:child.pid,code,signal,stdout,stderr}))});records.push({program,args,cwd:root,started,finished:new Date().toISOString(),...result});return result};
 const cmd=args=>run(process.execPath,[cli,'-P',root,...args]);
 t.after(async()=>{const dest=path.join(evidence,name);await fs.mkdir(dest,{recursive:true});await fs.writeFile(path.join(dest,'commands.json'),JSON.stringify({root,records},null,2));});
 const install=async(name,source='tgz',extra='')=>{
  const dir=path.join(packages,name);
  const packageName='@wmem/'+name;let location;
  if(source==='git'){const r=ok(await run('git',['-C',dir,'rev-parse','HEAD']));location='git+file://'+dir+'#'+r.stdout.trim()}
  else{const r=ok(await run('npm',['pack',dir,'--pack-destination',root,'--json']));location=path.join(root,JSON.parse(r.stdout)[0].filename)}
  await put('jmake.js',`export const install={modules:{${JSON.stringify(packageName)}:${JSON.stringify(location)}}};${extra}`);ok(await cmd(['install','--json']));
  const entry=path.join(root,'.jmake/modules/node_modules',packageName,name==='jmake-pyocd'?'dist/index.js':'src/index.js');return import(pathToFileURL(entry).href);
 };
 return {root,put,run,cmd,install,save:async(name,value)=>{await fs.mkdir(path.join(evidence,name),{recursive:true});await fs.writeFile(path.join(evidence,name,'observations.json'),JSON.stringify(value,null,2))}};
}
function ok(r){assert.equal(r.code,0,r.stdout+r.stderr);return r}
const bytes=async(p)=>fs.readFile(p),hash=b=>createHash('sha256').update(b).digest('hex');
test('FW installed fixed Git byte APIs match v0.2.0 goldens and independent C bspatch',async t=>{
 const f=await fixture(t,'firmware-git-protocol'),api=await f.install('jmake-firmware','git');const gold=path.join(packages,'jmake-firmware/tests/golden');const old=await bytes(path.join(gold,'old.bin')),next=await bytes(path.join(gold,'new.bin'));
 for(const compression of ['none','lz4']){assert.deepEqual(api.makeUpgradeImage(next,{compression}),await bytes(path.join(gold,'upgrade-'+compression+'.bin')));assert.deepEqual(api.makeDiffImage(old,next,{compression}),await bytes(path.join(gold,'diff-'+compression+'.bin')))}
 const manifest=JSON.parse(await fs.readFile(path.join(gold,'manifest.json')));for(const [name,entry] of Object.entries(manifest.files))assert.equal(hash(await bytes(path.join(gold,name))),entry.sha256);
 const patch=api.diffBsdiff(old,next);await f.put('old.bin',old);await f.put('patch.bin',patch);const ref=path.join(packages,'jmake-firmware/tests/reference');ok(await f.run('cc',['-std=c11','-Wall','-Wextra','-Werror','-I',ref,path.join(ref,'driver.c'),path.join(ref,'bsdiff.c'),path.join(ref,'bspatch.c'),'-o','bspatch']));ok(await f.run(path.join(f.root,'bspatch'),['patch','old.bin','patch.bin','restored.bin',String(next.length)]));assert.deepEqual(await bytes(path.join(f.root,'restored.bin')),next);
 const header=api.decodeHeader(api.makeUpgradeImage(next));assert.equal(header.type_arg,0);assert.equal(api.layout('upgrade').fixedSize,64);assert.equal(api.encodeHeader('upgrade',{...header,type_arg:123}).readUInt32LE(40),123);await f.save('firmware-git-protocol',{manifest,installedInclude:api.includeDir,patchBytes:patch.length,restoredSha256:hash(next)});
});
test('FW tgz Command and shared Profile Rules preserve prior output on failure without success roles',async t=>{
 const f=await fixture(t,'firmware-managed');await f.install('jmake-firmware','tgz',`export const firmware={jobs:{release:{operation:'upgrade',input:'app.bin',output:'build/release.bin'}}};export default async({target,rule,use})=>{const r=(await use('@wmem/jmake-firmware')).upgradeRule({input:'app.bin',output:'build/shared.bin'},{projectDir:${JSON.stringify(f.root)}});rule(r);target('pkg',{profiles:{a:{},b:{}},outputs:r.outputs})};export const beforeBuild=()=>{throw Error('HOOK_MUST_NOT_RUN_FOR_COMMAND')};`);
 const app=await bytes(path.join(packages,'jmake-firmware/tests/golden/new.bin'));await f.put('app.bin',app);ok(await f.cmd(['firmware','release','--json']));const prior=await bytes(path.join(f.root,'build/release.bin')),s=await fs.stat(path.join(f.root,'build/release.bin'),{bigint:true});await f.put('app.bin',Buffer.alloc(2));const bad=await f.cmd(['firmware','release','--json']);assert.notEqual(bad.code,0);assert.deepEqual(await bytes(path.join(f.root,'build/release.bin')),prior);assert.equal((await fs.stat(path.join(f.root,'build/release.bin'),{bigint:true})).mtimeNs,s.mtimeNs);assert.doesNotMatch(bad.stdout,/"status":"success"/);
 const config=await fs.readFile(path.join(f.root,'jmake.js'),'utf8');await f.put('jmake.js',config.replace("export const beforeBuild=()=>{throw Error('HOOK_MUST_NOT_RUN_FOR_COMMAND')};",''));await f.put('app.bin',app);ok(await f.cmd(['build','pkg:a','pkg:b','-j','4','--json']));const before=await fs.stat(path.join(f.root,'build/shared.bin'),{bigint:true});ok(await f.cmd(['build','pkg:b','pkg:a','-j','4','--json']));assert.equal((await fs.stat(path.join(f.root,'build/shared.bin'),{bigint:true})).mtimeNs,before.mtimeNs);
});
test('FW malformed headers/product/diff/LZ4 reject and run filling preserves bytes outside reservation',async t=>{
 const f=await fixture(t,'firmware-invalid'),api=await f.install('jmake-firmware');const raw=await bytes(path.join(packages,'jmake-firmware/tests/golden/new.raw'));const output=api.fillRunImage(raw,{addr:0x8004000,version:2,identifier:'independent',platform:'TEST'},{headerCapacity:128});assert.deepEqual(output.subarray(0,1024),raw.subarray(0,1024));assert.deepEqual(output.subarray(1152),raw.subarray(1152));for(const capacity of [0,44,100000])assert.throws(()=>api.fillRunImage(raw,{addr:0x8004000,version:2,identifier:'x',platform:'TEST'},{headerCapacity:capacity}));
 const up=api.makeUpgradeImage(output,{compression:'lz4',maxDistance:256}),h=api.decodeHeader(up);const damaged=Buffer.from(up);damaged[damaged.length-1]^=1;assert.throws(()=>api.inspectBytes(damaged),/CRC/);assert.throws(()=>api.inspectBytes(Buffer.concat([api.encodeHeader('upgrade',{...h,type_arg:0}),up.subarray(h.magic.size)])),/distance/);assert.throws(()=>api.encodeProduct({'x=y':'bad'}));assert.throws(()=>api.patchBsdiff(raw,Buffer.alloc(7),raw.length));
});
const pyConfig={chip:'offline-only',image:{file:'image.bin',format:'bin',address:0x8000000},memory:{start:0x8000000,size:4}};
test('PY tgz CLI check validates BIN full range and empty files before backend import or hooks',async t=>{
 const f=await fixture(t,'pyocd-bin'),api=await f.install('jmake-pyocd','tgz',`export const pyocd=${JSON.stringify(pyConfig)};export const beforeBuild=()=>{throw Error('NO_HOOK')}`);await f.put('image.bin',Buffer.from([1,2,3,4]));let r=JSON.parse(ok(await f.cmd(['pyocd','flash','--check','--json'])).stdout);assert.equal(r.status,'PASS');assert.deepEqual(r.segments,[{address:0x8000000,size:4}]);const bad=await f.cmd(['pyocd','flash','--check','--address',String(0x8000001),'--json']);assert.notEqual(bad.code,0);assert.match(bad.stdout,/超出配置/);assert.doesNotMatch(bad.stdout,/No module named/);await f.put('image.bin','');await assert.rejects(api.flash(pyConfig,{projectDir:f.root}),/镜像为空/);
});
function elf(bits,big,{paddr=0x8000000,vaddr=0x9000000,length=4,memsize=4,kind=1}={}){const x=Buffer.alloc(bits===32?88:124),write=(offset,value,width)=>{if(width===8)(big?x.writeBigUInt64BE:x.writeBigUInt64LE).call(x,BigInt(value),offset);else(big?x.writeUInt32BE:x.writeUInt32LE).call(x,value,offset)},w16=(o,v)=>(big?x.writeUInt16BE:x.writeUInt16LE).call(x,v,o);x.set([127,69,76,70,bits===32?1:2,big?2:1,1]);if(bits===32){write(28,52,4);w16(42,32);w16(44,1);[kind,84,vaddr,paddr,length,memsize,5,4].forEach((v,i)=>write(52+i*4,v,4));x.set([9,8,7,6],84)}else{write(32,64,8);w16(54,56);w16(56,1);write(64,kind,4);write(68,5,4);[120,vaddr,paddr,length,memsize,4].forEach((v,i)=>write(72+i*8,v,8));x.set([9,8,7,6],120)}return x}
test('PY fixed Git ELF32/64 both endianness use physical PT_LOAD, reject truncated/empty/last-byte out of range',async t=>{
 const f=await fixture(t,'pyocd-elf'),api=await f.install('jmake-pyocd','git');for(const bits of [32,64])for(const big of [false,true]){const cfg={...pyConfig,image:'image.elf'};await f.put('image.elf',elf(bits,big));assert.deepEqual((await api.check(cfg,{projectDir:f.root})).segments,[{address:0x8000000,size:4}]);for(const options of [{paddr:0x8000001},{length:0},{length:5},{kind:4},{memsize:3}]){await f.put('image.elf',elf(bits,big,options));await assert.rejects(api.check(cfg,{projectDir:f.root}))}await f.put('image.elf',elf(bits,big).subarray(0,30));await assert.rejects(api.check(cfg,{projectDir:f.root}),/截断/)}
});
test('PY worker credentials reject same request ID with wrong operation rather than signing flash success',async t=>{
 const f=await fixture(t,'pyocd-operation'),api=await f.install('jmake-pyocd');await f.put('image.bin',Buffer.from([1,2,3,4]));const context={projectDir:f.root,exec:async(program,args)=>{const request=JSON.parse(await fs.readFile(args[args.indexOf('--config')+1]));return {code:0,stdout:'JMAKE_RESULT '+JSON.stringify({request_id:request.request_id,operation:'reset',status:'PASS'})+'\n',stderr:''}}};await assert.rejects(api.flash(pyConfig,context),/操作|operation|身份/);
});
test('PY worker FAIL probes with exit zero cannot become successful result',async t=>{
 const f=await fixture(t,'pyocd-probes-receipt'),api=await f.install('jmake-pyocd');const context={projectDir:f.root,exec:async(program,args)=>{const request=JSON.parse(await fs.readFile(args[args.indexOf('--config')+1]));return {code:0,stdout:'JMAKE_RESULT '+JSON.stringify({request_id:request.request_id,operation:'probes',status:'FAIL',error:'injected backend failure'})+'\n',stderr:''}}};await assert.rejects(api.probes({},context));
});
test('PY validation blocks cache/connect/target conflicts before exec, unknown receipt cannot reuse PASS report',async t=>{
 const f=await fixture(t,'pyocd-receipts'),api=await f.install('jmake-pyocd');let calls=0;const ctx={projectDir:f.root,exec:async(program,args)=>{calls++;const request=JSON.parse(await fs.readFile(args[args.indexOf('--config')+1]));const dir=path.join(request.report_dir,'flash-'+request.request_id);await fs.mkdir(dir,{recursive:true});await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({request_id:request.request_id,operation:'flash',status:'PASS'}));return {code:0,stdout:'lost receipt\n',stderr:''}}};
 for(const config of [{...pyConfig,connect:'halt'},{...pyConfig,pyocd:{'cache.enable_memory':true}},{...pyConfig,pyocd:{target_override:'other'}}])await assert.rejects(api.verify(config,ctx));assert.equal(calls,0);await f.put('image.bin',Buffer.from([1,2,3,4]));await assert.rejects(api.flash(pyConfig,ctx),e=>e.result.status==='UNKNOWN'&&e.result.physical_status==='PASS');assert.equal(calls,1);assert.deepEqual(await fs.readdir(path.join(f.root,'build/pyocd/.requests')),[]);
});
test('TTY installed tgz settings use explicit/CLI precedence, defaults and no implicit session for help',async t=>{
 const f=await fixture(t,'console-settings'),api=await f.install('jmake-console','tgz',`export const console={settings(){throw Error('LAZY_MUST_NOT_RUN')}};`);ok(await f.cmd(['console','--help']));let calls=0;assert.deepEqual(await api.resolveSettings({port:'project',baud:19200,settings:()=>{calls++;return {port:'env',baud:9600}}},{port:'cli'}),{port:'cli',baud:19200,keepConfiguration:false});assert.equal(calls,1);assert.equal((await api.resolveSettings({port:'x'})).baud,115200);for(const baud of ['', ' 9600','9e3','-1',1.5])await assert.rejects(api.resolveSettings({port:'x',baud}));for(const args of [['--json'],['--bogus'],['extra']])assert.notEqual((await f.cmd(['console',...args])).code,0);
});
test('FW explicit API fills unowned input in place and refuses to overwrite another managed owner',async t=>{
 const f=await fixture(t,'firmware-inplace');await f.install('jmake-firmware','tgz',`export default async({task,use})=>{const fw=await use('@wmem/jmake-firmware');task('fill',ctx=>fw.fillRunHeader({input:'build/inplace.bin',output:'build/inplace.bin',info:{addr:0x8004000,version:2,identifier:'GOLDEN',platform:'KY3133_B00;TEST'},headerCapacity:128},ctx));task('foreign',ctx=>ctx.managed([{inputs:['raw.bin'],outputs:['build/foreign.bin'],command:['cp','raw.bin','build/foreign.bin']}],{owner:'other'}));task('reject',ctx=>fw.fillRunHeader({input:'build/foreign.bin',output:'build/foreign.bin',info:{addr:0x8004000,version:2,identifier:'GOLDEN',platform:'KY3133_B00;TEST'},headerCapacity:128},ctx))}`);
 const gold=path.join(packages,'jmake-firmware/tests/golden');await f.put('build/inplace.bin',await bytes(path.join(gold,'new.raw')));ok(await f.cmd(['fill','--json']));assert.deepEqual(await bytes(path.join(f.root,'build/inplace.bin')),await bytes(path.join(gold,'new.bin')));ok(await f.cmd(['fill','--json']));await f.put('raw.bin',await bytes(path.join(gold,'new.raw')));ok(await f.cmd(['foreign','--json']));const before=await bytes(path.join(f.root,'build/foreign.bin'));const blocked=await f.cmd(['reject','--json']);assert.notEqual(blocked.code,0);assert.match(blocked.stderr,/producer conflict/);assert.deepEqual(await bytes(path.join(f.root,'build/foreign.bin')),before);
});
const ptyScript=String.raw`
import os,sys,pty,termios,fcntl,signal,subprocess,select,time,json,copy,ctypes
ctypes.CDLL(None).prctl(36,1,0,0,0)
cli,project,mode=sys.argv[1:]
def attrs(fd): return termios.tcgetattr(fd)
def plain(a): return a[:6]+[[v[0] if isinstance(v,bytes) else v for v in a[6]]]
def start(port):
 lm,ls=pty.openpty();before=attrs(ls)
 def control():
  os.setsid();fcntl.ioctl(0,termios.TIOCSCTTY,0);os.tcsetpgrp(0,os.getpgrp())
 p=subprocess.Popen(['node',cli,'-P',project,'console','--port',port],stdin=ls,stdout=ls,stderr=subprocess.PIPE,preexec_fn=control)
 return p,lm,ls,before
def ready(p):
 out=b'';deadline=time.monotonic()+5
 while b'Ctrl+C exits' not in out and time.monotonic()<deadline:
  if select.select([p.stderr],[],[],.1)[0]:
   b=os.read(p.stderr.fileno(),4096);out+=b
   if not b: break
 assert b'Ctrl+C exits' in out,(p.poll(),out)
 return out
def read(fd,n):
 out=b'';deadline=time.monotonic()+5
 while len(out)<n and time.monotonic()<deadline:
  if select.select([fd],[],[],.1)[0]: out+=os.read(fd,n-len(out))
 assert len(out)==n,(n,len(out),out)
 return out
sm,ss=pty.openpty();old=attrs(ss);expected=copy.deepcopy(old);expected[2]&=~(termios.HUPCL|termios.CRTSCTS)
port=os.ttyname(ss);p,lm,ls,local=start(port);diagnostic=ready(p)
monitor=int(open(f'/proc/{p.pid}/task/{p.pid}/children').read().split()[0]);pump=int(open(f'/proc/{monitor}/task/{monitor}/children').read().split()[0])
try:
 assert os.tcgetpgrp(lm)==p.pid and os.getpgid(pump)==p.pid
 remote=bytes(range(256));os.write(sm,remote);assert read(lm,256)==remote
 if mode=='local':
  os.write(lm,b'\x00ABC\xff\x03DROP');assert read(sm,5)==b'\x00ABC\xff';assert not select.select([sm],[],[],.1)[0]
 elif mode=='lock':
  alias=os.path.join(project,'serial-alias');os.symlink(port,alias)
  q,qm,qs,qbefore=start(alias)
  try:
   assert q.wait(timeout=5)!=0;error=q.stderr.read();assert b'busy' in error or b'locked' in error or b'use' in error,error;assert attrs(qs)==qbefore
  finally: os.close(qm);os.close(qs)
  os.write(lm,b'\x03')
 elif mode=='disconnect': os.close(sm);sm=None
 elif mode in ['SIGINT','SIGTERM']: os.kill(p.pid,getattr(signal,mode))
 else: os.kill({'node':p.pid,'monitor':monitor,'pump':pump}[mode],signal.SIGKILL)
 code=p.wait(timeout=6);deadline=time.monotonic()+5
 while attrs(ls)!=local and time.monotonic()<deadline: time.sleep(.01)
 assert attrs(ls)==local,('local not restored',mode,plain(attrs(ls)),plain(local))
 if mode!='disconnect': assert attrs(ss)==expected,('serial not restored',mode,plain(attrs(ss)),plain(expected))
 assert code==0 if mode in ['local','lock'] else code!=0,(mode,code)
 for child in [monitor,pump]:
  deadline=time.monotonic()+5
  while os.path.exists(f'/proc/{child}') and time.monotonic()<deadline:
   try: os.waitpid(child,os.WNOHANG)
   except ChildProcessError: pass
   time.sleep(.01)
  assert not os.path.exists(f'/proc/{child}'),('leftover',child)
 if mode!='disconnect':
  q,qm,qs,qbefore=start(port)
  try: ready(q);os.write(qm,b'\x03');assert q.wait(timeout=5)==0;assert attrs(qs)==qbefore
  finally:
   if q.poll() is None: q.kill();q.wait()
   os.close(qm);os.close(qs)
 print(json.dumps({'mode':mode,'code':code,'node':p.pid,'monitor':monitor,'pump':pump,'diagnostic':diagnostic.decode(),'localBefore':plain(local),'localAfter':plain(attrs(ls)),'serialBefore':plain(old),'serialAfter':None if mode=='disconnect' else plain(attrs(ss)),'remoteBytes':256,'reopened':mode!='disconnect'}))
finally:
 if p.poll() is None: p.kill();p.wait()
 for fd in [lm,ls,sm,ss]:
  if fd is not None:
   try:os.close(fd)
   except OSError:pass
`;
for(const mode of ['local','lock','SIGINT','SIGTERM','node','monitor','pump','disconnect'])test('TTY independent fixed Git foreground PTY '+mode+' restores attributes and owns all bytes',async t=>{
 const f=await fixture(t,'console-pty-'+mode);await f.install('jmake-console','git');await f.put('pty_driver.py',ptyScript);const r=ok(await f.run('python3',['pty_driver.py',cli,f.root,mode]));await f.save('console-pty-'+mode,JSON.parse(r.stdout));
});
test('FW v0.2.0 read-only tag extraction regenerates all golden bytes independently',async t=>{
 const f=await fixture(t,'firmware-old-goldens');const old=process.env.JMAKE_OLD_FIRMWARE??'/home/mem/work/project/common/tools/xmake/x-firmware';await f.put('generator.lua',await bytes(path.join(packages,'jmake-firmware/tests/generate-golden.lua')));ok(await f.run('git',['-C',old,'archive','v0.2.0','--output',path.join(f.root,'old.tar')]));await fs.mkdir(path.join(f.root,'old'));ok(await f.run('tar',['-xf','old.tar','-C','old']));ok(await f.run('xmake',['lua',path.join(f.root,'generator.lua'),path.join(f.root,'old'),path.join(f.root,'regenerated')]));const manifest=JSON.parse(await fs.readFile(path.join(packages,'jmake-firmware/tests/golden/manifest.json')));for(const [name,entry] of Object.entries(manifest.files))assert.equal(hash(await bytes(path.join(f.root,'regenerated',name))),entry.sha256,name);await f.save('firmware-old-goldens',manifest);
});
test('FW in-place retry snapshots the recovered committed input after post-publication CLI death',async t=>{
 const f=await fixture(t,'firmware-inplace-recovery'),api=await f.install('jmake-firmware','tgz',`export default async({task,use})=>{const fw=await use('@wmem/jmake-firmware');task('compress',ctx=>fw.compressFile({input:'build/image.bin',output:'build/image.bin',maxDistance:65535},ctx))}`);await f.put('build/image.bin',Buffer.from('recovery-source-'.repeat(1000)));ok(await f.cmd(['compress','--json']));const committed=await bytes(path.join(f.root,'build/image.bin')),expected=api.compressLz4(committed,65535);const marker=path.join(f.root,'paused');const child=spawn(process.execPath,[cli,'-P',f.root,'compress','--json'],{cwd:f.root,env:{...process.env,JMAKE_FIRMWARE_TEST_PAUSE:'afterPublish',JMAKE_FIRMWARE_TEST_MARKER:marker},stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);const closed=new Promise(resolve=>child.on('close',(code,signal)=>resolve({code,signal})));t.after(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL')});let writer;for(let i=0;i<500;i++){try{writer=Number(await fs.readFile(marker));break}catch{}await delay(10)}assert.ok(writer,'writer must reach publication');const candidate=await bytes(path.join(f.root,'build/image.bin'));assert.deepEqual(candidate,expected);child.kill('SIGKILL');assert.equal((await closed).signal,'SIGKILL');ok(await f.cmd(['compress','--json']));const actual=await bytes(path.join(f.root,'build/image.bin'));await f.save('firmware-inplace-recovery',{writer,killedCommand:{program:process.execPath,args:[cli,'-P',f.root,'compress','--json'],cwd:f.root,pid:child.pid,code:child.exitCode,signal:child.signalCode,environment:{JMAKE_FIRMWARE_TEST_PAUSE:'afterPublish',JMAKE_FIRMWARE_TEST_MARKER:marker}},stdout,stderr,committedSha:hash(committed),candidateSha:hash(candidate),expectedSha:hash(expected),actualSha:hash(actual),actualBytes:actual.length,expectedBytes:expected.length,committedHex:committed.toString('hex'),candidateHex:candidate.toString('hex'),expectedHex:expected.toString('hex'),actualHex:actual.toString('hex')});assert.deepEqual(actual,expected);
});
const workerScript=String.raw`
import sys,json,importlib.util,types,pathlib
worker_file,request_file,operation,mode=sys.argv[1:]
spec=importlib.util.spec_from_file_location('review_worker',worker_file);w=importlib.util.module_from_spec(spec);spec.loader.exec_module(w)
c=json.loads(pathlib.Path(request_file).read_text());events=[];data=pathlib.Path(c['artifacts']['bin']).read_bytes();start=c['download']['address']
class Target:
 def reset_and_halt(self):events.append('reset_and_halt')
 def halt(self):events.append('halt')
 def reset(self):events.append('reset')
 def read_memory_block8(self,address,size):
  events.append(['read',address,size]);b=list(data[address-start:address-start+size]);assert len(b)==size
  if mode=='mismatch':b[0]^=1
  return b
class Session:
 target=Target()
 def __enter__(self):events.append('open');return self
 def __exit__(self,*exc):events.append('close')
class Connector:
 @staticmethod
 def get_all_connected_probes(**kwargs):events.append(['enumerate',kwargs]);return [types.SimpleNamespace(unique_id='OFFLINE-REVIEW',description='fake')]
 @staticmethod
 def session_with_chosen_probe(**kwargs):events.append(['connect',kwargs]);assert kwargs['connect_mode']==('halt' if operation=='flash' else 'attach');return Session()
class Programmer:
 def __init__(self,session,**kwargs):events.append(['program-options',kwargs]);assert kwargs['chip_erase']=='sector'
 def program(self,filename,**kwargs):events.append(['program',filename,kwargs])
try:r=w.execute(c,operation,connector=Connector,programmer=Programmer);code=0
except w.OperationError as e:r=e.result;code=e.code
assert 'close' in events
if operation in ['verify','readback']:
 assert all(not isinstance(v,list) or v[0] not in ['program','program-options'] for v in events)
 assert all(v not in ['halt','reset','reset_and_halt'] for v in events if isinstance(v,str))
if mode=='mismatch':
 assert code and r['status']=='FAIL';assert r['attempts'][0]['first_mismatch_address']==start
else:assert r['status']=='PASS'
r['request_id']=c['request_id'];r['operation']=operation;r['review_events']=events
print('JMAKE_RESULT '+json.dumps(r));sys.exit(code)
`;
test('PY installed real worker with independent fake connector performs reads, flash and failure cleanup',async t=>{
 const f=await fixture(t,'pyocd-worker'),api=await f.install('jmake-pyocd');await f.put('image.bin',Buffer.from([1,2,3,4]));await f.put('offline_worker.py',workerScript);
 for(const operation of ['verify','readback','flash'])for(const mode of ['good','mismatch']){const ctx={projectDir:f.root,exec:async(program,args)=>f.run('python3',['offline_worker.py',args[1],args[3],args[4],mode])};
  if(mode==='mismatch')await assert.rejects(api.execute(operation,pyConfig,ctx),e=>e.result.status==='FAIL'&&e.result.attempts[0].first_mismatch_address===0x8000000);else{const r=await api.execute(operation,pyConfig,ctx);assert.equal(r.status,'PASS');assert.ok(r.review_events.some(e=>Array.isArray(e)&&e[0]==='read'));assert.equal(r.attempts[0].verified,true)}}
});
test('PY real prepared SDK interfaces are importable without enumeration or probe connection',async t=>{
 const f=await fixture(t,'pyocd-sdk');const python=process.env.JMAKE_PYOCD_REVIEW_PYTHON??'/home/mem/work/project/common/tools/jmake/work/.cache/pyocd-venv/bin/python3';const r=ok(await f.run(python,['-B','-c',`import pyocd,inspect,json;from pyocd.core.session import Session;from pyocd.core.helpers import ConnectHelper;from pyocd.flash.file_programmer import FileProgrammer;print(json.dumps({'version':pyocd.__version__,'Session':str(inspect.signature(Session)),'program':str(inspect.signature(FileProgrammer.program)),'connect':str(inspect.signature(ConnectHelper.session_with_chosen_probe)),'hardwareCalls':0}))`]));const result=JSON.parse(r.stdout);assert.equal(result.version,'0.46.1');assert.match(result.program,/file/);await f.save('pyocd-sdk',result);
});
test('PY standalone cancellation drains worker process group and never signs lost physical PASS receipt',async t=>{
 const f=await fixture(t,'pyocd-cancel'),api=await f.install('jmake-pyocd');await f.put('image.bin',Buffer.from([1,2,3,4]));await f.put('fake-python',String.raw`#!/usr/bin/env python3
import os,sys,json,pathlib,signal,time,subprocess
request=pathlib.Path(sys.argv[sys.argv.index('--config')+1]);c=json.loads(request.read_text());signal.signal(signal.SIGTERM,signal.SIG_IGN)
report=pathlib.Path(c['report_dir'])/('flash-'+c['request_id']);report.mkdir();(report/'result.json').write_text(json.dumps({'request_id':c['request_id'],'operation':'flash','status':'PASS'}))
child=subprocess.Popen([sys.executable,'-c',"import time,signal;signal.signal(signal.SIGTERM,signal.SIG_IGN);time.sleep(60)"],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
pathlib.Path('entered.json').write_text(json.dumps({'worker':os.getpid(),'child':child.pid,'request':str(request)}))
while True:time.sleep(.05)
`);await fs.chmod(path.join(f.root,'fake-python'),0o700);const abort=new AbortController();const running=api.flash({...pyConfig,python:path.join(f.root,'fake-python')},{projectDir:f.root,signal:abort.signal});const caught=running.then(()=>({success:true}),error=>({error}));let entered;
 for(let i=0;i<500;i++){try{entered=JSON.parse(await fs.readFile(path.join(f.root,'entered.json')));break}catch{}await delay(10)}assert.ok(entered);abort.abort();const {error,success}=await caught;assert.equal(success,undefined);assert.equal(error.code,130);assert.equal(error.result.status,'CANCELLED');assert.equal(error.result.physical_status,'PASS');assert.deepEqual(await fs.readdir(path.join(f.root,'build/pyocd/.requests')),[]);
 const states={};for(const pid of [entered.worker,entered.child]){let state;for(let i=0;i<300;i++){try{state=(await fs.readFile('/proc/'+pid+'/stat','utf8')).split(') ')[1].split(' ')[0]}catch{state='gone'}if(state==='gone'||state==='Z')break;await delay(10)}states[pid]=state;assert.ok(state==='gone'||state==='Z','worker group must be inactive')}await f.save('pyocd-cancel',{entered,states,status:error.result.status,physical_status:error.result.physical_status});
});
test('PY explicit installed Installer prepares an isolated real SDK environment and offline CLI uses it',async t=>{
 const f=await fixture(t,'pyocd-installer');await f.install('jmake-pyocd','tgz',`export const pyocd=${JSON.stringify(pyConfig)};`);const cache=process.env.JMAKE_PYOCD_REVIEW_CACHE??'/home/mem/work/project/common/tools/jmake/work/.cache/uv-cache';const python=process.env.JMAKE_PYOCD_INSTALL_PYTHON??'/home/mem/work/project/common/tools/jmake/work/.cache/pyocd-consumer/.jmake/pyocd/bin/python3';const code=await fs.readFile(path.join(f.root,'jmake.js'),'utf8');await f.put('jmake.js',code.replace('}};',`},pyocd:${JSON.stringify({cacheDir:cache,python})}};`));ok(await f.cmd(['install','--json']));const runtime=JSON.parse(await fs.readFile(path.join(f.root,'.jmake/pyocd/runtime.json')));assert.equal(runtime.status,'ready');assert.equal(runtime.versions[1],'0.46.1');assert.ok(runtime.python.startsWith(f.root+path.sep));await f.put('image.bin',Buffer.from([1,2,3,4]));assert.equal(JSON.parse(ok(await f.cmd(['pyocd','flash','--check','--json'])).stdout).status,'PASS');const inspected=JSON.parse(ok(await f.run(runtime.python,['-B','-c',"import sys,pyocd,json;print(json.dumps({'prefix':sys.prefix,'version':pyocd.__version__,'hardwareCalls':0}))"])).stdout);assert.equal(inspected.prefix,path.join(f.root,'.jmake/pyocd'));await f.save('pyocd-installer',{runtime,inspected});
});
