import { PARTICIPANTS } from '/shared.js';
import { CLIPS,MOUTH_RATE } from '/src/voice-clips.js';

// The recorded goodbyes. Inngest decides when each copy may speak; this only
// makes them polite, so one joke is finished before the next one starts.
const TALKING=new Set(['goodbyes','wrap','countdown']),BEFORE=new Set(['lobby','boot','host','wave']),STALE=20000,LOUD=.6,JAW=.06;
// First come, first heard. Only two jokes jump the queue, because they are
// funniest while their copy is still waving.
const RANK={enthusiast:0,frozen:1},rank=w=>RANK[w.id]??2;
const LINE=Object.fromEntries(PARTICIPANTS.map(p=>[p.id,p.line]));
export class Voices{
 constructor(){this.buffers=new Map();this.playing=new Map();this.changed=()=>{};this.reset();}
 reset(){this.hush();clearTimeout(this.timer);this.asked=new Set();this.waiting=[];this.free=0;this.late=0;this.fresh=false;this.over=false;}
 // Fetched as soon as sound is allowed, long before the first copy speaks.
 load(ctx){
  if(!this.ctx){this.ctx=ctx;this.out=ctx.createGain();this.out.connect(ctx.destination);}
  for(const id of Object.keys(CLIPS))if(!this.buffers.has(id)){this.buffers.set(id,null);fetch('/voices/'+id+'.mp3').then(r=>r.ok?r.arrayBuffer():Promise.reject()).then(b=>ctx.decodeAudioData(b)).then(b=>this.buffers.set(id,b)).catch(()=>this.buffers.delete(id));}
 }
 volume(on){if(this.out)this.out.gain.value=on?LOUD:0;}
 get speaking(){return this.now?.id||null;}
 get line(){return LINE[this.speaking]||'';}
 // Words for a copy's speech bubble.
 bubble(id,action){return this.speaking===id?this.line:action!=='bye'?'':id==='frozen'?'…':'Bye!';}
 // {level: 0 to 1, t: seconds in} while this copy is talking, otherwise null.
 mouth(id){
  const turn=this.playing.get(id);if(!turn)return null;
  // Wireless headphones play a little late, so the mouth waits for them. A jaw
  // needs a moment to move, so it also reads slightly ahead.
  const late=turn.source&&this.ctx.outputLatency||0,t=Math.max(0,(performance.now()-turn.at)/1000-late);
  return{t,level:Number(CLIPS[id].mouth[Math.floor((t+JAW)*MOUTH_RATE)]||0)/9};
 }
 // early: in a shared room nobody queues to speak, so a copy talks as it waves.
 sync(states,phase,early=false){
  if(BEFORE.has(phase)||phase==='alone'||phase==='expired'){if(this.asked.size||this.over||this.now)this.reset();this.phase=phase;this.fresh=true;return;}
  // After a page refresh, goodbyes that were already said are not repeated.
  const seen=this.fresh;this.fresh=true;this.phase=phase;
  for(const[id,t]of Object.entries(states||{}))if((t.action==='bye'||t.action==='leave'||early&&t.action==='wave'||id==='echo'&&t.echoAt)&&!this.asked.has(id)){this.asked.add(id);if(seen&&!this.over&&CLIPS[id]&&id!=='last')this.waiting.push({id,at:performance.now()});}
  if(phase==='complete'){
   // One sentence may still be on its way out, the manager's if there is a
   // choice. Then the old laptop, only just connected, greets an empty room.
   if(!this.over&&seen){const now=performance.now(),w=this.waiting.find(w=>w.id==='boss')||this.best();this.waiting=w&&this.free-now<700?[w]:[];this.late=now+1900;this.over=true;this.next();}
   this.over=true;return;
  }
  if(!TALKING.has(phase)){this.hush();return;}
  this.next();
 }
 best(){return this.waiting.length?this.waiting.reduce((a,b)=>rank(b)<rank(a)?b:a):null;}
 next(){
  clearTimeout(this.timer);if(!this.over&&!TALKING.has(this.phase))return;
  const now=performance.now(),later=at=>{this.timer=setTimeout(()=>this.next(),at-now);};
  this.waiting=this.waiting.filter(w=>now-w.at<STALE);const w=this.best();
  if(!w){
   if(!this.late)return;const at=Math.max(this.late,this.free+500);if(now<at)return later(at);
   this.late=0;return this.speak('last');
  }
  if(now<this.free)return later(this.free);
  this.waiting.splice(this.waiting.indexOf(w),1);this.speak(w.id);this.next();
 }
 speak(id){
  const clip=CLIPS[id],at=performance.now(),buffer=this.buffers.get(id),turn=this.now={id,at};this.playing.set(id,turn);this.free=at+clip.next*1000+(this.waiting.length>1?0:140);
  if(buffer&&this.ctx.state==='running'){const s=turn.source=this.ctx.createBufferSource(),g=turn.level=this.ctx.createGain();s.buffer=buffer;s.connect(g);g.connect(this.out);s.start();}
  setTimeout(()=>{if(this.playing.get(id)===turn)this.playing.delete(id);if(this.now===turn){this.now=null;this.changed();}},clip.seconds*1000);this.changed();
 }
 // Interrupted, not chopped: fade for a moment, then stop.
 hush(){
  for(const n of this.playing.values())if(n.source)try{const t=this.ctx.currentTime;n.level.gain.setTargetAtTime(0,t,.03);n.source.stop(t+.2);}catch{}
  this.playing.clear();if(this.now){this.now=null;this.changed();}
 }
}
