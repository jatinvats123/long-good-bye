import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
const channel=process.env.BROWSER_CHANNEL||(process.platform==='win32'?'msedge':undefined),browser=await chromium.launch({...(channel?{channel}:{}),headless:true,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']}),page=await browser.newPage({permissions:['camera','microphone']}),errors=[],uploads=[];
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST')uploads.push(r.postData()||'');});
try{
 await page.goto('http://127.0.0.1:3001/?private=1');await page.getByRole('button',{name:'Use my camera',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#mode-label').textContent.startsWith('CAMERA ON')&&!document.querySelector('#camera-toggle').disabled,{},{timeout:30000});
 const result=await page.evaluate(async()=>{
  const{Camera,Sound}=await import('/src/media.js'),{PARTICIPANTS}=await import('/shared.js');const v=document.createElement('video');v.muted=true;v.playsInline=true;document.body.append(v);let status='';const camera=new Camera(v,()=>{},s=>status=s),getMedia=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices),feed=document.createElement('canvas');feed.width=320;feed.height=200;let tick=0;const paint=()=>{const ctx=feed.getContext('2d');ctx.fillStyle='hsl('+(tick*29%360)+' 70% 45%)';ctx.fillRect(0,0,320,200);ctx.fillStyle='#fff';ctx.fillRect(tick*13%270,20,35,130);ctx.fillStyle='#222';ctx.font='45px Arial';ctx.fillText(String(tick++),80,100);};paint();const interval=setInterval(paint,125),input=feed.captureStream(8);navigator.mediaDevices.getUserMedia=async constraints=>constraints.video?input:getMedia(constraints);const started=await camera.start();navigator.mediaDevices.getUserMedia=getMedia;if(!started)throw Error('Test camera could not start: '+status+' '+camera.lastError);
  await new Promise(r=>setTimeout(r,7000));camera.capture();await new Promise(r=>setTimeout(r,1100));
  const canvas=document.createElement('canvas');canvas.width=320;canvas.height=200;
  const hash=()=>{const d=canvas.getContext('2d').getImageData(0,0,320,200).data;let n=0;for(let i=0;i<d.length;i+=29)n=(Math.imul(n,31)+d[i])|0;return n;};
  const fingerprints=PARTICIPANTS.map((p,i)=>{camera.draw(canvas,i,false,{action:'wave',actionAt:Date.now()-900,frameToken:2,echoAt:Date.now()-500},p.id);return hash();});
  const tile={action:'wave',actionAt:Date.now(),frameToken:1};camera.draw(canvas,0,false,tile,'wifi');const before=hash();await new Promise(r=>setTimeout(r,300));camera.draw(canvas,0,false,tile,'wifi');const held=hash();tile.frameToken=4;camera.draw(canvas,0,false,tile,'wifi');const advanced=hash();
  const bufferSeconds=(camera.frames.at(-1).t-camera.frames[0].t)/1000,momentCount=Object.keys(camera.moments).length;
  const sound=new Sound();await sound.recordBye();const localBye=Boolean(sound.bye);sound.release();camera.stop();clearInterval(interval);v.remove();
  const face={strokes:[{color:0,points:[[.2,.3],[.8,.3],[.5,.8],[.2,.3]]}]};camera.portrait.value=face;camera.draw(canvas,0,false,{action:'wave'},'phone');const drawing=hash();camera.draw(canvas,0,false,{action:'wave'},'last');const tinyDrawing=hash();
  return{uniqueCopies:new Set(fingerprints).size,wifiHeld:before===held,wifiAdvanced:advanced!==before,bufferSeconds,momentCount,localBye,drawingVariations:drawing!==tinyDrawing,tracksReleased:v.srcObject===null};
 });
 assert.equal(result.uniqueCopies,11,'Synthetic video should select visibly different local moments: '+JSON.stringify(result));assert.equal(result.wifiHeld,true);assert.equal(result.wifiAdvanced,true);assert.ok(result.bufferSeconds>=7);assert.ok(result.momentCount>=10);assert.equal(result.localBye,true);assert.equal(result.drawingVariations,true);assert.equal(result.tracksReleased,true);assert.deepEqual(uploads,[]);assert.deepEqual(errors,[]);
 await mkdir('test-results',{recursive:true});await writeFile('test-results/media-check.json',JSON.stringify({ok:true,...result,mediaUploads:0,errors},null,2));console.log(JSON.stringify(result));
}finally{await browser.close();}
