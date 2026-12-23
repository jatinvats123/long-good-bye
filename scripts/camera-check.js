// The camera way out of a meeting: say yes, wave, change your mind, leave. Our 3D
// character does it in front of a painted camera, and the real hand model has to
// see it. Then every way in which a camera can fail. `show` or `failures` runs
// only that half.
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { base,launch,paintCamera } from './painted-camera.js';
const browser=await launch(),errors=[],posts=[],run=Date.now().toString(36);
await mkdir('test-results',{recursive:true});
async function visitor(name,answer,where='/room/camera-'+name+'-'+run){
 const context=await browser.newContext({viewport:{width:1280,height:720}}),page=await context.newPage();
 page.on('pageerror',e=>errors.push(name+': '+e.message));page.on('request',r=>{if(r.method()==='POST')posts.push(r.postData()||'');});
 await paintCamera(context,answer);await page.goto(base+where);await page.getByRole('button',{name:'Leave meeting',exact:true}).click({timeout:30000});return page;
}
const phase=(p,value,timeout=45000)=>p.waitForFunction(v=>document.body.dataset.phase===v,value,{timeout});
const camera=p=>p.evaluate(()=>({asked:testCamera.asked,live:testCamera.live,on:document.body.classList.contains('camera-active')}));
const hand=(p,how)=>p.evaluate(how=>{testCamera.hand=how;},how),drawing=p=>p.getByRole('heading',{name:'Draw your face'}).waitFor({timeout:12000});
const lead=p=>p.locator('dialog[open] .dialog-lead').innerText();

