export class Camera {
 constructor(video,onGesture,onStatus) {
  this.video=video;this.onGesture=onGesture;this.onStatus=onStatus;this.frames=[];this.clip=[];
  this.active=false;this.handUp=false;this.waving=false;this.phase='lobby';this.lastSample=0;
  this.buffer=document.createElement('canvas');this.buffer.width=480;this.buffer.height=300;
  this.ctx=this.buffer.getContext('2d',{willReadFrequently:true});
  this.positions=[];this.gestureSent=false;this.downSince=0;
 }
 async start() {
  try {
   this.stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:400},facingMode:'user'},audio:false});
   this.video.srcObject=this.stream;await this.video.play();this.active=true;this.sample();
   this.onStatus('Camera on. Loading hand detection…');
   try {
    const {FilesetResolver,HandLandmarker}=await import('/vendor/vision.js');
    const files=await FilesetResolver.forVisionTasks('/vision/wasm');
    this.detector=await HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'/vision/hand-landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.5,minTrackingConfidence:.5});
    this.onStatus('Camera ready. Wave when asked.');
   } catch { this.onStatus('Camera on. Use the wave button or Space to play.'); }
   return true;
  }catch(e){this.stop();this.onStatus(e.name==='NotAllowedError'?'Camera declined. The stand-in is happy to cover.':'Camera unavailable. You can still play with the stand-in.');return false;}
 }
 setPhase(phase) {
  if(this.phase===phase)return;this.phase=phase;this.gestureSent=false;this.positions=[];this.downSince=0;this.phaseAt=performance.now();
 }
 sample=()=>{
  if(!this.active)return;
  const now=performance.now();
  if(this.video.readyState>=2 && now-this.lastSample>100){
   this.ctx.drawImage(this.video,0,0,480,300);
   const c=document.createElement('canvas');c.width=480;c.height=300;c.getContext('2d').drawImage(this.buffer,0,0);
   this.frames.push(c);if(this.frames.length>35)this.frames.shift();this.lastSample=now;
   if(this.recordUntil && now>this.recordUntil){this.clip=[...this.frames];this.recordUntil=0;}
   if(this.detector){
    try{
     const r=this.detector.detectForVideo(this.video,now);const h=r.landmarks[0];
     const open=h && [8,12,16].filter(i=>h[i].y<h[i-2].y).length>=2;
     this.handUp=Boolean(open);
     if(open){
      this.downSince=0;this.positions.push({x:h[0].x,t:now});this.positions=this.positions.filter(p=>p.t>now-1600);
      let turns=0,lastSign=0;
      for(let i=1;i<this.positions.length;i++){
       const dx=this.positions[i].x-this.positions[i-1].x;
       if(Math.abs(dx)<.015)continue;
       const sign=Math.sign(dx);if(lastSign&&sign!==lastSign)turns++;lastSign=sign;
      }
      const xs=this.positions.map(p=>p.x);
      if(this.phase==='wave'&&!this.gestureSent&&turns>=2&&Math.max(...xs)-Math.min(...xs)>.12){
       this.gestureSent=true;this.capture();this.onGesture('wave');
      }
     }else if(this.phase==='spotlight'&&!this.gestureSent&&now-this.phaseAt>2000){
      if(!this.downSince)this.downSince=now;
      if(now-this.downSince>1200){this.gestureSent=true;this.onGesture('decline');}
     }
    }catch{}
   }
  }
  this.raf=requestAnimationFrame(this.sample);
 };
 capture(){if(this.active){this.clip=[...this.frames];this.recordUntil=performance.now()+1000;}}
 draw(canvas,index,isOriginal=false,tileState=null) {
  const ctx=canvas.getContext('2d');let source=this.video;
  if(!isOriginal&&this.clip.length){
   const frozen=tileState?.frozen;
   const frame=frozen?Math.floor(this.clip.length*.63):tileState?.action==='wave'?
    Math.floor(((Date.now()-tileState.actionAt+(tileState.clipOffsetMs||0))/110)%this.clip.length):this.clip.length-1;
   source=this.clip[Math.max(0,Math.min(frame,this.clip.length-1))];
  }
  if(!this.active||!source || (source===this.video&&this.video.readyState<2))return;
  ctx.save();ctx.translate(canvas.width,0);ctx.scale(-1,1);
  const w=source.videoWidth||source.width,h=source.videoHeight||source.height;
  const scale=Math.max(canvas.width/w,canvas.height/h),dw=w*scale,dh=h*scale;
  ctx.drawImage(source,(canvas.width-dw)/2,(canvas.height-dh)/2,dw,dh);ctx.restore();
 }
 stop(){this.active=false;cancelAnimationFrame(this.raf);this.stream?.getTracks().forEach(t=>t.stop());this.detector?.close();this.detector=null;this.video.srcObject=null;this.frames=[];this.clip=[];}
}
export class Sound {
 constructor(){this.enabled=false;}
 async toggle(){this.enabled=!this.enabled;if(this.enabled){this.ctx??=new (window.AudioContext||window.webkitAudioContext)();await this.ctx.resume();}return this.enabled;}
 play(kind='join'){
  if(!this.enabled||!this.ctx)return;
  const notes=kind==='interrupt'?[440,330,220]:kind==='exit'?[523,392,261]:[587,784];
  notes.forEach((f,i)=>{const o=this.ctx.createOscillator(),g=this.ctx.createGain(),t=this.ctx.currentTime+i*.1;o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.05,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+.2);o.connect(g);g.connect(this.ctx.destination);o.start(t);o.stop(t+.21);});
 }
 hunt(leaking,proximity){
  if(!this.enabled||!this.ctx||!leaking){if(this.noiseGain)this.noiseGain.gain.value=0;return;}
  if(!this.noise){
   const buffer=this.ctx.createBuffer(1,this.ctx.sampleRate,this.ctx.sampleRate),data=buffer.getChannelData(0);
   for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.3;
   this.noise=this.ctx.createBufferSource();this.noise.buffer=buffer;this.noise.loop=true;
   this.filter=this.ctx.createBiquadFilter();this.filter.type='lowpass';this.noiseGain=this.ctx.createGain();
   this.noise.connect(this.filter);this.filter.connect(this.noiseGain);this.noiseGain.connect(this.ctx.destination);this.noise.start();
  }
  this.filter.frequency.value=180+proximity*3800;this.noiseGain.gain.value=.015+proximity*.22;
 }
}
