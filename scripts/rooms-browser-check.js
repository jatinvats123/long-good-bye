import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir,writeFile } from 'node:fs/promises';
const channel=process.env.BROWSER_CHANNEL||(process.platform==='win32'?'msedge':undefined),browser=await chromium.launch({...(channel?{channel}:{}),headless:true,args:process.platform==='win32'?['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']:[]}),a=await browser.newContext(),b=await browser.newContext(),one=await a.newPage(),two=await b.newPage(),errors=[],posts=[];
for(const p of[one,two]){p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/rooms'))posts.push(r.postData()||'');});}
const base=process.env.TEST_BASE||'http://127.0.0.1:3001',url=base+'/room/browser-'+randomUUID();
async function phase(page,value){await page.waitForFunction(value=>document.body.dataset.phase===value,value,{timeout:150000});}
try{
 await Promise.all([one.goto(base),two.goto(base)]);await Promise.all([one.getByRole('button',{name:'Leave meeting',exact:true}).waitFor({timeout:30000}),two.getByRole('button',{name:'Leave meeting',exact:true}).waitFor({timeout:30000})]);
 const codes=await Promise.all([one,two].map(p=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('goodbye-room')).room)));assert.equal(codes[0],codes[1],'Opening the URL must join the same current public room');
 await Promise.all([one.goto(url),two.goto(url)]);await Promise.all([one.getByRole('button',{name:'Leave meeting',exact:true}).waitFor({timeout:30000}),two.getByRole('button',{name:'Leave meeting',exact:true}).waitFor({timeout:30000})]);
 await one.getByRole('button',{name:'Leave meeting',exact:true}).click();await one.getByRole('button',{name:'Skip · make my avatar'}).click();for(const text of['Round','Fluffy','Glasses'])await one.getByRole('button',{name:text,exact:true}).click();
 await Promise.all([phase(one,'wave'),phase(two,'wave')]);await Promise.all([one.keyboard.press('w'),two.keyboard.press('w')]);await Promise.all([phase(one,'countdown'),phase(two,'countdown')]);
 await two.keyboard.press('h');await Promise.all([phase(one,'spotlight'),phase(two,'spotlight')]);assert.match(await one.locator('#room-prompt').textContent(),/raised their hand\. Go ahead\./);assert.equal(await one.locator('#room-prompt').textContent(),await two.locator('#room-prompt').textContent());
 await mkdir('test-results',{recursive:true});await one.screenshot({path:'test-results/room-spotlight.png',fullPage:true});
 await two.getByRole('button',{name:'I have nothing to add'}).click();await Promise.all([phase(one,'complete'),phase(two,'complete')]);await one.getByRole('button',{name:'Download the room minutes'}).waitFor();await one.waitForFunction(()=>!document.querySelector('#room-minutes').disabled,{},{timeout:30000});
 const lit=p=>p.locator('#bulbs .bulb.is-lit').count(),before=await lit(two);assert.ok(before>=10,'A shared round lights at least ten features, got '+before);await one.waitForFunction(()=>document.querySelectorAll('.is-recap .recap-plate').length===12,{},{timeout:20000});
 await two.reload();await phase(two,'complete');await two.waitForFunction(n=>document.querySelectorAll('#bulbs .bulb.is-lit').length>=n,before,{timeout:10000});await one.setViewportSize({width:390,height:844});assert.equal(await one.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 const download=two.waitForEvent('download');await two.getByRole('button',{name:'Download the room minutes'}).click();await download;
 const late=await(await browser.newContext()).newPage();late.on('pageerror',e=>errors.push(e.message));await late.goto(url);await late.getByRole('button',{name:'Leave meeting',exact:true}).waitFor({timeout:30000});assert.equal(await late.evaluate(()=>document.body.dataset.phase),'lobby','A new visitor must not land on an ending they did not play');assert.equal(await two.evaluate(()=>document.body.dataset.phase),'complete');await late.close();
 const duplicate=await a.newPage();duplicate.on('pageerror',e=>errors.push(e.message));await duplicate.goto(url);await duplicate.getByText('One you per meeting.',{exact:true}).waitFor({timeout:30000});await duplicate.close();
 // Closing the tab and opening the link again must never lock anyone out.
 await one.close();const again=await a.newPage();again.on('pageerror',e=>errors.push(e.message));await again.goto(url);await again.getByRole('button',{name:'Leave meeting',exact:true}).waitFor({timeout:30000});await again.close();
 assert.ok(posts.every(body=>!body.includes('base64')&&!body.includes('video/')&&!body.includes('audio/')&&!body.includes('image/')));assert.deepEqual(errors,[]);
 await writeFile('test-results/rooms-browser.json',JSON.stringify({ok:true,twoBrowsers:true,sameRoom:true,sharedWavePrompt:true,handCancelsBoth:true,reconnectSnapshot:true,lateVisitorStartsFresh:true,closedTabFreesSeat:true,mobileOverflow:false,mediaUploads:0,errors},null,2));console.log('Two-browser shared-room checks passed.');
}finally{await browser.close();}
