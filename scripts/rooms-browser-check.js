import { base,launch,paintCamera,drawInstead } from './painted-camera.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir,writeFile } from 'node:fs/promises';
const browser=await launch(),person=async()=>{const context=await browser.newContext();await paintCamera(context);return context;},a=await person(),b=await person(),one=await a.newPage(),two=await b.newPage(),errors=[],posts=[];
for(const p of[one,two]){p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/rooms'))posts.push(r.postData()||'');});}
const url=base+'/room/browser-'+randomUUID();
async function phase(page,value){await page.waitForFunction(value=>document.body.dataset.phase===value,value,{timeout:150000});}
try{
 await Promise.all([one.goto(url),two.goto(url)]);await Promise.all([one.getByRole('button',{name:'Leave meeting',exact:true}).waitFor({timeout:30000}),two.getByRole('button',{name:'Leave meeting',exact:true}).waitFor({timeout:30000})]);
 // One you per meeting: a second tab of somebody who is already here is turned away.
 const duplicate=await a.newPage();duplicate.on('pageerror',e=>errors.push(e.message));await duplicate.goto(url);await duplicate.getByText('One you per meeting.',{exact:true}).waitFor({timeout:30000});await duplicate.close();
 // Two people always know what the other one did, and what that means for them.
 for(const p of[one,two])await p.getByText(/^You are in here with .+\. You can only leave together\.$/).first().waitFor({timeout:10000});
 await one.getByRole('button',{name:'Leave meeting',exact:true}).click();await drawInstead(one);await two.getByText(/ pressed Leave!$/).waitFor({timeout:30000});assert.equal(await one.locator('.news').count(),0);
 await Promise.all([phase(one,'wave'),phase(two,'wave')]);
 // A friend who opens the link now cannot join this goodbye, but keeps a place for the next one.
 const late=await(await person()).newPage();late.on('pageerror',e=>errors.push(e.message));await late.goto(url);await late.getByText('They are still saying goodbye. You get the next one.').waitFor({timeout:30000});assert.equal(await late.locator('#buzzer button').isDisabled(),true);assert.equal(await late.evaluate(()=>document.body.dataset.phase),'lobby');
 await Promise.all([one.keyboard.press('w'),two.keyboard.press('w')]);
 // On a phone the button may never cover the card, and nothing may leave the screen.
 const desktop=one.viewportSize(),phones=async p=>{for(const[width,height]of[[320,568],[360,640],[375,553],[390,664],[412,732],[430,932]]){await p.setViewportSize({width,height});const r=await p.evaluate(async()=>{await Promise.all(document.querySelector('.desk').getAnimations({subtree:true}).filter(x=>x.effect.getComputedTiming().iterations!==Infinity).map(x=>x.finished.catch(()=>{})));const box=s=>document.querySelector(s).getBoundingClientRect(),card=box('#feature-card'),button=box('.buzzer');return{gap:button.top-card.bottom,low:innerHeight-button.bottom,sound:innerWidth-box('#sound-toggle').right,wide:button.width};});assert.ok(r.gap>=0&&r.low>=0&&r.sound>=0&&r.wide>=70,'Phone '+width+'x'+height+': '+JSON.stringify(r));}await p.setViewportSize(desktop);};
 await phase(one,'goodbyes');await one.waitForFunction(()=>document.querySelector('#feature-card:not(.is-empty)'),{},{timeout:20000});await phones(one);
 await Promise.all([phase(one,'countdown'),phase(two,'countdown')]);
 await two.keyboard.press('h');await Promise.all([phase(one,'spotlight'),phase(two,'spotlight')]);assert.match(await one.locator('#room-prompt').textContent(),/raised their hand\. Go ahead\./);assert.match(await two.locator('#room-prompt').textContent(),/^You raised your hand\./);
 assert.deepEqual([await one.locator('.your-turn').count(),await two.locator('.your-turn').count()],[0,1],'Only whoever raised a hand is told how to get out');await one.getByText('Nobody gets out until they are done.').waitFor();
 await mkdir('test-results',{recursive:true});await one.screenshot({path:'test-results/room-spotlight.png',fullPage:true});await one.waitForFunction(()=>document.querySelector('#feature-card:not(.is-empty)'),{},{timeout:20000});await phones(one);
 await two.getByRole('button',{name:'Stop talking'}).click();await Promise.all([phase(one,'complete'),phase(two,'complete')]);await one.getByRole('button',{name:'Download the room minutes'}).waitFor();await one.waitForFunction(()=>!document.querySelector('#room-minutes').disabled,{},{timeout:30000});
 const lit=p=>p.locator('#bulbs .bulb.is-lit').count(),before=await lit(two);await one.waitForFunction(()=>document.querySelectorAll('.is-recap .recap-plate').length===12,{},{timeout:20000});assert.equal(await lit(one),12,'A shared round lights every feature');
 await two.reload();await phase(two,'complete');await two.waitForFunction(n=>document.querySelectorAll('#bulbs .bulb.is-lit').length>=n,before,{timeout:10000});await one.setViewportSize({width:390,height:844});assert.equal(await one.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 const download=two.waitForEvent('download');await two.getByRole('button',{name:'Download the room minutes'}).click();await download;
 await late.getByRole('button',{name:'Leave meeting',exact:true}).waitFor({timeout:10000});assert.equal(await late.evaluate(()=>document.body.dataset.phase),'lobby','A new visitor must not land on an ending they did not play');
 await late.getByRole('button',{name:'Leave meeting',exact:true}).click();await drawInstead(late);await phase(late,'host');
 assert.deepEqual(await Promise.all([one,two].map(p=>p.evaluate(()=>document.body.dataset.phase))),['complete','complete'],'The next goodbye must not take the ending away from its readers');await late.close();
 // Closing the tab and opening the link again must never lock anyone out.
 await one.close();const again=await a.newPage();again.on('pageerror',e=>errors.push(e.message));await again.goto(url);await again.getByRole('button',{name:'Leave meeting',exact:true}).waitFor({timeout:30000});await again.close();
 assert.ok(posts.every(body=>!body.includes('base64')&&!body.includes('video/')&&!body.includes('audio/')&&!body.includes('image/')));assert.deepEqual(errors,[]);
 await writeFile('test-results/rooms-browser.json',JSON.stringify({ok:true,twoBrowsers:true,sharedWavePrompt:true,handCancelsBoth:true,reconnectSnapshot:true,lateVisitorStartsFresh:true,endingUndisturbed:true,secondTabRejected:true,litFeatures:12,closedTabFreesSeat:true,mobileOverflow:false,phoneButtonCoversCard:false,mediaUploads:0,errors},null,2));console.log('Two-browser shared-room checks passed.');
}finally{await browser.close();}
