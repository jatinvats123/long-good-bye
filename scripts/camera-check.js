import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { openWithCamera } from './synthetic-camera.js';
const errors=[];const posts=[];
const {browser,page,deviceDeaths}=await openWithCamera({context:{permissions:['camera'],viewport:{width:1280,height:900}},watch:page=>{
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.method()==='POST')posts.push({url:r.url(),bytes:(r.postData()||'').length});});
}});
try{
 assert.ok((await page.locator('#mode-label').textContent()).startsWith('Camera on'));
 const status=await page.locator('#error').textContent();
 assert.ok(status.includes('Camera ready.'),'The local hand model must initialize. Got '+status);
 const video=await page.locator('#camera-source').evaluate(v=>({width:v.videoWidth,tracks:v.srcObject?.getTracks().length}));
 assert.ok(video.width>0);assert.equal(video.tracks,1);
 await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/08-camera.png',fullPage:true});
 await page.getByRole('button',{name:'Camera on',exact:true}).click();
 assert.equal(await page.locator('#camera-source').evaluate(v=>v.srcObject),null);
 assert.deepEqual(posts,[],'Enabling the camera must not upload video');
 assert.deepEqual(errors,[]);
 await page.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError');};});
 await page.reload({waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Use my camera'}).click();
 await page.getByText('Camera declined. Your drawing will take the call.').waitFor();
 assert.equal(await page.locator('body').evaluate(b=>b.classList.contains('camera-active')),false);
 console.log(JSON.stringify({ok:true,localModelInitialized:true,syntheticCamera:true,cameraReleased:true,videoUploads:posts.length,denialFallback:true,recoveredFromDeadCamera:deviceDeaths,errors}));
}finally{await browser.close();}
