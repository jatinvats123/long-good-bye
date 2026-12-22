import { COPY_MEDIA,PARTICIPANTS } from '/shared.js';
import { Voices } from '/src/voices.js';
import { Portrait } from './portrait.js';

export class Camera {
 constructor(video,onGesture,onStatus){Object.assign(this,{video,onGesture,onStatus});this.frames=[];this.clip=[];this.moments={};this.active=false;this.phase='lobby';this.lastSample=0;this.positions=[];this.portrait=new Portrait();}
 async start(){
  try{
   this.stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:400},facingMode:'user'},audio:false});this.watch(this.stream.getVideoTracks()[0]);this.video.srcObject=this.stream;await this.video.play();this.active=true;this.sample();this.onStatus('Camera on. Your moments stay in this browser.');
   try{
    const {FilesetResolver,HandLandmarker,FaceLandmarker}=await import('/vendor/vision.js'),files=await FilesetResolver.forVisionTasks('/vision/wasm');
    const results=await Promise.allSettled([HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'/vision/hand-landmarker.task'},runningMode:'VIDEO',numHands:1}),FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'/vision/face-landmarker.task'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true})]);
    if(!this.active){results.forEach(r=>r.status==='fulfilled'&&r.value.close());return false;}
    this.detector=results[0].status==='fulfilled'?results[0].value:null;this.face=results[1].status==='fulfilled'?results[1].value:null;this.onStatus(this.face?'Camera ready. Recording real moments locally.':'Camera ready. Face model unavailable; awkward frame uses a local motion fallback.');
   }catch{this.onStatus('Camera on. W and H also work.');}return true;
  }catch(e){this.lastError=e.name+': '+e.message;this.stop();this.onStatus(e.name==='NotAllowedError'?'Camera declined. Your drawing will take the call.':'Camera unavailable. Your drawing will take the call.');return false;}
 }
 // Unplugged, or taken by another app: the avatar steps in instead of a black
 // picture. Our own stop() never fires this event.
 watch(track){track?.addEventListener('ended',()=>{if(this.stream?.getVideoTracks()[0]!==track)return;this.stop();this.onStatus('Your camera stopped. Your avatar is taking over.');});}
 beginHost(){this.frames=[];this.clip=[];this.moments={};this.lastSample=0;}
 setPhase(phase){if(this.phase===phase)return;this.phase=phase;this.gestureSent=false;this.positions=[];this.downSince=0;this.phaseAt=performance.now();if(phase==='host')this.beginHost();}
 sample=()=>{
  if(!this.active)return;const now=performance.now();
  if(this.video.readyState>=2&&now-this.lastSample>=125){
   const canvas=document.createElement('canvas');canvas.width=320;canvas.height=200;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(this.video,0,0,320,200);
   // The two trackers take turns: the hand leads while you wave, and everywhere
   // else half the samples are plenty.
   const turn=this.turn=!this.turn,previous=this.frames.at(-1),scoring=this.face&&(!this.moments.idle||this.recordUntil);
   let blink=0,halfEyes=0,jaw=0,away=0,motion=0,faceFound=false,awkward=0;
   // Face scores only choose which moments to keep, so stop once those are cut.
   if(scoring&&this.phase==='wave'&&turn&&previous)({blink,jaw,away,faceFound,awkward}=previous);
   else if(scoring)try{const r=this.face.detectForVideo(this.video,now),b=Object.fromEntries((r.faceBlendshapes?.[0]?.categories||[]).map(c=>[c.categoryName,c.score])),left=b.eyeBlinkLeft||0,right=b.eyeBlinkRight||0;blink=(left+right)/2;halfEyes=Math.max(0,1-Math.abs(left-.5)*2)*Math.max(0,1-Math.abs(right-.5)*2);jaw=b.jawOpen||0;const nose=r.faceLandmarks?.[0]?.[1];away=nose?Math.abs(nose.x-.5):0;faceFound=Boolean(nose);awkward=halfEyes*jaw;}catch{}
   const pixels=ctx.getImageData(0,0,320,200).data;if(this.previousPixels){for(let i=0;i<pixels.length;i+=160)motion+=Math.abs(pixels[i]-this.previousPixels[i]);motion/=pixels.length/160/255;}this.previousPixels=pixels;
   this.frames.push({canvas,t:now,blink,jaw,away,motion,faceFound,awkward});this.frames=this.frames.filter(f=>f.t>now-20000);this.lastSample=now;
   if(this.recordUntil&&now>=this.recordUntil){this.recordUntil=0;this.cutMoments();}
   // Only these scenes react to a hand.
   if(this.detector&&(this.phase==='wave'||turn&&['countdown','spotlight'].includes(this.phase)))try{
    const h=this.detector.detectForVideo(this.video,now).landmarks[0],open=h&&[8,12,16].filter(i=>h[i].y<h[i-2].y).length>=2;this.handUp=Boolean(open);
    if(open){
     if(this.phase==='wave')this.portrait.point(h[0].x,h[0].y,now);
     this.downSince=0;this.positions.push({x:h[0].x,t:now});this.positions=this.positions.filter(p=>p.t>now-1600);let turns=0,last=0;for(let i=1;i<this.positions.length;i++){const dx=this.positions[i].x-this.positions[i-1].x;if(Math.abs(dx)<.015)continue;const sign=Math.sign(dx);if(last&&sign!==last)turns++;last=sign;}
     const xs=this.positions.map(p=>p.x);if(this.phase==='wave'&&!this.gestureSent&&turns>=2&&Math.max(...xs)-Math.min(...xs)>.12){this.gestureSent=true;this.capture();this.onGesture('wave');}
     if(this.phase==='countdown'&&!this.gestureSent&&now-this.phaseAt>600){this.gestureSent=true;this.onGesture('raise');}
    }else if(this.phase==='spotlight'&&!this.gestureSent&&now-this.phaseAt>2000){this.downSince||=now;if(now-this.downSince>1200){this.gestureSent=true;this.onGesture('decline');}}
   }catch{}
  }this.raf=requestAnimationFrame(this.sample);
 };
 capture(){this.portrait.captureWave();if(this.active){this.waveAt=performance.now();this.clip=this.frames.filter(f=>f.t>this.waveAt-1000);this.recordUntil=this.waveAt+1000;this.cutMoments();}}
 cutMoments(){
  if(!this.frames.length)return;const all=[...this.frames],used=new Set(),gap=Math.max(1,Math.floor(all.length/12)),pick=score=>{const ranked=all.map((f,i)=>({i,score:score(f,i)})).filter(x=>!used.has(x.i)).sort((a,b)=>b.score-a.score);const spaced=ranked.find(x=>[...used].every(i=>Math.abs(i-x.i)>=gap));const i=(spaced||ranked[0])?.i||0;used.add(i);return i;};
  const centers={awkward:pick(f=>f.faceFound?f.awkward:f.motion),mouth:pick(f=>f.jaw),away:pick(f=>f.away),fidget:pick(f=>f.motion),idle:pick(f=>-f.motion)};
  const wave=all.filter(f=>f.t>=(this.waveAt||all.at(-1).t)-1000&&f.t<=(this.waveAt||all.at(-1).t)+1000);this.clip=wave.length?wave:all.slice(-16);this.moments.wave=this.clip;this.moments.echo=this.clip.slice(0,8);
  for(const[name,i]of Object.entries(centers))this.moments[name]=name==='awkward'?[all[i]]:all.slice(Math.max(0,i-4),Math.min(all.length,i+8));
  ['lunch','urgent','boss'].forEach((name,n)=>{const i=pick((f,j)=>-Math.abs(j-all.length*(n+1)/4));this.moments[name]=all.slice(Math.max(0,i-3),Math.min(all.length,i+5));});
 }
 draw(canvas,index,isOriginal=false,tileState=null,id=null){
  id||=isOriginal?'you':PARTICIPANTS[index%PARTICIPANTS.length]?.id;const cfg=COPY_MEDIA[id]||{},ctx=canvas.getContext('2d');if(!this.active){this.portrait.draw(canvas,id,tileState||{});return;}
  let source=this.video;if(!isOriginal){const clip=this.moments[cfg.moment]||this.frames;if(id==='last'){const t=performance.now()-4000;source=(this.frames.findLast(f=>f.t<=t)||this.frames[0])?.canvas;}else if(clip?.length){const elapsed=Math.max(0,Date.now()-(tileState?.actionAt||Date.now())-(cfg.delayMs||0));let frame=0;if(cfg.tokenOnly)frame=tileState?.frameToken??0;else if(cfg.debounced)frame=tileState?.echoAt?Math.min(23,Math.floor(Math.max(0,Date.now()-tileState.echoAt)/125))%Math.max(1,clip.length):0;else if(!cfg.still)frame=Math.floor(elapsed*(cfg.rate||1)/125);source=clip[frame%clip.length]?.canvas;}}
  if(!source||(source===this.video&&this.video.readyState<2))return;
  if(id==='wifi'){this.pixel??=document.createElement('canvas');this.pixel.width=64;this.pixel.height=40;this.pixel.getContext('2d').drawImage(source,0,0,64,40);source=this.pixel;ctx.imageSmoothingEnabled=false;}
  ctx.save();ctx.fillStyle='#3a1206';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.translate(canvas.width/2,canvas.height/2);ctx.scale(-1,1);if(id==='phone')ctx.rotate(Math.PI/2);if(id==='overachiever')ctx.rotate(-.06);if(id==='lunch')ctx.translate(0,canvas.height*.09);
  const w=source.videoWidth||source.width,h=source.videoHeight||source.height,zoom=({phone:1.5,last:.5,boss:1.3,lunch:1.25,frozen:1.15,polite:1.06,overachiever:1.08})[id]||1,scale=Math.max(canvas.width/w,canvas.height/h)*zoom,dw=w*scale,dh=h*scale;ctx.drawImage(source,-dw/2,-dh/2,dw,dh);
  if(id==='echo'){ctx.globalAlpha=.2;ctx.drawImage(source,-dw/2+canvas.width*.12,-dh/2,dw,dh);ctx.drawImage(source,-dw/2-canvas.width*.12,-dh/2,dw,dh);}ctx.restore();ctx.imageSmoothingEnabled=true;
 }
 stop(){this.active=false;cancelAnimationFrame(this.raf);this.stream?.getTracks().forEach(t=>t.stop());this.detector?.close();this.face?.close();this.detector=this.face=null;this.video.srcObject=null;this.frames=[];this.clip=[];this.moments={};this.previousPixels=null;}
}

