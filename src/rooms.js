import { ROOM_TILE_CAP } from '/shared.js';
import { Live } from './live.js';
import { drawPortrait } from './portrait.js';
import { Buzzer } from './buzzer.js';
import { drawPhotoStrip } from './photos.js';
import { icon } from './icons.js';
import { esc,wall,wings,spoken,words,alone,madeFor } from './wall.js';
import { featureCard } from './lights-ui.js';
const $=s=>document.querySelector(s);
const count=(n,one,many)=>n+' '+(n===1?one:many);
const put=(el,html)=>{if(el&&el.html!==html){el.html=html;el.innerHTML=html;return true;}};

export class Room{
 constructor({camera,sound,sam,theatre,lights,error,onState,privateMeeting,record,scene,say}){Object.assign(this,{camera,sound,sam,theatre,lights,error,onState,privateMeeting,record,scene,say});this.pending=new Map();this.active=false;this.state=null;this.lastRender='';}
 headers(){return{'Content-Type':'application/json','X-Person-Id':this.session.person,'X-Room-Token':this.session.token,'X-Join-Request':this.session.requestId};}
 async api(path,body){const r=await fetch('/api/rooms'+path,{method:body?'POST':'GET',headers:this.session?this.headers():{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const j=await r.json();if(!r.ok)throw Error(j.error||'Room unavailable.');return j;}
 async join(){
  this.active=true;const code=location.pathname.startsWith('/room/')?location.pathname.split('/')[2]:(await this.api('/current')).code;
  let identity={};try{identity=JSON.parse(localStorage.getItem('goodbye-visitor')||'{}');}catch{}
  let saved=JSON.parse(sessionStorage.getItem('goodbye-room')||'null');
  const takeLock=person=>new Promise(resolve=>{navigator.locks.request('goodbye-room-'+person+'-'+code,{ifAvailable:true},lock=>{resolve(Boolean(lock));if(lock)return new Promise(release=>this.releaseLock=release);});});
  let alone=false;
  if(navigator.locks&&identity.id){
   // The browser knows whether another tab of yours is really in here. One that
   // was just closed gets a moment to let go.
   alone=await takeLock(identity.id)||(await new Promise(r=>setTimeout(r,250)),await takeLock(identity.id));
   if(!alone)saved=null; // A cloned tab must go through fail-fast admission.
  }
  if(saved&&saved.room===code)this.session=saved;
  else{
   this.tab??=crypto.randomUUID();this.session=await this.api('/join',{...(code?{code}:{}),tab:this.tab,alone,visitorId:identity.id,visitorToken:identity.token});localStorage.setItem('goodbye-visitor',JSON.stringify({id:this.session.person,token:this.session.visitorToken}));sessionStorage.setItem('goodbye-room',JSON.stringify(this.session));
  }
  if(navigator.locks&&!this.releaseLock)await takeLock(this.session.person);
  this.waiting=true;this.render();let initial=this.session.subscription;
  this.live=new Live({token:async()=>{if(initial){const t=initial;initial=null;return t;}return this.api('/'+this.session.room+'/subscription',{});},snapshot:()=>this.snapshot(),message:m=>this.message(m),status:t=>{const live=t.startsWith('Connected');$('#connection').textContent=live?'Connected to Inngest Realtime':t;$('#connection').classList.toggle('is-live',live);}});this.live.start();
  clearInterval(this.heartbeat);this.heartbeat=setInterval(()=>{if(!this.waiting)this.action('heartbeat');},20000);
 }
 async snapshot(){const result=await this.api('/'+this.session.room);if(!this.active)return;this.waiting=result.status!=='admitted';if(result.status==='rejected'){this.reject();return;}if(result.status==='expired'){this.live?.stop();this.releaseLock?.();this.releaseLock=null;sessionStorage.removeItem('goodbye-room');this.session=null;this.portraitSent=false;await this.join();return;}this.state=result.state;this.pending.clear();this.changed();if(!this.waiting&&!this.portraitSent){this.portraitSent=true;await this.action('portrait',{portrait:this.camera.portrait.value});}}
 async message(m){
  if(m.topic==='admission'&&m.data.requestId===this.session.requestId){if(m.data.status==='rejected'){this.reject();return;}if(m.data.status==='admitted'){this.waiting=false;await this.snapshot();}return;}
  if(m.topic!=='state'||!this.state)return;const delta=m.data;if(delta.revision<=this.state.revision)return;this.pending.set(delta.revision,delta);
  while(this.pending.has(this.state.revision+1)){const d=this.pending.get(this.state.revision+1);this.pending.delete(d.revision);Object.assign(this.state,d.patch);for(const[id,member]of Object.entries(d.members||{})){if(member)this.state.members[id]=member;else delete this.state.members[id];}this.state.revision=d.revision;if(typeof d.people==='number')this.state.people=d.people;}
  if(this.pending.size){clearTimeout(this.gapTimer);this.gapTimer=setTimeout(()=>this.snapshot().catch(e=>this.error(e.message)),1200);}this.changed();
 }
 reject(){this.waiting=true;this.rejected=true;clearInterval(this.heartbeat);this.live?.stop();sessionStorage.removeItem('goodbye-room');this.render();}
 async action(action,data={}){
  if(!this.session||this.waiting)return;
  try{if(action==='wave'){this.sound.start().then(()=>this.soundUI?.()).catch(()=>{});this.camera.capture();this.theatre.wave();data.wave=this.camera.portrait.wave;}
   await this.api('/'+this.session.room+'/action',{action,requestId:crypto.randomUUID(),...(this.state?.round?{roundId:this.state.round.id}:{}),...data});if(action==='wave')this.waveSent=this.state.round.id;
  }catch(e){this.error(e.message);}
 }
 async leave(){
  Buzzer.set({id:'room-leave',lines:['Trying','to leave'],locked:true});this.leaving=true;
  try{
   await this.sound.start();this.soundUI?.();
   if(!this.camera.active)await this.changeFace();
   await this.action('leave');
  }finally{this.leaving=false;this.render();}
 }
 async changeFace(){await this.camera.portrait.edit();this.theatre.apply();await this.action('portrait',{portrait:this.camera.portrait.value});}
 changed(){
  const s=this.state;if(!s){this.render();return;}
  if(s.round&&!['lobby','complete'].includes(s.phase)&&this.sawRound!==s.round.id){this.sawRound=s.round.id;sessionStorage.setItem('goodbye-round',s.round.id);}
  const fresh=this.missed(s),phase=fresh?'lobby':s.phase;
  this.onState(s);this.camera.setPhase(phase);this.sound.sync({tileStates:fresh?{}:s.copies,phase:fresh?'lobby':this.looking(s),early:true,createdAt:!fresh&&s.startedAt||Date.now()});
  if(phase==='complete'&&this.lastPhase!=='complete'){
   this.savedMoments=Object.fromEntries(['idle','awkward','away','wave'].map(name=>[name,this.camera.moments[name]?.[0]?.canvas]));
   if(this.camera.active)try{sessionStorage.setItem('room-photos-'+s.round.id,JSON.stringify(Object.fromEntries(Object.entries(this.savedMoments).filter(([,c])=>c).map(([k,c])=>[k,c.toDataURL('image/jpeg',.8)]))));}catch{}
   this.camera.stop();
  }this.lastPhase=phase;
  this.render();
 }
 keys(){return '<button id="room-camera" class="key" aria-pressed="'+this.camera.active+'">'+icon('camera')+'<span>'+(this.camera.active?'Camera on':'Use my camera')+'</span></button><button id="record-bye" class="key">'+icon('mic')+'<span>Record my bye</span></button><p class="key-links"><button id="room-draw">Change my face</button><button id="room-link">Copy join link</button><button id="private-room">Private meeting</button></p><p id="mode-label" class="fine">'+(this.camera.active?'Camera on. Other people only see your drawing.':'Camera and mic are optional.')+'</p>';}
 bind(){
  const on=(id,call)=>{const b=$('#'+id);if(b)b.onclick=()=>Promise.resolve(call(b)).catch(e=>this.error(e.message));};
  on('room-camera',async b=>{b.disabled=true;if(this.camera.active)this.camera.stop();else await this.camera.start();this.refresh();});
  on('record-bye',()=>this.record());on('room-minutes',()=>this.downloadMinutes());on('room-photo',()=>this.photo());on('room-draw',()=>this.changeFace());on('private-room',()=>this.privateMeeting());
  on('room-link',async b=>{await navigator.clipboard.writeText(location.origin+'/room/'+this.state.code);b.textContent='Link copied';setTimeout(()=>{b.textContent='Copy join link';},2500);});
 }
 people(shown,overflow){return '<div class="humans"><h3>Real people here</h3><div class="presence-grid">'+shown.map(m=>'<article class="human" data-person="'+esc(m.id)+'"><canvas width="160" height="100" aria-label="'+esc(m.name)+'"></canvas><strong>'+(m.id===this.session.person?'You':esc(m.name)+(m.ghost?' (ghost)':''))+'</strong><span class="person-action"></span></article>').join('')+'</div>'+(overflow>0?'<p class="fine">And '+overflow+' more trying to leave.</p>':'')+'</div>';}
 // An ending belongs to the tabs that watched the round. Anyone who opens a
 // finished room gets the opening stage and can start the next goodbye.
 missed(s){return s.phase==='complete'&&(this.sawRound??=sessionStorage.getItem('goodbye-round'))!==s.round?.id;}
 // The room waits in its wave phase until everybody has waved. Once yours is
 // in, you watch your own eleven copies take their turns.
 looking(s){return this.missed(s)?'lobby':s.phase==='wave'&&(this.waveSent===s.round?.id||s.round?.timeouts.includes(this.session.person))?'goodbyes':s.phase;}
 refresh(){this.theatre.apply();this.keysHtml='';this.render();}
 render(){
  const stage=$('#stage'),panel=$('#panel'),controls=$('#controls'),s=this.state,controlsTo=html=>{if(this.keysHtml!==html){this.keysHtml=html;controls.innerHTML=html;this.bind();}};
  if(this.waiting){
   this.scene('lobby');$('#human-counter').textContent='';
   stage.innerHTML=this.rejected?'<div class="notice-card" role="alert"><h2>One you per meeting.</h2><p>Your other tab is already in this meeting. Please use that tab.</p></div>':wings()+alone();panel.innerHTML='';
   controlsTo('<p class="key-links"><button id="private-room">Private meeting</button></p>');
   Buzzer.set(this.rejected?{id:'room-leave',lines:['Seat','taken'],locked:true}:{id:'room-leave',lines:['Finding','your seat'],locked:true});
   this.say('One meeting. Twelve versions of you. Just try to leave.');return;
  }
  if(!s)return;const phase=this.looking(s),me=this.session.person,members=Object.values(s.members),people=s.people??members.filter(m=>!m.ghost).length,hasCopies=!['lobby','host','complete'].includes(phase),cap=ROOM_TILE_CAP-(hasCopies?12:0)-(phase==='spotlight'?1:0),shown=members.slice(0,cap),overflow=Math.max(0,people-cap),others=members.filter(m=>m.id!==me);
  const floor=phase==='spotlight'&&s.spotlight.id!==me?s.members[s.spotlight.id]?.portrait||s.spotlight.portrait||{avatar:{}}:null;
  this.scene(phase,{tiles:phase==='lobby'?{}:s.copies||{},samFrame:s.samFrame||0,deadline:phase==='countdown'?s.exitDeadline:0,people:phase==='lobby'?[null,...others.slice(0,11)]:null,floor});
  $('#participant-count').textContent=count(people,'person','people');$('.meeting-id').textContent=s.title;
  $('#human-counter').textContent=phase==='lobby'?(people>1?count(people-1,'other person is','other people are')+' stuck in here with you.':'You are the first one here.')+(s.stats.fannedOut?' '+count(s.stats.fannedOut,'goodbye','goodbyes')+' said so far.':''):'';
  // At the end the panel stays put: people leave and the minutes arrive late.
  const signature=(phase==='complete'?[phase,s.round?.id,s.stats.fannedOut,s.stats.cancelled]:[phase,phase==='lobby'?others.slice(0,11).map(m=>m.id+m.ghost).join():shown.map(m=>m.id).join(),s.round?.id,overflow,s.spotlight?.id]).join('|');
  if(signature!==this.lastRender){
   const entering=this.lastRender.split('|')[0]!==phase;this.lastRender=signature;
   if(entering&&['host','wave','countdown'].includes(phase))this.sound.play('curtain');if(entering&&phase==='spotlight')this.sound.play('interrupt');if(entering&&phase==='complete')this.sound.play('win');
   const flat=alone(floor?s.spotlight.name:'You'),grid=['goodbyes','mic-hunt','wrap'].includes(phase);
   if(phase==='lobby')stage.innerHTML=wings(['',...others.slice(0,11).map(m=>m.name+(m.ghost?' (ghost)':''))])+flat;
   else if(phase==='host')stage.innerHTML='<div class="flat-sam"><canvas data-sam width="640" height="480" aria-hidden="true"></canvas></div>';
   else if(grid){if(!stage.querySelector('[data-copy]'))stage.innerHTML=wall({attr:'data-copy',joined:true});}
   else if(phase==='complete'&&this.lights.recapping){if(!stage.querySelector('.is-recap'))stage.innerHTML=this.lights.wall();}
   else stage.innerHTML=(phase==='spotlight'?'':wings())+flat;
   const heading={host:'Sam is wrapping up',wave:'Wave goodbye to the whole room',goodbyes:'Everyone wants to say goodbye',countdown:'',spotlight:floor?'Nobody is leaving yet':'The floor is yours'}[phase]??'One last goodbye';
   if(phase==='lobby')panel.innerHTML='';
   else if(phase==='complete'){
    panel.innerHTML='<h2 class="ending">This meeting could have been an event.</h2>'+this.lights.head('Everyone left the meeting.')+'<div class="score"><div><strong>'+people+'</strong><span>'+(people===1?'person':'people')+' set free</span></div><div><strong>'+s.stats.fannedOut+'</strong><span>'+(s.stats.fannedOut===1?'goodbye':'goodbyes')+' fanned out</span></div><div><strong>'+s.stats.cancelled+'</strong><span>'+(s.stats.cancelled===1?'exit':'exits')+' cancelled</span></div></div><p id="room-notes-status" class="fine"></p><div class="prize"><h3>Leave your ghost behind?</h3><p>Only your drawing and your wave stay here, for 24 hours.</p><button id="ghost-yes" class="key">'+icon('ghost')+'<span>Leave my ghost</span></button></div>';
    $('#ghost-yes').onclick=async()=>{await this.action('ghost');$('#ghost-yes span').textContent='Ghost saved. Thank you.';$('#ghost-yes').disabled=true;};
   }else{
    panel.innerHTML=(heading?'<h2>'+heading+'</h2>':'')+'<p id="room-prompt" role="status"></p>'+(phase==='countdown'?'':featureCard())+(phase==='countdown'?'':this.people(shown,overflow));
   }
  }
  const minutes=$('#room-notes-status'),credit=s.notes?'Minutes written by the '+(s.notes.source==='ai'?'AI notetaker.':'scripted notetaker.'):'The notetaker is finishing.';if(minutes&&minutes.textContent!==credit)minutes.textContent=credit;
  if(phase==='lobby')controlsTo(this.keys());
  else if(phase==='countdown')controlsTo('<p class="countdown-note">Everyone leaves in <strong id="exit-seconds">6</strong></p><p class="fine">Keyboard: <kbd>H</kbd> to raise your hand</p>');
  else if(phase==='wave')controlsTo('<p class="fine">Keyboard: <kbd>W</kbd> or <kbd>Space</kbd></p>');
  else if(phase==='complete')controlsTo('<div class="key-pair"><button id="room-photo" class="key" aria-label="Download your photo strip">'+icon('film')+'<span>Photo strip</span></button><button id="room-minutes" class="key" aria-label="Download the room minutes" '+(s.notes?'':'disabled')+'>'+icon('minutes')+'<span>Minutes</span></button></div><p class="key-links"><a href="/?private=1">Private meeting</a></p>'+madeFor());
  else controlsTo('');
  if(!this.leaving)Buzzer.set(phase==='lobby'?{id:'room-leave',lines:['Leave','meeting'],call:true,press:()=>this.leave().catch(e=>this.error(e.message))}:
   phase==='wave'?{id:'room-wave',lines:['Wave','goodbye'],call:true,press:()=>this.action('wave').then(()=>this.render())}:
   phase==='countdown'?{id:'room-raise',lines:['Raise','hand'],press:()=>this.action('raise')}:
   phase==='spotlight'&&!floor?{id:'room-decline',lines:['I have','nothing','to add'],label:'I have nothing to add',call:true,press:()=>this.action('decline')}:
   phase==='complete'?{id:'room-again',lines:['One more','quick sync?'],label:'One more quick sync?',press:()=>this.action('leave')}:
   {id:'wait-button',lines:phase==='spotlight'?['Please','listen']:['Not yet'],locked:true});
  const timeout=s.round?.timeouts.includes(me),prompt=$('#room-prompt');
  const line=phase==='spotlight'?s.spotlight.name+' raised their hand. Go ahead.':phase==='countdown'?'Leaving together. Any raised hand stops everyone.':phase==='host'?'Someone pressed Leave. The host just needs one second.':timeout?'Everyone left without you. Your wave timed out.':phase==='wave'?'Someone pressed Leave. Now the whole room has to wave.':s.phase==='wave'?'Your wave is in. Waiting for everyone else.':'Eleven copies of each person are saying goodbye. Only you can see yours.';
  if(prompt&&prompt.textContent!==line)prompt.textContent=line;
  this.say(this.sound.hold&&!this.sound.lines.speaking&&hasCopies?'Your exit is important to us. Please hold.':phase==='lobby'?'One meeting. Twelve versions of you. Just try to leave.':phase==='complete'?'This meeting could have been an event.':line);
  for(const m of shown){const el=panel.querySelector('[data-person="'+CSS.escape(m.id)+'"]');if(el){el.classList.toggle('speaking',m.action==='bye');const text=m.action==='bye'?'Bye!':m.action==='queued'?'In the queue':m.action==='wave'?'Waving':'',a=el.querySelector('.person-action');if(a.textContent!==text)a.textContent=text;}}
  put($('#speaking-queue'),members.filter(m=>['bye','queued'].includes(m.action)).slice(0,12).map(m=>'<li><span>'+(m.action==='bye'?'Speaking':'Queued')+'</span>'+esc(m.name)+'</li>').join('')||'<li class="empty-queue">Nobody is waiting to speak right now.</li>');
  put($('#chat-burst'),s.chat.map(m=>'<p>'+esc(m.name)+': Bye! <small>batched</small></p>').join('')||'<p>The chat has not caught up yet.</p>');
  const seen=new Set(s.primitives||s.trace.map(t=>t.primitive)),latest=s.trace.at(-1);$('#live-primitive-count').textContent=seen.size+' / 12 fired';$('#live-operation').textContent=latest?.message||'Connected to the shared room.';
  $('#watch-mode').disabled=$('#fast-forward').disabled=true;document.querySelectorAll('[data-sabotage]').forEach(b=>b.disabled=true);
 }
 animate(){
  if(!this.active||!this.state)return;const s=this.state,now=performance.now();
  if(!this.theatre.show){
   document.querySelectorAll('[data-copy] canvas').forEach((c,i)=>{const id=c.closest('[data-copy]').dataset.copy;this.camera.draw(c,i,id==='you',s.copies[id],id);});
   document.querySelectorAll('[data-tile] canvas').forEach((c,i)=>{const id=c.closest('[data-tile]').dataset.tile;this.camera.draw(c,i,id==='you',s.copies[id],id);});
   document.querySelectorAll('.flat-you canvas').forEach(c=>{const floor=this.theatre.floor;if(floor)drawPortrait(c.getContext('2d'),floor,c.width,c.height);else this.camera.draw(c,0,true);});
   document.querySelectorAll('[data-sam]').forEach(c=>this.sam.draw(c,s.samFrame||0));
  }
  if(now-(this.painted||0)<80)return;this.painted=now;
  document.querySelectorAll('[data-copy]').forEach(tile=>{
   const id=tile.dataset.copy,t=s.copies[id]||{};tile.dataset.action=t.action||'waiting';tile.classList.toggle('speaking',this.sound.bye?t.action==='bye':this.sound.lines.speaking===id);tile.classList.toggle('is-heard',this.sound.lines.speaking===id);
   const line=this.sound.bye?t.action==='bye'?'Bye!':'':this.sound.lines.bubble(id,t.action);words(tile.querySelector('.tile-bubble'),line);
  });
  spoken(this.sound.lines);
  document.querySelectorAll('.human canvas').forEach(c=>{const m=s.members[c.parentElement.dataset.person];if(m)drawPortrait(c.getContext('2d'),m.portrait,c.width,c.height,'',m.action==='wave'||m.ghost?m.wave:null,Date.now()-(m.actionAt||s.createdAt));});
  const left=$('#exit-seconds');if(left&&s.phase==='countdown'){const n=String(Math.max(1,Math.ceil(((s.exitDeadline||Date.now())-Date.now())/1000)));if(left.textContent!==n){left.textContent=n;this.sound.play('tick');}}
 }
 async downloadMinutes(){try{const r=await fetch('/api/rooms/'+this.session.room+'/minutes',{headers:this.headers()});if(!r.ok)throw Error('The notetaker is still finishing.');this.save(await r.blob(),'room-meeting-minutes.txt');await this.action('download');}catch(e){this.error(e.message);}}
 async photo(){
  const restored={};try{const saved=JSON.parse(sessionStorage.getItem('room-photos-'+this.state.round.id)||'{}');for(const[k,src]of Object.entries(saved)){const img=new Image();img.src=src;await img.decode();restored[k]=img;}}catch{}
  const captions=['Trying to leave','Still here','One quick thing','Finally free'],shots=['idle','awkward','away','wave'].map((name,i)=>{
   let image=this.savedMoments?.[name]||restored[name]||this.camera.moments[name]?.[0]?.canvas;
   if(!image){image=document.createElement('canvas');image.width=640;image.height=400;drawPortrait(image.getContext('2d'),this.camera.portrait.value,640,400);}
   return{image,caption:captions[i]};});
  (await drawPhotoStrip(shots,'Made on this device')).toBlob(b=>b&&this.save(b,'the-long-goodbye-photo-strip.png'),'image/png');
 }
 save(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
 stop(){this.active=false;this.live?.stop();this.releaseLock?.();this.releaseLock=null;clearTimeout(this.gapTimer);clearInterval(this.heartbeat);}
}
