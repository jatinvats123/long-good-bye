// Pull the plug: the server dies in the middle of three goodbyes and comes back a
// few seconds later. Everybody must still get out of the meeting. This check runs
// its own servers, so stop `npm run dev` first.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
await import('./realtime-build.js');await import('./avatar-build.js');
const base='http://127.0.0.1:3001',windows=process.platform==='win32',channel=process.env.BROWSER_CHANNEL||(windows?'msedge':undefined);
const get=url=>fetch(url).then(r=>r.ok?r.json():null).catch(()=>null),pause=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(what,test)=>{for(let i=0;i<120;i++){if(await test())return;await pause(500);}assert.fail(what);};
assert.equal(await get(base+'/api/status'),null,'Stop npm run dev first: this check starts its own servers.');
const data=resolve('test-results','restart-'+Date.now());await mkdir(data,{recursive:true});
const env={...process.env,DATA_DIR:data,PORT:'3001',GEMINI_API_KEY:'',OPENAI_API_KEY:''},quiet={stdio:'ignore',windowsHide:true};
const scheduler=spawn(resolve('node_modules/inngest-cli/bin',windows?'inngest.exe':'inngest'),['dev','-u',base+'/api/inngest','--no-discovery'],{...quiet,cwd:data});
const start=()=>spawn(process.execPath,['--env-file-if-exists=.env','server/index.js','--dev'],{...quiet,env});
let server=start(),browser;
try{
 await until('The scheduler never found the functions',async()=>(await get('http://127.0.0.1:8288/dev'))?.functions?.length>20);
 browser=await chromium.launch({...(channel?{channel}:{}),headless:true,args:windows?['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']:[]});
 const errors=[],scene=p=>p.evaluate(()=>document.body.dataset.phase),people=await Promise.all(['ann','bob','cleo'].map(async name=>{
  const p=await(await browser.newContext({viewport:{width:900,height:600}})).newPage();p.on('pageerror',e=>errors.push(name+': '+e.message));
  await p.goto(base+'/room/plug-'+name);await p.locator('#room-leave:not(:disabled)').waitFor({timeout:30000});
  // Everybody waves as soon as Sam lets them.
  await p.evaluate(()=>setInterval(()=>{if(document.body.dataset.phase==='wave')document.dispatchEvent(new KeyboardEvent('keydown',{key:'w',bubbles:true}));},700));return p;
 }));
 // They leave a few seconds apart, so the plug is pulled in three different scenes.
 for(const p of people){
  if(p!==people[0])await pause(8000);
  await p.locator('#room-leave').click();await p.locator('#draw-skip').click();for(const text of['Round','Fluffy','Glasses'])await p.getByRole('button',{name:text,exact:true}).click();
 }
 await pause(1500);const interrupted=await Promise.all(people.map(scene));assert.ok(interrupted.every(s=>!['lobby','complete'].includes(s)),'Everybody is in the middle of it: '+interrupted);
 server.kill('SIGKILL');await pause(3000);server=start();const back=Date.now();
 const seconds=await Promise.all(people.map(async p=>{await p.waitForFunction(()=>document.body.dataset.phase==='complete',{},{timeout:150000});return Math.round((Date.now()-back)/1000);}));
 for(const p of people){
  await p.locator('#room-minutes:not(:disabled)').waitFor({timeout:60000});
  await p.waitForFunction(()=>document.querySelectorAll('#bulbs .bulb.is-lit').length===12,{},{timeout:20000});
 }
 assert.deepEqual(errors,[]);await writeFile('test-results/restart.json',JSON.stringify({ok:true,interrupted,secondsAfterRestart:seconds,lit:12,errors},null,2));
 console.log('Restart check passed. Interrupted in '+interrupted.join(', ')+'; everybody got out '+seconds.join(', ')+' seconds after the server came back.');
}finally{await browser?.close();server.kill();scheduler.kill();}
