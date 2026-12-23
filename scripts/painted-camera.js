import { chromium } from 'playwright';
// A camera for the checks: our own 3D character, painted on a canvas and handed
// to the page as its webcam. No check ever opens a real camera, and unlike the
// synthetic one in the browser this one never ends by itself.
const windows=process.platform==='win32',channel=process.env.BROWSER_CHANNEL||(windows?'msedge':undefined);
export const base=process.env.TEST_BASE||'http://127.0.0.1:3001';
// The set is real 3D, so give the browser the graphics card where there is one.
export const launch=(args=[])=>chromium.launch({...(channel?{channel}:{}),headless:true,args:[...args,...(windows?['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']:[])]});

// answer: 'yes', 'no', 'ask' (wait for testCamera.allow()), 'none' (no camera in
// this device), 'never' (blocked before) or 'dead' (allowed, but no picture).
export const paintCamera=(context,answer='yes')=>context.addInitScript(answer=>{
 const media=navigator.mediaDevices,cam=window.testCamera={asked:0,live:false,hand:'down'};
 const devices=media.enumerateDevices.bind(media),query=navigator.permissions.query.bind(navigator.permissions),real=media.getUserMedia.bind(media);
 media.enumerateDevices=async()=>[...(await devices()).filter(d=>d.kind!=='videoinput'),...(answer==='none'?[]:[{kind:'videoinput',deviceId:'',label:'',groupId:''}])];
 navigator.permissions.query=async what=>what.name==='camera'?{state:answer==='never'?'denied':'prompt'}:query(what);
 media.getUserMedia=async wanted=>{
  if(!wanted.video)return real(wanted);
  cam.asked++;if(answer==='ask')await new Promise(yes=>cam.allow=yes);
  if(answer==='no')throw new DOMException('Permission denied','NotAllowedError');
  const canvas=Object.assign(document.createElement('canvas'),{width:640,height:400}),ctx=canvas.getContext('2d'),{posed,show}=await import('/src/avatar.js');await show;
  const person=state=>posed({shape:0,hair:0,accessory:0},{look:[0,0],mouth:'laugh',...state},1280,800),down=person({raise:[0,0]}),up=person({raise:[0,1]});
  const draw=()=>{
   const t=performance.now(),waving=cam.hand==='wave',x=waving?Math.sin(t/53)*11:Math.sin(t/900)*6; // three quick, small waves a second, like people do
   ctx.fillStyle='#8a978f';ctx.fillRect(0,0,640,400);ctx.drawImage(cam.hand==='down'?down:up,x,0,640,400);
  };
  if(answer!=='dead')draw();
  const timer=answer==='dead'?0:setInterval(draw,40),stream=canvas.captureStream(25),track=stream.getVideoTracks()[0],stop=track.stop.bind(track);
  cam.live=true;track.stop=()=>{cam.live=false;clearInterval(timer);stop();};
  cam.unplug=()=>{track.stop();track.dispatchEvent(new Event('ended'));};
  return stream;
 };
},answer);

// Says no to the camera and picks the three parts of a cartoon face.
export async function drawInstead(page,parts=['Round','Fluffy','Glasses']){
 await page.locator('#casting-draw').click();await page.locator('#draw-skip').click();
 for(const name of parts)await page.getByRole('button',{name,exact:true}).click();
}
