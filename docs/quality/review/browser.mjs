// Independent offline navigation of every included page and in-document route.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from '/home/mem/work/software/nvm/versions/node/v24.15.0/lib/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs';
const root=path.resolve(process.argv[2]),dest=import.meta.dirname;
const inputs=['docs/preview/index.html',...['jmake-ctest','jmake-firmware','jmake-pyocd','jmake-console'].map(p=>'packages/'+p+'/docs/preview/index.html')];
const browser=await chromium.launch({executablePath:'/home/mem/work/software/playwright-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'});
const result={command:[process.execPath,...process.argv.slice(1)],root,browser:browser.version(),offline:true,artifacts:[],pageErrors:[],network:[],startedAt:new Date().toISOString()};
try{
 const context=await browser.newContext({offline:true}),page=await context.newPage();
 page.on('pageerror',error=>result.pageErrors.push(error.message));page.on('request',request=>{if(/^https?:/.test(request.url()))result.network.push(request.url())});
 for(const name of inputs){
  const file=path.join(root,name),bytes=await fs.readFile(file),html=bytes.toString(),book=JSON.parse(html.match(/<script id="edoc-book" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  const entry={file:name,sha256:createHash('sha256').update(bytes).digest('hex'),pages:[],clickedLinks:0,crossProject:0,projects:Object.keys(book.projects)};result.artifacts.push(entry);await page.goto(pathToFileURL(file).href);
  assert.deepEqual(book.resourceCatalog.deferred,[]);
  const show=async target=>{
   const route={kind:'page',project:target.project,id:target.id};await page.evaluate(route=>{location.hash='#edoc='+encodeURIComponent(JSON.stringify(route))},route);
   await page.waitForFunction(source=>document.querySelector('#reader article')?.dataset.source===source,target.file,{timeout:5000});
   assert(!(await page.locator('#reader').innerText()).includes('当前生成没有此内容'));
  };
  for(const current of Object.values(book.pages)){
   await show(current);const links=await page.locator('#reader article a').evaluateAll(nodes=>[...new Set(nodes.map(a=>a.getAttribute('href')).filter(s=>s?.startsWith('#edoc=')))]);
   const visit={project:current.project,id:current.id,file:current.file,links:[]};entry.pages.push(visit);
   for(const href of links){
    const route=JSON.parse(decodeURIComponent(href.slice(6)));assert(['page','entity'].includes(route.kind),'Uncovered route kind '+route.kind);
    const section=route.kind==='entity'?book.projects[route.project]?.sections?.[route.id]:undefined;
    if(route.kind==='entity')assert(section,`${name}: missing entity ${href}`);
    const target=book.pages[JSON.stringify([route.project,section?.page??route.id])];assert(target,`${name}: missing ${href} from ${current.id}`);
    await show(current);await page.evaluate(href=>{const link=[...document.querySelectorAll('#reader article a')].find(a=>a.getAttribute('href')===href);assertLink(link);function assertLink(link){if(!link)throw Error('Actual link missing');link.click()}},href);
    await page.waitForFunction(source=>document.querySelector('#reader article')?.dataset.source===source,target.file,{timeout:5000});
    const observed=JSON.parse(decodeURIComponent(new URL(page.url()).hash.slice(6)));assert.equal(observed.project,route.project);assert.equal(observed.id,target.id);
    if(section)assert.equal(await page.locator('[id="'+section.anchor+'"]').count(),1,'Entity anchor missing');
    assert(!(await page.locator('#reader').innerText()).includes('当前生成没有此内容'));
    visit.links.push({href,project:route.project,id:route.id});entry.clickedLinks++;if(route.project!==current.project)entry.crossProject++;
   }
  }
 }
 assert.deepEqual(result.pageErrors,[]);assert.deepEqual(result.network,[]);result.status='PASS';
}catch(error){result.status='FAIL';result.error=error.stack;process.exitCode=1}finally{await browser.close()}
result.finishedAt=new Date().toISOString();await fs.writeFile(path.join(dest,'browser-result.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({status:result.status,artifacts:result.artifacts.map(a=>({file:a.file,sha256:a.sha256,pages:a.pages.length,links:a.clickedLinks,crossProject:a.crossProject})),pageErrors:result.pageErrors,network:result.network,error:result.error},null,2));
