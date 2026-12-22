import { chromium } from 'playwright';
import assert from 'node:assert/strict';
// Opens the private meeting with the browser's synthetic camera switched on.
// Edge's synthetic camera sometimes ends by itself within two seconds, even with
// no app code running. Only that event earns another try, in a fresh browser,
// and each time the app must hand over to the avatar, never show a black picture.
export async function openWithCamera({context={},watch=()=>{}}={}){
 const channel=process.env.BROWSER_CHANNEL||(process.platform==='win32'?'msedge':undefined),base=process.env.TEST_BASE||'http://127.0.0.1:3001';
 const args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',...(process.platform==='win32'?['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']:[])];
 for(let deviceDeaths=0;;deviceDeaths++){
  assert.ok(deviceDeaths<8,'The synthetic camera never stayed on');
  const browser=await chromium.launch({...(channel?{channel}:{}),headless:true,args});
  try{
   const page=await(await browser.newContext(context)).newPage();watch(page);
   await page.addInitScript(()=>{const real=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async wanted=>{const stream=await real(wanted);stream.getVideoTracks()[0]?.addEventListener('ended',()=>{window.deviceDied=true;});return stream;};});
   await page.goto(base+'/?private=1',{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:'Use my camera',exact:true}).click();
   await page.waitForFunction(()=>window.deviceDied||document.querySelector('#mode-label').textContent.startsWith('Camera on')&&!document.querySelector('#camera-toggle').disabled&&document.querySelector('#error').textContent.includes('Camera ready.'),{},{timeout:30000});
   await page.waitForTimeout(1800);
   if(!await page.evaluate(()=>window.deviceDied))return{browser,page,deviceDeaths};
   await page.getByRole('button',{name:'Use my camera',exact:true}).waitFor({timeout:5000});
   assert.equal(await page.locator('#camera-source').evaluate(v=>v.srcObject),null,'A dead camera must be released');
   assert.equal(await page.locator('body').evaluate(b=>b.classList.contains('camera-active')),false);
  }catch(e){await browser.close();throw e;}
  await browser.close();
 }
}