// Nobody touches the keyboard or the mouse between saying yes and the ending.
async function wholeShow(){
 const p=await visitor('show','yes'),actions=[];p.on('request',r=>{if(r.url().endsWith('/action'))actions.push(JSON.parse(r.postData()).action);});
 await p.getByText('Cameras on, please',{exact:true}).waitFor();await p.screenshot({path:'test-results/camera-question.png'});
 await p.locator('#casting-camera').click();await p.getByText('There you are',{exact:true}).waitFor();await p.waitForTimeout(400);await p.screenshot({path:'test-results/camera-live.png'});
 await p.locator('.casting').waitFor({state:'detached'});assert.equal(await p.locator('#portrait-title').count(),0,'Nobody on camera has to draw');
 // The opening: twelve televisions switch on one after another.
 const on=()=>p.locator('.tile.joined').count();await phase(p,'reveal',5000);assert.ok(await on()<12,'They do not come on all at once');
 await p.waitForFunction(()=>document.querySelectorAll('.tile.joined').length===12,{},{timeout:8000});await p.waitForTimeout(500);await p.screenshot({path:'test-results/camera-opening.png'});await phase(p,'host',12000);
 await p.waitForFunction(()=>document.querySelector('#camera-source').dataset.sees==='hand face',{},{timeout:30000});
 await phase(p,'wave');assert.match(await p.locator('#room-prompt').innerText(),/Wave an open hand at your camera/);
 await p.waitForTimeout(3000);assert.ok(!actions.includes('wave'),'Sitting still is not a wave');await hand(p,'wave');
 await phase(p,'goodbyes',8000);assert.ok(actions.includes('wave'),'The wave was seen by the hand model');await hand(p,'down');await p.waitForTimeout(3000);await p.screenshot({path:'test-results/camera-goodbyes.png'});
 await phase(p,'countdown');await p.waitForTimeout(700);await hand(p,'up');await phase(p,'spotlight',9000);assert.ok(actions.includes('raise'),'A raised hand stops everybody');
 await p.getByText('Put your hand down to get out, or press “Stop talking”.').waitFor();await p.waitForTimeout(1500);await hand(p,'down');await p.getByText('Okay. Never mind.').waitFor({timeout:5000});
 await phase(p,'countdown');assert.ok(actions.includes('decline'),'Lowering it gives the floor back');
 // Raised again and never lowered: that stops the exit once more, not for ever.
 await p.waitForTimeout(700);await hand(p,'up');await phase(p,'spotlight',9000);await phase(p,'countdown',20000);await phase(p,'complete',12000);assert.equal(actions.filter(a=>a==='raise').length,2,'One raised hand counts once');
 assert.deepEqual(await camera(p),{asked:1,live:false,on:false},'The camera is off once you have left');await p.getByText('Camera off. These are reruns.').waitFor();
 await p.waitForFunction(()=>document.querySelectorAll('.is-recap .recap-plate').length===12,{},{timeout:20000});await p.waitForTimeout(2000);await p.screenshot({path:'test-results/camera-recap.png'});
 const strip=p.waitForEvent('download');await p.getByRole('button',{name:'Download your photo strip'}).click();await strip;
 // The next goodbye asks again.
 await p.locator('#room-again').click();await p.locator('#room-leave:not(:disabled)').click({timeout:30000});await p.getByText('Cameras on, please',{exact:true}).waitFor();
}
async function refused(){
 const p=await visitor('refused','no','/?private=1');await p.locator('#casting-camera').click();await drawing(p);assert.match(await lead(p),/^No camera, no problem\./);assert.equal((await camera(p)).on,false);
}
async function nothingToAsk(answer){
 const p=await visitor(answer,answer);await drawing(p);assert.deepEqual(await camera(p),{asked:0,live:false,on:false},'Without a camera there is no question');
 await p.locator('.face-back').click();await p.getByRole('button',{name:'Leave meeting',exact:true}).click();await drawing(p);
}
// Allowed, but another program holds it: no black picture, and no endless wait.
async function dead(){
 const p=await visitor('dead','dead');await p.locator('#casting-camera').click();await drawing(p);assert.match(await lead(p),/^Your camera did not answer\./);assert.equal((await camera(p)).live,false);
}
async function changedMind(){
 const p=await visitor('late','ask');await p.locator('#casting-camera').click();await p.getByText('Press Allow',{exact:true}).waitFor();await p.locator('#casting-draw').click();await drawing(p);
 await p.evaluate(()=>testCamera.allow());await p.waitForTimeout(1200);assert.deepEqual(await camera(p),{asked:1,live:false,on:false},'A yes that comes after "draw" does not switch the camera on');
}
async function unplugged(){
 const p=await visitor('cable','yes');await p.locator('#casting-camera').click();await p.locator('.casting').waitFor({state:'detached',timeout:12000});assert.equal((await camera(p)).on,true);
 await p.evaluate(()=>testCamera.unplug());await p.getByText('Your camera stopped. Your avatar is taking over.').waitFor();assert.equal((await camera(p)).on,false);assert.equal(await p.locator('#camera-source').evaluate(v=>v.srcObject),null);
}
// A wrong click is no trap: every step leads back, up to the question. And one long
// line stays one long line.
async function wayBack(){
 const p=await visitor('back','yes'),back=()=>p.locator('.face-back').click(),says=text=>p.getByText(text,{exact:true}).waitFor({timeout:5000}),sent=posts.length;
 await says('Cameras on, please');await back();await p.waitForTimeout(400);assert.equal(await p.locator('dialog[open]').count(),0);assert.equal(await p.evaluate(()=>document.body.dataset.phase),'lobby');assert.ok(!posts.slice(sent).some(b=>b.includes('"leave"')),'Going back does not leave');
 await p.getByRole('button',{name:'Leave meeting',exact:true}).click();
 await p.locator('#casting-draw').click();await drawing(p);await p.getByText('Draw here',{exact:true}).waitFor();await back();await says('Cameras on, please');
 await p.locator('#casting-draw').click();await p.locator('#draw-skip').click();await p.getByRole('button',{name:'Long',exact:true}).click();await says('Now some hair');await back();await says('Pick a face shape');await back();await drawing(p);
 const box=await p.locator('.is-paper canvas').boundingBox();for(let i=0;i<=90;i++){const a=i/6;await p.mouse.move(box.x+box.width*(.5+.3*Math.sin(a)),box.y+box.height*(.5-.4*Math.cos(a)));if(!i)await p.mouse.down();}await p.mouse.up();
 await p.locator('#draw-done').click();await phase(p,'reveal',9000);const lines=await p.evaluate(()=>JSON.parse(localStorage.getItem('goodbye-portrait')).strokes.map(s=>s.points));
 assert.ok(lines.length>1&&lines.flat().length>80,'The pencil goes on after 48 points');assert.deepEqual(lines[1][0],lines[0].at(-1),'without a gap');
}
// On camera, but the hand went up with the button: nothing may wait for a hand to come
// down that was never up.
async function raisedByButton(){
 const p=await visitor('button','yes');await p.locator('#casting-camera').click();await phase(p,'wave');await p.waitForTimeout(500);await p.keyboard.press('w');await phase(p,'countdown');
 await p.getByRole('button',{name:'Raise hand',exact:true}).click();await phase(p,'spotlight',9000);await p.getByText('Press “Stop talking” to put your hand down.',{exact:true}).waitFor();
 await p.waitForTimeout(6000);assert.equal(await p.evaluate(()=>document.body.dataset.phase),'spotlight','The floor stays yours');await p.getByRole('button',{name:'Stop talking'}).click();await phase(p,'countdown',6000);await phase(p,'complete',12000);
}
// Whoever picked a face on the start screen has answered the question already.
async function pickedBefore(){
 const context=await browser.newContext({viewport:{width:900,height:600}}),p=await context.newPage();p.on('pageerror',e=>errors.push('picked: '+e.message));await paintCamera(context,'yes');await p.goto(base+'/room/camera-picked-'+run);
 await p.getByRole('button',{name:'Change my face',exact:true}).click({timeout:30000});await p.locator('#draw-skip').click();for(const name of['Long','Fluffy','Hat'])await p.getByRole('button',{name,exact:true}).click();
 await p.getByRole('button',{name:'Leave meeting',exact:true}).click();await phase(p,'reveal',4000);assert.equal((await camera(p)).asked,0);assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('goodbye-portrait')).avatar),{shape:1,hair:1,accessory:2});
}
// The connection for live messages is open but brings nothing any more, as after a
// nap of the laptop. The show has to go on in time, down to the last countdown.
async function silentLine(){
 const context=await browser.newContext({viewport:{width:900,height:600}}),p=await context.newPage();p.on('pageerror',e=>errors.push('silent: '+e.message));let silent=false;
 await p.routeWebSocket(/.*/,ws=>{const server=ws.connectToServer();ws.onMessage(m=>server.send(m));server.onMessage(m=>{if(!silent)ws.send(m);});});
 await paintCamera(context,'none');await p.goto(base+'/room/camera-silent-'+run);const leave=p.getByRole('button',{name:'Leave meeting',exact:true});await leave.waitFor({timeout:30000});await p.waitForTimeout(500);silent=true;
 await leave.click();await p.locator('#draw-skip').click();for(const name of['Round','Fluffy','Glasses'])await p.getByRole('button',{name,exact:true}).click();
 await phase(p,'reveal',5000);const t=Date.now();await phase(p,'host',9000);assert.ok(Date.now()-t<7500,'The goodbye starts without a message');
 await phase(p,'wave',20000);await p.keyboard.press('w');await phase(p,'countdown',45000);const seen=Date.now();await phase(p,'complete',12000);assert.ok(Date.now()-seen>3000,'There is time to raise a hand');
}
// Three visitors at a time, and everybody goes home before the next ones come.
const goHome=()=>Promise.all(browser.contexts().map(c=>c.close()));
try{
 const half=process.argv[2],result={ok:true};
 if(half!=='failures'){await wholeShow();await goHome();Object.assign(result,{askedAfterLeave:true,twelveTelevisionsSwitchOn:true,waveRaiseLowerSeenByHandModel:true,offAtTheEnding:true});}
 if(half!=='show'){
  await Promise.all([refused(),nothingToAsk('none'),nothingToAsk('never')]);await goHome();await Promise.all([dead(),changedMind(),unplugged()]);await goHome();await Promise.all([wayBack(),pickedBefore(),silentLine()]);await goHome();await raisedByButton();
  Object.assign(result,{refused:true,noCamera:true,blockedBefore:true,noPicture:true,lateYes:true,unplugged:true,wayBack:true,pickedBefore:true,silentLine:true,raisedByButton:true});
 }
 assert.ok(posts.every(body=>body.length<4000&&!/base64|image\/|video\//.test(body)),'No picture ever leaves the page');assert.deepEqual(errors,[]);
 Object.assign(result,{mediaUploads:0,errors});await writeFile('test-results/camera-check'+(half?'-'+half:'')+'.json',JSON.stringify(result,null,2));
 console.log('Camera check passed. '+JSON.stringify(result));
}finally{await browser.close();}
