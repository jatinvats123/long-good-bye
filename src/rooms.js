import { PARTICIPANTS,ROOM_TILE_CAP } from '/shared.js';
import { Live } from './live.js';
import { drawPortrait } from './portrait.js';
import { openingMarkup,bindOpening } from './opening.js';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export class Room{
 constructor({camera,sound,sam,error,onState,privateMeeting}){Object.assign(this,{camera,sound,sam,error,onState,privateMeeting});this.pending=new Map();this.active=false;this.state=null;this.lastRender='';}
 headers(){return{'Content-Type':'application/json','X-Person-Id':this.session.person,'X-Room-Token':this.session.token,'X-Join-Request':this.session.requestId};}
 async api(path,body){const r=await fetch('/api/rooms'+path,{method:body?'POST':'GET',headers:this.session?this.headers():{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const j=await r.json();if(!r.ok)throw Error(j.error||'Room unavailable.');return j;}
 async join(){
  this.active=true;const code=location.pathname.startsWith('/room/')?location.pathname.split('/')[2]:(await this.api('/current')).code;
  let identity={};try{identity=JSON.parse(localStorage.getItem('goodbye-visitor')||'{}');}catch{}
  let saved=JSON.parse(sessionStorage.getItem('goodbye-room')||'null');
  const takeLock=person=>new Promise(resolve=>{navigator.locks.request('goodbye-room-'+person+'-'+code,{ifAvailable:true},lock=>{resolve(Boolean(lock));if(lock)return new Promise(release=>this.releaseLock=release);});});
  if(navigator.locks&&identity.id){
   const owner=await takeLock(identity.id);
   if(!owner)saved=null; // A cloned tab must go through fail-fast admission.
  }
  if(saved&&saved.room===code)this.session=saved;
  else{
   const tab=crypto.randomUUID();this.session=await this.api('/join',{...(code?{code}:{}),tab,visitorId:identity.id,visitorToken:identity.token});localStorage.setItem('goodbye-visitor',JSON.stringify({id:this.session.person,token:this.session.visitorToken}));sessionStorage.setItem('goodbye-room',JSON.stringify(this.session));
  }
  if(navigator.locks&&!this.releaseLock)await takeLock(this.session.person);
  this.waiting=true;this.render();let initial=this.session.subscription;
  this.live=new Live({token:async()=>{if(initial){const t=initial;initial=null;return t;}return this.api('/'+this.session.room+'/subscription',{});},snapshot:()=>this.snapshot(),message:m=>this.message(m),status:t=>{$('#connection').textContent=t;}});this.live.start();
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
  try{if(action==='wave'){this.camera.capture();data.wave=this.camera.portrait.wave;}
   await this.api('/'+this.session.room+'/action',{action,requestId:crypto.randomUUID(),...(this.state?.round?{roundId:this.state.round.id}:{}),...data});if(action==='wave')this.waveSent=this.state.round.id;
  }catch(e){this.error(e.message);}
 }
 async leave(){
  await this.sound.enable();this.updateSound();
  if(!this.camera.active){await this.camera.portrait.edit();await this.action('portrait',{portrait:this.camera.portrait.value});}
  await this.action('leave');
 }
 updateSound(){const b=$('#sound-toggle');b.setAttribute('aria-label',this.sound.enabled?'Mute sound':'Turn sound on');b.setAttribute('aria-pressed',String(this.sound.enabled));b.classList.toggle('enabled',this.sound.enabled);b.title=this.sound.enabled?'Mute sound':'Turn sound on';}
 changed(){
  const s=this.state;if(!s){this.render();return;}
  this.onState(s);this.camera.setPhase(s.phase);this.sound.sync({tileStates:s.copies,phase:s.phase,createdAt:s.startedAt||Date.now()});
  if(s.phase==='complete'&&this.lastPhase!=='complete'){
   this.savedMoments=Object.fromEntries(['idle','awkward','away','wave'].map(name=>[name,this.camera.moments[name]?.[0]?.canvas]));
   if(this.camera.active)try{sessionStorage.setItem('room-photos-'+s.round.id,JSON.stringify(Object.fromEntries(Object.entries(this.savedMoments).filter(([,c])=>c).map(([k,c])=>[k,c.toDataURL('image/jpeg',.8)]))));}catch{}
   this.camera.stop();
  }this.lastPhase=s.phase;
  this.render();
 }
 render(){
  const stage=$('#stage'),controls=$('#controls'),s=this.state;
  if(this.waiting){document.body.dataset.phase='lobby';stage.className='stage opening-stage';stage.innerHTML=openingMarkup({room:true,camera:this.camera.active,waiting:!this.rejected,rejected:this.rejected});controls.innerHTML='';$('#private-room').onclick=this.privateMeeting;return;}
  if(!s)return;const phase=s.phase,members=Object.values(s.members),people=s.people??members.filter(m=>!m.ghost).length,hasCopies=!['lobby','host','complete'].includes(phase),cap=ROOM_TILE_CAP-(hasCopies?12:0)-(phase==='spotlight'?1:0),shown=members.slice(0,cap),overflow=Math.max(0,people-cap);
  $('#participant-count').textContent=people+' people';$('.meeting-id').textContent=s.title;
  $('#mode-label').textContent=this.camera.active?'CAMERA LOCAL · OTHERS SEE YOUR DRAWING':'YOUR DRAWING · CAMERA & MIC OPTIONAL';
  $('#human-counter').textContent=people+' people in the room · '+s.stats.fannedOut+' goodbyes fanned out · '+s.stats.batches+' batches written · '+s.stats.cancelled+' exits cancelled';
  $('#meeting-status').textContent=phase==='lobby'?'EVERYONE IS IN THE SAME MEETING.':phase==='spotlight'?s.spotlight.name+' raised their hand. Go ahead.':phase==='complete'?'EVERYONE LEFT THE MEETING.':'A ROOM-WIDE GOODBYE IS IN PROGRESS.';
  const signature=[phase,this.waiting,shown.map(m=>m.id).join(','),s.round?.id,s.notes?.source,overflow].join('|');
  if(signature!==this.lastRender){
   this.lastRender=signature;stage.className='stage room-stage';
   const presence='<div class="presence-grid">'+shown.map(m=>'<article class="tile joined presence-tile" data-person="'+m.id+'"><canvas width="320" height="200" aria-label="'+esc(m.name)+' drawing"></canvas><div class="tile-tag">'+esc(m.name)+(m.ghost?' · GHOST':m.id===this.session.person?' · YOU':'')+'</div><div class="person-action"></div></article>').join('')+'</div>'+(overflow>0?'<p class="room-overflow">+'+overflow+' more trying to leave</p>':'');
   if(phase==='lobby'){
    stage.className='stage opening-stage';
    stage.innerHTML=openingMarkup({room:true,camera:this.camera.active})+'<details class="opening-presence" '+(shown.length>1?'open':'')+'><summary><span class="opening-dot"></span> '+people+' '+(people===1?'person':'people')+' in this meeting <span>See who’s still here ↓</span></summary>'+presence+'</details>';
    $('#room-draw').onclick=async()=>{await this.camera.portrait.edit();await this.action('portrait',{portrait:this.camera.portrait.value});};$('#room-link').onclick=async()=>{await navigator.clipboard.writeText(location.origin+'/room/'+s.code);$('#room-link').textContent='Join link copied';};$('#private-room').onclick=this.privateMeeting;
   }else if(phase==='complete'){
    stage.innerHTML='<div class="room-ending"><span class="eyebrow">EVERYONE LEFT</span><h2>This meeting could<br>have been <em>an event.</em></h2><p id="room-notes-status">'+(s.notes?(s.notes.source==='ai'?'AI':'Scripted fallback')+' · whole-room minutes':'Notetaker is finishing…')+'</p><button id="room-minutes" '+(!s.notes?'disabled':'')+'>Download the room minutes ↓</button><button id="room-photo">Download your local photo strip ↓</button><p>Leave your ghost behind?</p><p class="panel-hint">Only your drawing and wave path. Kept for 24 hours.</p><button id="ghost-yes">Yes, leave my ghost</button><button id="room-again">One more quick sync</button><a href="/?private=1">Private meeting</a></div>';
    $('#room-minutes').onclick=()=>this.downloadMinutes();$('#room-photo').onclick=()=>this.photo();$('#ghost-yes').onclick=async()=>{await this.action('ghost');$('#ghost-yes').textContent='Ghost saved. Thank you.';$('#ghost-yes').disabled=true;};$('#room-again').onclick=()=>this.action('leave');
   }else{
    const spotlight=phase==='spotlight'?'<div class="room-spotlight"><article class="spotlight-person" data-person="'+s.spotlight.id+'"><canvas width="640" height="400" aria-label="'+esc(s.spotlight.name)+' has the floor"></canvas><span class="spotlight-person-name">'+esc(s.spotlight.name)+'</span><span class="person-action"></span><span class="spotlight-hand" aria-hidden="true">✋</span></article><div class="room-spotlight-copy"><span class="spotlight-kicker">EXIT CANCELLED · HAND RAISED</span><h2>Oh.<br>You have<br><em>the floor.</em></h2><p>We’re all listening.</p></div></div>':'';
    stage.innerHTML='<div class="room-intro"><div><span class="small-tag">'+esc(s.title)+'</span><h2>'+(phase==='host'?'Sam is wrapping up.':'One last goodbye.')+'</h2><p>Visitors see drawings. Your camera and voice stay in this browser.</p></div><div class="room-actions"><button id="room-draw">Draw / change my face</button><button id="room-link">Copy join link</button><button id="private-room">Private meeting</button></div></div>'+(phase==='host'?'<div class="sam-host"><canvas width="640" height="400" data-sam></canvas><span>Sam · Eel Slap host reaction</span></div>':'')+spotlight+'<p id="room-prompt" role="status"></p>'+(hasCopies?'<details class="local-copies" open><summary>Your eleven copies <span>Only you can see these</span></summary><div class="video-grid">'+[{id:'you',name:'You · the original'},...PARTICIPANTS].map(p=>'<article class="tile joined local-copy" data-copy="'+p.id+'"><canvas width="320" height="200"></canvas><div class="tile-top"><span class="tile-tag">'+esc(p.label||'THE ORIGINAL')+'</span>'+(p.id==='muted'?'<span class="copy-mic-off" aria-label="Microphone off"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 9v3a3 3 0 0 0 6 0 M9 5V4a3 3 0 0 1 6 0v5 M5 10v2a7 7 0 0 0 12 5 M12 19v4 M8 23h8 M3 3l18 18"/></svg></span>':'')+'</div><div class="tile-bottom">'+esc(p.name)+'</div></article>').join('')+'</div></details>':'')+'<div class="presence-heading">The actual humans <span>Drawings, waves & good intentions</span></div>'+presence;
    $('#room-draw').onclick=async()=>{await this.camera.portrait.edit();await this.action('portrait',{portrait:this.camera.portrait.value});};$('#room-link').onclick=async()=>{await navigator.clipboard.writeText(location.origin+'/room/'+s.code);$('#room-link').textContent='Join link copied';};$('#private-room').onclick=this.privateMeeting;
   }
  }
  if(phase==='lobby')controls.innerHTML='<button id="room-camera" class="control-button">'+(this.camera.active?'Turn camera off':'Use my camera')+'</button><button id="room-leave" class="leave-button">Leave meeting</button>';
  else if(phase==='wave')controls.innerHTML='<button id="room-wave" class="primary-button">Wave goodbye · W / Space</button><button id="room-raise" disabled>Raise hand · H</button>';
  else if(phase==='countdown')controls.innerHTML='<button id="room-raise" class="primary-button">Raise hand · H</button>';
  else if(phase==='spotlight')controls.innerHTML=s.spotlight.id===this.session.person?'<button id="room-decline" class="primary-button">I have nothing to add</button>':'<span>'+esc(s.spotlight.name)+' has the floor.</span>';
  else controls.innerHTML='<span>'+(phase==='complete'?'CALL ENDED':'Goodbyes are in the queue…')+'</span>';
  if($('#room-camera'))$('#room-camera').onclick=async()=>{if(this.camera.active)this.camera.stop();else await this.camera.start();this.render();};
  if($('#room-leave'))$('#room-leave').onclick=()=>this.leave().catch(e=>this.error(e.message));
  if(phase==='lobby')bindOpening(stage,{leave:()=>this.leave(),camera:async()=>{if(this.camera.active)this.camera.stop();else await this.camera.start();this.render();},record:()=>$('#record-voice').click(),getCamera:()=>this.camera.active,error:this.error});
  if($('#room-wave'))$('#room-wave').onclick=()=>this.action('wave');if($('#room-raise'))$('#room-raise').onclick=()=>this.action('raise');if($('#room-decline'))$('#room-decline').onclick=()=>this.action('decline');
  const timeout=s.round?.timeouts.includes(this.session.person),prompt=$('#room-prompt');
  if(prompt)prompt.textContent=phase==='spotlight'?s.spotlight.name+' raised their hand. Go ahead.':phase==='countdown'?'Leaving together. Any hand can cancel everyone’s exit.':timeout?'Everyone left without you. Your wave timed out.':phase==='wave'?(this.waveSent===s.round?.id?'Your wave is in. Waiting for everyone…':'Someone clicked Leave. Wave goodbye to the whole room.'):'A quick sync. Surely.';
  $('#caption').textContent=this.sound.hold?'Your exit is important to us.':prompt?.textContent||'This meeting could have been an event.';
  for(const m of shown){const tile=stage.querySelector('[data-person="'+m.id+'"]');if(tile){tile.classList.toggle('speaking',m.action==='bye');tile.querySelector('.person-action').textContent=m.ghost?'Ghost · saved wave':m.action==='bye'?'Bye!':m.action==='queued'?'Waiting for a speaking slot':m.action==='wave'?'Waving':'';}}
  $('#speaking-queue').innerHTML=members.filter(m=>['bye','queued'].includes(m.action)).slice(0,12).map(m=>'<li><span>'+(m.action==='bye'?'Speaking':'Queued')+'</span>'+esc(m.name)+'</li>').join('')||'<li>The actual room queue appears here.</li>';
  $('#chat-burst').innerHTML=s.chat.map(m=>'<p>'+esc(m.name)+': Bye! <small>batched</small></p>').join('');
  const seen=new Set(s.primitives||s.trace.map(t=>t.primitive));$('#live-primitive-count').textContent=seen.size+' / 12 fired';const latest=s.trace.at(-1);$('#live-operation').textContent=latest?.message||'Connected to the shared room.';
  $('#watch-mode').disabled=$('#fast-forward').disabled=true;document.querySelectorAll('[data-sabotage]').forEach(b=>b.disabled=true);
 }
 animate(){
  if(!this.active)return;
  document.querySelectorAll('[data-opening-self]').forEach(c=>this.camera.draw(c,0,true));
  if(!this.state)return;const s=this.state;
  document.querySelectorAll('[data-person] canvas').forEach(c=>{const m=s.members[c.parentElement.dataset.person];if(m)drawPortrait(c.getContext('2d'),m.portrait,c.width,c.height,'',m.action==='wave'||m.ghost?m.wave:null,Date.now()-(m.actionAt||s.createdAt));});
  document.querySelectorAll('[data-copy] canvas').forEach((c,i)=>{const id=c.parentElement.dataset.copy;this.camera.draw(c,i,id==='you',s.copies[id],id);c.parentElement.dataset.action=s.copies[id]?.action||'waiting';if(id==='wifi'){let badge=c.parentElement.querySelector('.frame-token');if(!badge){badge=document.createElement('span');badge.className='frame-token';c.parentElement.append(badge);}badge.textContent='Frame '+(s.copies.wifi?.frameToken??'—');}});
  document.querySelectorAll('[data-sam]').forEach(c=>this.sam.draw(c,s.samFrame||0,s.samAt||0));
 }
 async downloadMinutes(){try{const r=await fetch('/api/rooms/'+this.session.room+'/minutes',{headers:this.headers()});if(!r.ok)throw Error('The notetaker is still finishing.');this.save(await r.blob(),'room-meeting-minutes.txt');await this.action('download');}catch(e){this.error(e.message);}}
 async photo(){
  const restored={};try{const saved=JSON.parse(sessionStorage.getItem('room-photos-'+this.state.round.id)||'{}');for(const[k,src]of Object.entries(saved)){const img=new Image();img.src=src;await img.decode();restored[k]=img;}}catch{}
  const canvas=document.createElement('canvas');canvas.width=680;canvas.height=510;const ctx=canvas.getContext('2d');ctx.fillStyle='#f4f3ed';ctx.fillRect(0,0,680,510);ctx.fillStyle='#29362f';ctx.font='24px Georgia';ctx.fillText('The Long Goodbye',20,32);['idle','awkward','away','wave'].forEach((name,i)=>{const x=20+(i%2)*330,y=50+Math.floor(i/2)*225,frame=this.savedMoments?.[name]||restored[name]||this.camera.moments[name]?.[0]?.canvas;if(frame)ctx.drawImage(frame,x,y,310,194);else{ctx.save();ctx.translate(x,y);drawPortrait(ctx,this.camera.portrait.value,310,194);ctx.restore();}ctx.fillStyle='#29362f';ctx.font='13px Arial';ctx.fillText(['Trying to leave','Still here','One quick thing','Finally free'][i],x,y+211);});canvas.toBlob(b=>b&&this.save(b,'the-long-goodbye-photo-strip.png'),'image/png');
 }
 save(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
 stop(){this.active=false;this.live?.stop();this.releaseLock?.();this.releaseLock=null;clearTimeout(this.gapTimer);clearInterval(this.heartbeat);}
}
