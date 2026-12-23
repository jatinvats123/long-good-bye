import { COPY_MEDIA } from '/shared.js';
import { Voices } from '/src/voices.js';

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
 play(kind='join',n=0){
  if(!this.enabled||!this.ctx)return;
  if(kind==='press'){this.tone(190,0,.12,.16,'triangle',70);this.hiss(.05,.10,1800,700);}
  // A television comes on. Every one is a step higher than the one before.
  else if(kind==='switch'){const note=294*2**([0,2,4,7,9,12,14,16,19,21,24,26][n]/12);this.hiss(.10,.07,3200,1100);this.tone(note,.02,.26,.05,'triangle');this.tone(note*2,.02,.12,.015);}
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
