import { PARTICIPANTS,TERMINAL } from '/shared.js';
import { spoken,words } from './wall.js';
import { posed,sunburst } from './avatar.js';
import { drawPhotoStrip,missedShot } from './photos.js';
import { icon } from './icons.js';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const put=(el,html)=>{if(el&&el.html!==html){el.html=html;el.innerHTML=html;}};
// How your avatar poses in each souvenir photo when the camera is off.
const POSES={trying:[{mouth:'laugh',raise:[0,1],look:[0,0]},['#ffc44a','#ee8a22']],still:[{mouth:'flat',lid:.4,look:[.6,-.2],tilt:.10},['#4c94e8','#2566bd']],floor:[{mouth:'o',raise:[0,1],brow:1,look:[-.7,0]},['#e2452f','#a81c14']],free:[{mouth:'laugh',raise:[1,1],brow:.6},['#ffd35e','#f0a52a']]};
export class Features{
 constructor({getState,getSession,action,start,api,camera,sound,error}){
  Object.assign(this,{getState,getSession,action,start,api,camera,sound,error});
  this.photos=new Map();this.config={dashboardBase:'http://localhost:8288',mode:'inngest-dev'};this.lastTrace=0;this.lastHeartbeat=0;this.proximity=0;this.hunt={found:false,tried:new Map()};
 }
 mount(){
  $('#fast-forward').onclick=()=>this.action('fast');
  $('#watch-mode').onclick=()=>{
   if(!this.getSession())this.start({autoplay:true});
   else this.action('autoplay',{enabled:!this.getState()?.controls?.autoplay});
  };
  document.querySelectorAll('[data-sabotage]').forEach(b=>b.onclick=()=>this.action('sabotage',{kind:b.dataset.sabotage,tileId:'phone'}));
  document.addEventListener('pointermove',e=>this.point(e.clientX,e.clientY));
  document.addEventListener('focusin',e=>{
   const tile=e.target.closest?.('[data-id]');
   if(tile){const r=tile.getBoundingClientRect();this.point(r.x+r.width/2,r.y+r.height/2);}
  });
 }
 runLink(id){
  if(!id)return '<span class="run-pending">queued</span>';
  const route=this.config.mode==='inngest-dev'?'/runs?runID=':'/runs/';
  return '<a class="run-link" href="'+esc(this.config.dashboardBase.replace(/\/$/,'')+route+encodeURIComponent(id))+'" target="_blank" rel="noopener" title="Open real Inngest run '+esc(id)+'">'+esc(id.slice(-8))+'</a>';
 }
 async observeCues(s,restoring=false){
  if(this.photoMeeting!==s.id){
   this.photos.clear();this.photoMeeting=s.id;
   try{
    const saved=JSON.parse(sessionStorage.getItem('goodbye-photos-'+s.id)||'[]');
    for(const item of saved){
     const image=new Image();image.src=item.image;await image.decode();
     this.photos.set(item.id,{canvas:image,caption:item.caption,camera:item.camera});
    }
   }catch{}
  }
  for(const cue of s.captureCues||[]){
   if(this.photos.has(cue.id))continue;
   // Never manufacture a past moment from the current webcam after refresh.
   if(restoring)continue;
   const canvas=document.createElement('canvas');canvas.width=480;canvas.height=300;
   const ctx=canvas.getContext('2d'),video=this.camera.video;
   if(this.camera.active&&video.readyState>=2){
    const name=({trying:'idle',still:'awkward',floor:'away',free:'wave'})[cue.id],moment=this.camera.moments[name]?.[0]?.canvas||video;
    ctx.save();ctx.translate(480,0);ctx.scale(-1,1);ctx.drawImage(moment,0,0,480,300);ctx.restore();
   }else if(!this.camera.portrait.value?.strokes?.length){
    const[pose,colours]=POSES[cue.id]||POSES.trying,art=posed(this.camera.portrait.value.avatar,pose,960,600);
    if(art){ctx.drawImage(sunburst(480,300,colours),0,0);ctx.drawImage(art,0,0,480,300);}else this.camera.portrait.draw(canvas,'you');
   }else this.camera.portrait.draw(canvas,'you');
   this.photos.set(cue.id,{canvas,caption:cue.caption,camera:this.camera.active});
   try{
    const saved=[...this.photos].map(([id,p])=>({id,caption:p.caption,camera:p.camera,image:p.canvas.toDataURL?p.canvas.toDataURL('image/jpeg',.8):p.canvas.src}));
    sessionStorage.setItem('goodbye-photos-'+s.id,JSON.stringify(saved));
   }catch{}
  }
 }
 bubbles(s){
  for(const p of[{id:'you'},...PARTICIPANTS]){
   const tile=$('[data-id="'+p.id+'"]');if(!tile)continue;
   const t=s.tileStates[p.id],crashed=Boolean(s.crashed?.[p.id]);
   tile.classList.toggle('copy-crashed',crashed);tile.classList.toggle('is-heard',!crashed&&this.sound.lines.speaking===p.id);tile.classList.toggle('is-done',t?.action==='leave');
   tile.dataset.action=crashed?'crashed':t?.action||'waiting';
   const line=crashed?'Crashed. Retrying one step.':performance.now()-this.hunt.tried.get(p.id)<1500?'Not me!':this.sound.bye?t?.action==='bye'?t.line||'…':'':this.sound.lines.bubble(p.id,t?.action);words(tile.querySelector('.tile-bubble'),line);
  }
  spoken(this.sound.lines);
 }
 update(s){
  const active=Boolean(s)&&!TERMINAL.includes(s.phase);
  $('#fast-forward').disabled=!active||s.controls.fast;
  $('#fast-forward').textContent=s?.controls.fast?'Fast-forward on':'Fast-forward »';
  $('#watch-mode').textContent=s?.controls.autoplay?'Pause autoplay':'Watch it play itself';
  $('#watch-mode').disabled=Boolean(s)&&TERMINAL.includes(s.phase);
  document.querySelectorAll('[data-sabotage]').forEach(b=>b.disabled=!active||['boot','host','wave'].includes(s.phase));
  if(!s)return;
  this.bubbles(s);
  put($('#speaking-queue'),(s.activeSpeakers||[]).map(id=>'<li class="queue-active"><span>Speaking</span>'+esc(PARTICIPANTS.find(t=>t.id===id)?.name)+'</li>').join('')+
   (s.speakingQueue||[]).map(t=>'<li><span>'+(t.priority?'Priority +'+t.priority:'Queued')+'</span>'+esc(t.name)+'</li>').join('')||'<li class="empty-queue">Nobody is waiting to speak right now.</li>');
  put($('#chat-burst'),(s.chat||[]).slice(-4).map(t=>'<p>'+esc(t.text)+' <small>batched</small></p>').join('')||'<p>The chat has not caught up yet.</p>');
  const latest=s.trace.at(-1);
  $('#live-operation').innerHTML=latest?'<p>'+esc(latest.message)+'</p>'+this.runLink(latest.runId):'Waiting for a real run.';
  const seen=new Set(s.trace.flatMap(t=>t.primitives));
  $('#live-primitive-count').textContent=seen.size+' / 12 fired';
  if(s.phase==='mic-hunt')this.setupHunt(s);else this.endHunt(true);
  if(s.phase==='complete'){
   $('#notes-status')&&( $('#notes-status').textContent=s.forced?'You left early. Pending goodbyes were cancelled.':s.notes?'Minutes written by the '+(s.notes.source==='ai'?'AI notetaker':'scripted notetaker')+'. Style: '+s.notes.style+'.':'The notetaker is finishing.');
   $('#download-receipt')&&($('#download-receipt').disabled=!s.notes);
   $('#download-receipt')&&($('#download-receipt').hidden=Boolean(s.forced));
   if(s.cameo&&$('#phone-cameo'))$('#phone-cameo').innerHTML='<strong>'+esc(s.cameo.name.replace(' — ',', '))+'</strong><span>'+esc(s.cameo.line)+'</span>'+this.runLink(s.cameo.runId);this.strip($('#strip'));
   if($('#scorer-status'))$('#scorer-status').textContent=s.forced?'The notetaker experiment was not started after this early exit.':s.scoring?
    (s.scoring.cloud?'Agent Evals scored these minutes in Inngest Cloud: ':'Agent Evals scored these minutes locally: ')+(s.scoring.outcome?'downloaded.':'not downloaded.'):
    s.notes?'Agent Evals is waiting to see if you download anything.':'';
  }
  this.sound.hunt(s.phase==='mic-hunt'&&s.mic.leaking&&!this.hunt.found,this.proximity);
 }
 // The television answers at once. The server hears about it and has the last word.
 press(id){
  const s=this.getState(),h=this.hunt;if(s?.phase!=='mic-hunt'||s.mic.muted||h.found||h.tried.has(id)||!PARTICIPANTS.some(p=>p.id===id))return;
  if(id===s.mic.culprit){h.found=true;this.sound.hunt(false,0);this.sound.play('bell');this.endHunt();}
  else{
   h.tried.set(id,performance.now());const tile=$('[data-id="'+id+'"]'),b=tile?.querySelector('.mute-copy');
   if(b){b.classList.add('is-quiet');b.setAttribute('aria-disabled','true');b.setAttribute('aria-label',b.getAttribute('aria-label').replace('Mute ','')+': quiet');b.innerHTML=icon('micOff')+'<span>Quiet</span>';}
   this.bubbles(s);setTimeout(()=>{const now=this.getState();if(now)this.bubbles(now);},1500);
  }
  this.action('mute',{tileId:id});
 }
 endHunt(over=false){document.querySelectorAll('.mute-copy').forEach(b=>b.remove());if(over)this.hunt={found:false,tried:new Map()};}
 setupHunt(s){
  if(s.mic.muted||this.hunt.found)this.endHunt();
  else for(const p of PARTICIPANTS){
   const tile=$('[data-id="'+p.id+'"]');if(!tile||tile.querySelector('.mute-copy'))continue;
   const b=document.createElement('button');b.className='mute-copy';b.innerHTML=icon('mic')+'<span>Mute</span>';b.setAttribute('aria-label','Mute '+p.name);b.onclick=()=>this.press(p.id);tile.append(b);
  }
  const hint=$('#hunt-hint');if(hint)hint.textContent=s.mic.quiet?'Quiet confirmed. Nobody breathe.':s.mic.muted?'Got them. Waiting for proper silence.':s.mic.hint||(matchMedia('(hover: none)').matches?'One of these is eating. Tap to mute them.':'Move over the boxes and listen. Mute the one who is eating.');
 }
 point(x,y){
  const s=this.getState();if(s?.phase!=='mic-hunt'||!s.mic.leaking||this.hunt.found){this.proximity=0;return;}
  const tile=$('[data-id="'+s.mic.culprit+'"]');if(!tile)return;
  const r=tile.getBoundingClientRect(),d=Math.hypot(x-r.x-r.width/2,y-r.y-r.height/2);
  this.proximity=Math.max(.03,1-d/650);
  const signal=$('#hunt-waveform');if(signal)signal.style.setProperty('--signal',String(this.proximity));
  const meter=$('#signal-label');if(meter)meter.textContent=this.proximity>.8?'That is definitely a sandwich.':this.proximity>.45?'Warmer. Is that lettuce?':'Faint chewing, somewhere.';
  this.sound.hunt(true,this.proximity);
 }
 async stats(){
  try{const s=await this.api('/api/stats');$('#human-counter').textContent=s.stuck+(s.stuck===1?' human':' humans')+' stuck in here right now. '+s.escaped+' escaped today.';
   $('#human-counter').title='Active visitor sessions with a 90-second presence window. Escaped today is counted in UTC. Arrivals and escapes are saved by Inngest batchEvents.';}
  catch{}
 }
 async heartbeat(){
  const s=this.getState();if(!s||(['complete','expired'].includes(s.phase))||Date.now()-this.lastHeartbeat<20000)return;
  this.lastHeartbeat=Date.now();await this.action('heartbeat');
 }
 async download(kind){
  try{
   if(kind==='photo'){
    const canvas=await drawPhotoStrip(this.shots(),this.photos.get('trying')?.camera?'Real webcam frames, saved only on this device':'Taken with the camera off');
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('Could not build the photo strip.');
    this.save(blob,'the-long-goodbye-photo-strip.png');
   }else{
    const session=this.getSession(),r=await fetch('/api/meetings/'+session.id+'/artifact?kind='+kind,{headers:{'X-Meeting-Token':session.token}});
    if(!r.ok)throw Error((await r.json()).error);
    this.save(await r.blob(),kind==='calendar'?'the-follow-up.ics':'meeting-minutes.txt');
   }
   if(kind==='minutes'||kind==='photo')await this.action('download',{kind});
  }catch(e){this.error(e.message);}
 }
 shots(){return['trying','still','floor','free'].map(id=>{const p=this.photos.get(id);return{image:p?.canvas,caption:p?.caption||'You left before this one'};});}
 // A row of the same four photos on the ending screen.
 strip(canvas){
  if(!canvas)return;const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);
  this.shots().forEach((s,i)=>{const x=8+i*248;ctx.save();ctx.translate(x+120,95);ctx.rotate([-.022,.016,-.012,.024][i]);ctx.fillStyle='#fff4d6';ctx.beginPath();ctx.roundRect(-118,-82,236,164,8);ctx.fill();if(s.image)ctx.drawImage(s.image,-109,-73,218,146);else missedShot(ctx,-109,-73,218,146);ctx.restore();});
 }
 save(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();this.urls??=[];this.urls.push(url);}
 reset(){if(this.photoMeeting)sessionStorage.removeItem('goodbye-photos-'+this.photoMeeting);this.photoMeeting=null;this.photos.clear();for(const url of this.urls||[])URL.revokeObjectURL(url);this.urls=[];this.lastHeartbeat=0;this.proximity=0;this.sound.hunt(false,0);}
}