export class Sound{
 constructor(){this.enabled=false;this.lines=new Voices();this.played=new Set();this.nodes=new Set();}
 async enable(){this.ctx??=new(window.AudioContext||window.webkitAudioContext)();await this.ctx.resume();this.enabled=true;this.lines.load(this.ctx);this.lines.volume(true);}
 // Browsers allow sound only after a click. Whoever muted the show stays muted.
 async start(){if(!this.muted)await this.enable();}
 async toggle(){this.muted=this.enabled;if(this.enabled){this.enabled=false;this.stopAll();this.lines.volume(false);}else await this.enable();return this.enabled;}
 async recordBye(){
  await this.enable();const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false}),chunks=[],rec=new MediaRecorder(stream);this.recording=rec;this.recordStream=stream;
  return new Promise((resolve,reject)=>{rec.ondataavailable=e=>chunks.push(e.data);rec.onerror=e=>{stream.getTracks().forEach(t=>t.stop());reject(e.error);};rec.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());clearTimeout(this.recordLimit);try{this.bye=await this.ctx.decodeAudioData(await new Blob(chunks,{type:rec.mimeType}).arrayBuffer());resolve();}catch(e){reject(e);}};rec.start();this.recordLimit=setTimeout(()=>this.finishRecording(),3000);});
 }
 finishRecording(){if(this.recording?.state==='recording')this.recording.stop();}
 // With your own recorded bye, every copy uses that instead of its own line.
 async voice(id,turn,hold=false,extraDelay=0){
  if(!this.enabled||!this.ctx||COPY_MEDIA[id]?.silent)return;const key=id+':'+turn;if(!hold&&this.played.has(key))return;this.played.add(key);const cfg=COPY_MEDIA[id]||{},buffer=this.bye;if(!buffer)return;const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();source.buffer=buffer;source.playbackRate.value=cfg.rate||1;source.detune.value=(cfg.pitch||0)*100;source.loop=hold;gain.gain.value=hold?.035:.25;source.connect(gain);gain.connect(this.ctx.destination);source.start(this.ctx.currentTime+(cfg.delayMs||0)/1000+extraDelay);source.onended=()=>this.nodes.delete(source);this.nodes.add(source);return source;
 }
 sync(s){if(this.bye)this.lines.hush();else this.lines.sync(s?.tileStates,s?.phase,s?.early);for(const[id,t]of Object.entries(s?.tileStates||{})){if(t.action==='bye'&&id!=='echo')this.voice(id,t.actionAt);if(id==='echo'&&t.echoAt&&this.echoTurn!==t.echoAt){this.echoTurn=t.echoAt;for(let i=0;i<3;i++)this.voice('echo',t.echoAt+'-'+i,false,i);}}if(s&&!['complete','alone','expired'].includes(s.phase)&&Date.now()-s.createdAt>75000&&!this.hold){this.hold=true;['polite','phone','last'].forEach(id=>this.voice(id,'hold',true));}if(['complete','alone','expired'].includes(s?.phase)){this.stopAll();this.hold=false;}}
 stopAll(){for(const n of this.nodes)try{n.stop();}catch{}this.nodes.clear();this.hunt(false,0);}
 tone(freq,at,length,volume=.04,type='sine',to=freq){
  const o=this.ctx.createOscillator(),g=this.ctx.createGain(),t=this.ctx.currentTime+at;o.type=type;o.frequency.setValueAtTime(freq,t);if(to!==freq)o.frequency.exponentialRampToValueAtTime(to,t+length);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+length);o.connect(g);g.connect(this.ctx.destination);o.start(t);o.stop(t+length+.02);
 }
 hiss(length,volume,from,to){
  const n=Math.floor(this.ctx.sampleRate*length),b=this.ctx.createBuffer(1,n,this.ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/n);
  const s=this.ctx.createBufferSource(),f=this.ctx.createBiquadFilter(),g=this.ctx.createGain(),t=this.ctx.currentTime;s.buffer=b;f.type='bandpass';f.Q.value=.7;f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(to,t+length);g.gain.value=volume;s.connect(f);f.connect(g);g.connect(this.ctx.destination);s.start();
 }
 // Small studio sounds, made on the spot so there is nothing to download.
 play(kind='join'){
  if(!this.enabled||!this.ctx)return;
  if(kind==='press'){this.tone(190,0,.12,.16,'triangle',70);this.hiss(.05,.10,1800,700);}
  else if(kind==='curtain')this.hiss(1.1,.10,500,1500);
  else if(kind==='bell'){this.tone(1568,0,.7,.035);this.tone(3136,0,.35,.012);}
  else if(kind==='tick')this.tone(1100,0,.05,.05,'square',900);
  else if(kind==='interrupt'){this.tone(233,0,.34,.06,'sawtooth',220);this.tone(185,.32,.62,.06,'sawtooth',150);}
  else if(kind==='win')[523,659,784,1047,1319].forEach((f,i)=>{this.tone(f,i*.10,.45,.05,'triangle');if(i===4){this.tone(784,.42,.9,.04,'triangle');this.tone(1047,.42,.9,.04,'triangle');}});
  else this.tone(587,0,.15,.03);
 }
 hunt(leaking,proximity){if(!this.enabled||!this.ctx||!leaking){if(this.noiseGain)this.noiseGain.gain.value=0;return;}if(!this.noise){const b=this.ctx.createBuffer(1,this.ctx.sampleRate,this.ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*.3;this.noise=this.ctx.createBufferSource();this.noise.buffer=b;this.noise.loop=true;this.filter=this.ctx.createBiquadFilter();this.filter.type='lowpass';this.noiseGain=this.ctx.createGain();this.noise.connect(this.filter);this.filter.connect(this.noiseGain);this.noiseGain.connect(this.ctx.destination);this.noise.start();}this.filter.frequency.value=180+proximity*3800;this.noiseGain.gain.value=.015+proximity*.22;}
 release(){this.finishRecording();this.recordStream?.getTracks().forEach(t=>t.stop());this.stopAll();this.lines.reset();this.bye=null;this.played.clear();}
}
