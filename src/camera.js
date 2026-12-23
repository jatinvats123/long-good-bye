import { COPY_MEDIA,PARTICIPANTS } from '/shared.js';
import { Portrait } from './portrait.js';
import { Lookout } from './eyes.js';
import { askForCamera } from './casting.js';

const EVERY=125,KEEP=20000; // one picture every eighth of a second, for twenty seconds
const PATIENCE=6000; // a camera that shows nothing for this long is not coming
const HANDS=['wave','countdown','spotlight']; // the scenes that react to a hand
const EXCUSE={declined:'Camera declined. Your drawing will take the call.',dead:'Camera unavailable. Your drawing will take the call.'};
const nothing={blink:0,jaw:0,away:0,awkward:0,motion:0,faceFound:false};

// Your webcam. It keeps the last twenty seconds, cuts them into the moments that
// your eleven copies repeat, and notices when you wave. All of it stays here.
export class Camera{
 constructor(video,onGesture,onChange){
  Object.assign(this,{video,onGesture,onChange});
  this.portrait=new Portrait();this.phase='lobby';this.phaseAt=0;this.stop();
 }

 /* ---------- on and off ---------- */

 // True as soon as there is a picture. The models that look at it follow later.
 async start(){
  this.stop();this.problem='';const request=this.request={};let stream;
  // They download while the browser is still asking for permission.
  this.eyes=new Lookout(()=>{this.video.dataset.sees=Object.keys(this.eyes.sees).join(' ');this.onChange('');});
  try{
   stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:400},facingMode:'user'},audio:false});
   if(this.request!==request)throw Error('Nobody wants it any more.');
   this.stream=stream;this.watch(stream.getVideoTracks()[0]);this.video.srcObject=stream;
   await Promise.race([this.video.play(),new Promise((_,no)=>setTimeout(no,PATIENCE,Error('No picture.')))]);
   if(this.request!==request)throw Error('Nobody wants it any more.');
   this.active=true;this.sample();this.onChange('');return true;
  }catch(e){
   stream?.getTracks().forEach(t=>t.stop());if(this.request!==request)return false;
   this.stop();this.problem=e.name==='NotAllowedError'?'declined':'dead';this.onChange('');return false;
  }
 }
 get excuse(){return EXCUSE[this.problem]||'';}
 // Unplugged, or taken by another app: the avatar steps in instead of a black
 // picture. Our own stop() never fires this event.
 watch(track){
  track?.addEventListener('ended',()=>{
   if(!this.active||this.stream?.getVideoTracks()[0]!==track)return;
   this.stop();this.onChange('Your camera stopped. Your avatar is taking over.');
  });
 }
 stop(){
  this.request=null;this.active=this.rerun=false;cancelAnimationFrame(this.raf);
  this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;this.video.srcObject=null;
  this.eyes?.close();this.eyes=null;delete this.video.dataset.sees;
  this.forget();
 }
 forget(){this.counted=false;this.frames=[];this.moments={};this.positions=[];this.recordUntil=this.waveAt=this.lastSample=0;}
 // You have left, so the camera goes off at once. The ending is a rerun.
 rest(){
  this.picked=false;if(!this.active)return;
  if(!this.moments.wave)this.cutMoments();
  const film=this.moments;this.stop();
  if(film.wave?.length){this.moments=film;this.rerun=true;}
  this.onChange('');
 }
 get onAir(){return this.active||this.rerun;}

 /* ---------- before the show ---------- */

 // You picked a face on the start screen, so nobody asks for one again until this
 // goodbye is over. The note survives a reload and the way to the private meeting.
 get picked(){try{return sessionStorage.getItem('goodbye-picked')==='yes';}catch{return false;}}
 set picked(yes){try{if(yes)sessionStorage.setItem('goodbye-picked','yes');else sessionStorage.removeItem('goodbye-picked');}catch{}}
 // Your camera if you like, otherwise ten seconds to draw. Resolves true when
 // the others in the room have a new face to look at, and null for whoever went
 // back to the start.
 async getReady(onLive){
  if(this.active)return this.portrait.lots();
  if(this.picked){this.chosen=true;return false;}
  this.hurried=false;
  // Whoever goes back from the drawing gets the question again.
  for(;;){
   const answer=await this.canAsk()?await askForCamera(this,onLive):'draw';
   this.chosen=!['late','back'].includes(answer);if(answer==='back')return null;
   if(answer==='on'||answer==='late')return this.portrait.lots();
   const lead={declined:'No camera, no problem. You have ten seconds.',dead:'Your camera did not answer. You have ten seconds.'}[answer];
   if(await this.portrait.edit({...(lead?{lead}:{}),back:'Back'})||this.hurried)return true;
   if(!await this.canAsk()){this.chosen=false;return null;}
  }
 }
 // There is nothing to ask without a camera, or after a "never" to the browser.
 async canAsk(){
  if(!navigator.mediaDevices?.getUserMedia)return false;
  try{const{state}=await navigator.permissions.query({name:'camera'});this.allowed=state==='granted';if(state==='denied')return false;}catch{}
  try{return(await navigator.mediaDevices.enumerateDevices()).some(d=>d.kind==='videoinput');}catch{return true;}
 }
 // The goodbye has begun without waiting for your answer.
 hurry(){this.hurried=true;this.answerNow?.();this.portrait.doneNow?.();}

 /* ---------- recording ---------- */

 setPhase(phase){
  if(this.phase===phase)return;
  this.phase=phase;this.phaseAt=performance.now();this.gestureSent=false;this.positions=[];this.downSince=0;if(phase!=='spotlight')this.byHand=false;
  if(phase==='host'&&!this.rerun)this.forget();
 }
 sample=()=>{
  if(!this.active)return;
  const now=performance.now();
  if(this.video.readyState>=2&&now-this.lastSample>=EVERY){
   this.lastSample=now;
   const canvas=document.createElement('canvas');canvas.width=320;canvas.height=200;this.paint(canvas.getContext('2d'),320,200);
   // The scores arrive a moment later. Until then a frame is like the one before.
   const frame={...nothing,...this.frames.at(-1),canvas,t:now};
   this.frames.push(frame);this.frames=this.frames.filter(f=>f.t>now-KEEP);this.look(frame);
   if(this.recordUntil&&now>=this.recordUntil){this.recordUntil=0;this.cutMoments();}
  }
  this.raf=requestAnimationFrame(this.sample);
 };
 // A television is wide and an upright phone is not. Then the picture shows head
 // and shoulders, with a blur of itself on both sides, the way the news does it.
 paint(ctx,w,h){
  const v=this.video,vw=v.videoWidth,vh=v.videoHeight;if(!vw)return;
  if(vw>vh*1.15){const k=Math.max(w/vw,h/vh);ctx.drawImage(v,(w-vw*k)/2,(h-vh*k)/2,vw*k,vh*k);return;}
  const side=Math.min(vw,vh),top=Math.max(0,Math.min(vh-side,vh*.42-side/2));
  const blur=this.blur??=Object.assign(document.createElement('canvas'),{width:16,height:10});
  blur.getContext('2d').drawImage(v,0,top,side,side,0,0,16,10);
  ctx.drawImage(blur,0,0,w,h);ctx.fillStyle='#2c0c0573';ctx.fillRect(0,0,w,h);
  ctx.drawImage(v,(vw-side)/2,top,side,side,(w-h)/2,0,h,h);
 }
 // The face only chooses which moments to keep, so nobody looks at it once
 // those are cut, nor while you wave: then the hand is all that counts.
 async look(frame){
  const hand=HANDS.includes(this.phase),scoring=!this.moments.idle||this.recordUntil>0;if(!hand&&!scoring)return;
  const face=scoring&&this.phase!=='wave';
  const seen=await this.eyes?.look(this.video,frame.t,{hand,face});if(!seen||!this.active)return;
  frame.motion=seen.motion;Object.assign(frame,seen.face);
  if(hand&&frame.t>=this.phaseAt)this.follow(seen.hand,frame.t);
 }
 // What your hand is doing: waving, raised, or finally down.
 follow(hand,now){
  if(!hand?.open){
   this.downSince||=now;
   if(now-this.downSince>500)this.counted=false;
   // Raised with the button? Then there is no hand that could come down.
   if(this.phase==='spotlight'&&this.byHand&&now-Math.max(this.downSince,this.phaseAt+2000)>1200)this.gesture('decline');
   return;
  }
  this.downSince=0;
  if(this.phase==='wave'){
   this.portrait.point(hand.x,hand.y,now);
   // Real waves are quick, small and blurred, and only a few pictures a second are
   // looked at, so the way of the hand says little. An open hand that moves at all
   // is a wave. So is one that is simply held up, a moment later.
   this.positions=[...this.positions,{x:hand.tip,t:now}].filter(p=>p.t>now-2500);
   const xs=this.positions.map(p=>p.x),held=now-this.positions[0].t,moved=Math.max(...xs)-Math.min(...xs)>.015;
   if(xs.length>=3&&held>=(moved?500:1200))this.gesture('wave');
  }else if(this.phase==='spotlight')this.counted=this.byHand=true;
  // A raised hand stops the exit once. It has to come down before it counts again,
  // or whoever keeps it up would never get out.
  else if(this.phase==='countdown'&&now-this.phaseAt>600&&!this.counted){this.counted=this.byHand=true;this.gesture('raise');}
 }
 // Down for a moment already: the room may say goodbye to your question.
 get lowered(){return this.phase==='spotlight'&&(this.gestureSent||this.active&&this.byHand&&this.downSince>0&&performance.now()-Math.max(this.downSince,this.phaseAt+1200)>500);}
 gesture(name){if(this.gestureSent)return;this.gestureSent=true;this.onGesture(name);}

 /* ---------- cutting the moments ---------- */

 capture(){
  this.portrait.captureWave();if(!this.active)return;
  this.waveAt=performance.now();this.recordUntil=this.waveAt+1000;this.cutMoments();
 }
 cutMoments(){
  if(!this.frames.length)return;
  const all=[...this.frames],used=new Set(),gap=Math.max(1,Math.floor(all.length/12));
  // The best frame for a score, a little away from the ones already taken.
  const pick=score=>{
   const ranked=all.map((f,i)=>({i,score:score(f,i)})).filter(x=>!used.has(x.i)).sort((a,b)=>b.score-a.score);
   const i=(ranked.find(x=>[...used].every(u=>Math.abs(u-x.i)>=gap))||ranked[0])?.i||0;used.add(i);return i;
  };
  const centers={awkward:pick(f=>f.faceFound?f.awkward:f.motion),mouth:pick(f=>f.jaw),away:pick(f=>f.away),fidget:pick(f=>f.motion),idle:pick(f=>-f.motion)};
  const at=this.waveAt||all.at(-1).t,wave=all.filter(f=>Math.abs(f.t-at)<=1000);
  this.moments.wave=wave.length?wave:all.slice(-16);this.moments.echo=this.moments.wave.slice(0,8);
  for(const[name,i]of Object.entries(centers))this.moments[name]=name==='awkward'?[all[i]]:all.slice(Math.max(0,i-4),i+8);
  ['lunch','urgent','boss'].forEach((name,n)=>{
   const i=pick((_,j)=>-Math.abs(j-all.length*(n+1)/4));this.moments[name]=all.slice(Math.max(0,i-3),i+5);
  });
 }

 // The least flattering moment so far, for whoever is frozen.
 worst(){return this.frames.filter(f=>f.faceFound).sort((a,b)=>b.awkward-a.awkward)[0]?.t??performance.now();}

 /* ---------- on television ---------- */

 // The recorded picture a copy shows right now.
 replay(id,tile){
  const cfg=COPY_MEDIA[id]||{};
  // In the opening a tile says itself which moment it shows.
  const at=tile?.seen??(id==='last'?performance.now()-4000:0);
  if(at&&this.active)return(this.frames.findLast(f=>f.t<=at)||this.frames[0])?.canvas;
  const clip=this.moments[cfg.moment]||(this.rerun?this.moments.wave:this.frames);if(!clip?.length)return null;
  const since=(at,rate=1)=>Math.floor(Math.max(0,Date.now()-at)*rate/EVERY);
  let frame=0;
  if(cfg.tokenOnly)frame=tile?.frameToken??0;
  else if(cfg.debounced)frame=tile?.echoAt?Math.min(23,since(tile.echoAt)):0;
  else if(!cfg.still)frame=since((tile?.actionAt||Date.now())+(cfg.delayMs||0),cfg.rate||1);
  return clip[frame%clip.length]?.canvas;
 }
 draw(canvas,index,isOriginal=false,tile=null,id=null){
  id||=isOriginal?'you':PARTICIPANTS[index%PARTICIPANTS.length]?.id;
  if(!this.onAir){this.portrait.draw(canvas,id,tile||{});return;}
  const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
  // You are live. In a rerun, you wave goodbye again.
  let source=isOriginal?this.active?null:this.moments.wave[Math.floor(performance.now()/EVERY)%this.moments.wave.length].canvas:this.replay(id,tile);
  if(!source&&(!this.active||this.video.readyState<2))return;
  if(id==='wifi'&&source){
   this.pixel??=Object.assign(document.createElement('canvas'),{width:64,height:40});
   this.pixel.getContext('2d').drawImage(source,0,0,64,40);source=this.pixel;ctx.imageSmoothingEnabled=false;
  }
  ctx.save();ctx.fillStyle='#3a1206';ctx.fillRect(0,0,W,H);
  // Mirrored, like every meeting shows you to yourself.
  ctx.translate(W/2,H/2);ctx.scale(-1,1);
  if(id==='phone')ctx.rotate(Math.PI/2);if(id==='overachiever')ctx.rotate(-.06);if(id==='lunch')ctx.translate(0,H*.09);
  const zoom={phone:1.5,last:.5,boss:1.3,lunch:1.25,frozen:1.15,polite:1.06,overachiever:1.08}[id]||1;
  if(source){
   const k=Math.max(W/source.width,H/source.height)*zoom,w=source.width*k,h=source.height*k;
   ctx.drawImage(source,-w/2,-h/2,w,h);
   if(id==='echo'){ctx.globalAlpha=.2;for(const side of[-1,1])ctx.drawImage(source,-w/2+side*W*.12,-h/2,w,h);}
  }else{ctx.scale(zoom,zoom);ctx.translate(-W/2,-H/2);this.paint(ctx,W,H);}
  ctx.restore();ctx.imageSmoothingEnabled=true;
 }
}
