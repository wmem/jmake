// Offline current-document navigation. No product build, device, or release writes.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const root=path.resolve(import.meta.dirname,'../..');
const {chromium}=await import(process.env.JMAKE_DOC_PLAYWRIGHT??'/home/mem/work/software/nvm/versions/node/v24.15.0/lib/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs');
const browser=await chromium.launch({executablePath:process.env.JMAKE_DOC_CHROMIUM??'/home/mem/work/software/playwright-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'});
const projects=[['jmake',root],...['ctest','firmware','pyocd','console'].map(n=>['jmake-'+n,path.join(root,'..','jmake-'+n)])];
const externalIds=new Map(),bookURLs=new Map();
for(const [name,repo] of projects){
 const manifest=JSON.parse(await fs.readFile(path.join(root,'.cache/docs-quality/edoc',name+'-validate.json'),'utf8'));
 for(const project of manifest.projects){bookURLs.set(project.projectId,pathToFileURL(path.join(repo,'docs/preview/index.html')).href);
  for(const file of project.documentFiles){const entry={project:project.projectId,file};externalIds.set(project.projectId+'|'+file.replace(/\.md(?:oc)?$/,''),entry);const text=await fs.readFile(path.join(path.dirname(path.dirname(project.config)),file),'utf8');for(const m of text.matchAll(/\{%\s*section\b[^%]*\bid=["']([^"']+)["']/g))externalIds.set(project.projectId+'|'+m[1],entry);}
 }
}
const results=[];
try {
 for(const [name,repo] of projects){
  const manifest=JSON.parse(await fs.readFile(path.join(root,'.cache/docs-quality/edoc',name+'-validate.json'),'utf8'));
  const entries=[],ids=new Map();
  for(const project of manifest.projects){
   const base=path.dirname(path.dirname(project.config));
   for(const file of project.documentFiles){
    const entry={project:project.projectId,file,base};entries.push(entry);
    ids.set(project.projectId+'|'+file.replace(/\.md(?:oc)?$/,''),entry);
    const text=await fs.readFile(path.join(base,file),'utf8');
    for(const match of text.matchAll(/\{%\s*section\b[^%]*\bid=["']([^"']+)["']/g))ids.set(project.projectId+'|'+match[1],entry);
   }
  }
  const page=await browser.newPage();const errors=[],network=[];let links=0,crossLinks=0;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,route=>{network.push(route.request().url());return route.abort()});
  await page.goto(pathToFileURL(path.join(repo,'docs/preview/index.html')).href);
  for(const entry of entries){
   const hash='#edoc='+encodeURIComponent(JSON.stringify({kind:'page',project:entry.project,id:entry.file.replace(/\.md(?:oc)?$/,'')}));
   async function open(){if(page.url().split("#")[0]!==bookURLs.get(entry.project))await page.goto(bookURLs.get(entry.project));await page.evaluate(h=>new Promise(resolve=>{location.hash=h;requestAnimationFrame(()=>requestAnimationFrame(resolve))}),hash);await page.waitForFunction(f=>document.querySelector('#reader article')?.dataset.source===f,entry.file,{timeout:5000});}
   await open();assert.ok((await page.locator('#reader h1').innerText()).trim(),entry.file);
   if(entry.project==='jmake'&&entry.file==='docs/spec/dtc.md'){
    const text=await page.locator('#reader article').innerText();
    for(const token of ['{{ expression }}','{* expression *}','{% code %}','{# comment #}','{{.}}'])assert.ok(text.includes(token),token);
   }
   const hrefs=await page.locator('#reader article a').evaluateAll(nodes=>[...new Set(nodes.map(n=>n.getAttribute('href')).filter(h=>h?.startsWith('#edoc=')))]);
   for(const href of hrefs){
    const dest=JSON.parse(decodeURIComponent(href.slice('#edoc='.length)));
    const target=ids.get(dest.project+'|'+dest.id)??externalIds.get(dest.project+'|'+dest.id);
    assert.ok(target,`${name}: unresolved navigation ${entry.project}/${entry.file} -> ${JSON.stringify(dest)}`);
    if(dest.project!==entry.project){await page.goto(bookURLs.get(dest.project)+href);await page.waitForFunction(f=>document.querySelector("#reader article")?.dataset.source===f,target.file,{timeout:5000});crossLinks++;continue;}
    await open();
    await page.locator('#reader article a').evaluateAll((nodes,h)=>{const link=nodes.find(n=>n.getAttribute('href')===h);if(!link)throw Error('missing rendered link '+h);link.click()},href);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.waitForFunction(f=>document.querySelector('#reader article')?.dataset.source===f,target.file,{timeout:5000});
    assert.ok((await page.locator('#reader h1').innerText()).trim());
    links++;if(dest.project!==entry.project)crossLinks++;
   }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  const result={project:name,status:'PASS',pages:entries.length,clickedLinks:links,crossProjectLinks:crossLinks,pageErrors:errors,networkRequests:network,browser:browser.version()};
  results.push(result);console.log(JSON.stringify(result));await page.close();
 }
 await fs.mkdir(path.join(root,'.cache/docs-quality'),{recursive:true});
 await fs.writeFile(path.join(root,'.cache/docs-quality/browser.json'),JSON.stringify(results,null,2)+'\n');
} finally {await browser.close()}
