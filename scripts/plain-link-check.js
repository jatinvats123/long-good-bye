// The plain link, the way strangers use it: three visitors who arrive at
// different moments, look away, come back and play again.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
const channel=process.env.BROWSER_CHANNEL||(process.platform==='win32'?'msedge':undefined);
const browser=await chromium.launch({...(channel?{channel}:{}),headless:true,args:process.platform==='win32'?['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']:[]});
const base=process.env.TEST_BASE||'http://127.0.0.1:3001',errors=[],started=Date.now(),at={};
const mark=name=>{at[name]=Math.round((Date.now()-started)/100)/10;};
async function visitor(){
 const page=await(await browser.newContext({viewport:{width:1000,height:640}})).newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.locator('#room-leave:not(:disabled)').waitFor({timeout:30000});return page;
}
const room=p=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('goodbye-room')).room),scene=p=>p.evaluate(()=>document.body.dataset.phase);
const phase=(p,value,timeout=60000)=>p.waitForFunction(v=>document.body.dataset.phase===v,value,{timeout});
const look=(p,hidden)=>p.evaluate(hidden=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});document.dispatchEvent(new Event('visibilitychange'));},hidden);
async function leave(p){await p.locator('#room-leave:not(:disabled)').click();await p.locator('#draw-skip').click();for(const text of['Round','Fluffy','Glasses'])await p.getByRole('button',{name:text,exact:true}).click();}
try{
 const[ann,bob]=await Promise.all([visitor(),visitor()]);
 assert.equal(await room(ann),await room(bob),'Two people on the plain link wait in the same lobby');
 await ann.getByText('1 other person is stuck in here with you.').waitFor({timeout:10000});
 // Bob looks at another tab. Ann must not have to wait for his wave.
 await look(bob,true);await ann.getByText('You are the first one here.').waitFor({timeout:5000});await leave(ann);await phase(ann,'wave');mark('annWave');
 assert.equal(await ann.locator('.human').count(),1,'A goodbye only shows the people who are in it');
 // Bob comes back in the middle of it and gets a lobby of his own.
 await look(bob,false);await bob.waitForFunction(old=>JSON.parse(sessionStorage.getItem('goodbye-room')||'{}').room&&JSON.parse(sessionStorage.getItem('goodbye-room')).room!==old,await room(ann),{timeout:20000});
 await bob.locator('#room-leave:not(:disabled)').waitFor({timeout:20000});assert.equal(await scene(bob),'lobby');mark('bobHasALobby');
 await ann.keyboard.press('w');await phase(ann,'countdown');mark('annCountdown');await phase(ann,'complete');mark('annDone');
 assert.match(await ann.locator('.score').innerText(),/^\d+s\s+to say goodbye\s+1\s+person set free\s+0\s+exits cancelled$/,'Only Ann was in this goodbye');
 await ann.waitForFunction(()=>document.querySelectorAll('#bulbs .bulb.is-lit').length===12,{},{timeout:20000}).catch(async()=>assert.fail('Playing alone on the plain link must light all 12, got '+await ann.locator('#bulbs .bulb.is-lit').count()));
 await ann.locator('#room-minutes:not(:disabled)').waitFor({timeout:30000});
 // Bob starts his own goodbye, and Cleo arrives. Neither may disturb Ann's ending.
 await leave(bob);await phase(bob,'host');const cleo=await visitor();mark('cleoSeated');
 assert.equal(await scene(ann),'complete');assert.notEqual(await room(cleo),await room(bob));
 await ann.waitForFunction(()=>document.querySelectorAll('.is-recap .recap-plate').length===12,{},{timeout:20000});
 assert.match(await ann.locator('#ending-head').textContent(),/You lit all 12\./);
 const saved=ann.waitForEvent('download');await ann.locator('#room-minutes').click();await saved;
 await ann.locator('#ghost-yes').click();await ann.getByText('Ghost saved. Thank you.').waitFor();
 // One more quick sync: back to a lobby, together with whoever is waiting there.
 await ann.locator('#room-again').click();await ann.locator('#room-leave:not(:disabled)').waitFor({timeout:20000});mark('annAgain');
 assert.equal(await scene(ann),'lobby');assert.equal(await room(ann),await room(cleo),'She joins the person who is already waiting');
 assert.equal(await ann.locator('#error').isVisible(),false);assert.deepEqual(errors,[]);
 await mkdir('test-results',{recursive:true});await writeFile('test-results/plain-link.json',JSON.stringify({ok:true,seconds:at,sameLobby:true,hiddenTabNotWaitedFor:true,lateVisitorGetsALobby:true,endingUndisturbed:true,litAlone:12,errors},null,2));
 console.log('Plain link checks passed. '+JSON.stringify(at));
}finally{
 // Close the tabs one by one, so that nobody is still "here" when this runs again.
 for(const c of browser.contexts())for(const p of c.pages())await p.close().catch(()=>{});
 await browser.close();
}
