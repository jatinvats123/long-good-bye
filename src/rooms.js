import { ROOM_TILE_CAP } from '/shared.js';
import { Live } from './live.js';
import { drawPortrait } from './portrait.js';
import { Buzzer } from './buzzer.js';
import { drawPhotoStrip } from './photos.js';
import { icon } from './icons.js';
import { esc,wall,wings,spoken,words,alone,madeFor,offAir,yourTurn,waveCue,changeWave,news } from './wall.js';
import { featureCard } from './lights-ui.js';
const $=s=>document.querySelector(s);
const count=(n,one,many)=>n+' '+(n===1?one:many);
const SLOW=12000;
// The others by name. With three or more a number says enough.
const names=list=>list.length<3?list.map(m=>m.name).join(' and '):list.length+' other people';
const WAVED=['wave','queued','bye','leave'];
const put=(el,html)=>{if(el&&el.html!==html){el.html=html;el.innerHTML=html;return true;}};

export class Room{
 constructor({camera,sound,sam,theatre,lights,error,onState,privateMeeting,record,scene,say,waveBy,lowerHow,opening}){Object.assign(this,{camera,sound,sam,theatre,lights,error,onState,privateMeeting,record,scene,say,waveBy,lowerHow,opening});this.pending=new Map();this.active=false;this.state=null;this.lastRender='';this.asked=new Promise(r=>this.answered=r);
  // A tab nobody looks at gives up its place in the next goodbye, and takes it back at once.
  document.addEventListener('visibilitychange',()=>{if(!this.active)return;this.pulse(document.hidden?'away':'');
   // A phone that was in another app has usually lost its connection.
   if(!document.hidden&&!this.ended)this.live?.look();});
 }
 headers(){return{'Content-Type':'application/json','X-Person-Id':this.session.person,'X-Room-Token':this.session.token,'X-Join-Request':this.session.requestId};}
 async api(path,body){const r=await fetch('/api/rooms'+path,{method:body?'POST':'GET',headers:this.session?this.headers():{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error||'Room unavailable.'),{status:r.status});return j;}
 // Being here is a timestamp on the server, not a workflow run. The answer is no
 // once the seat has been given away.
 async signIn(away=''){const r=await fetch('/api/rooms/'+this.session.room+'/action',{method:'POST',keepalive:true,headers:this.headers(),body:JSON.stringify({action:away||'heartbeat'})});return![404,410].includes(r.status);}
 async pulse(away=''){
  if(!this.session||this.ended||this.rejected)return;
  // A request for a seat that got lost on the way is made again.
  try{if(this.waiting?!away&&Date.now()-this.waitingSince>90000:!await this.signIn(away)&&!away)await this.move(this.playing());}catch{}
 }
 // The room whose goodbye you are in the middle of, if any.
 playing(){const s=this.state;return s?.round&&!this.late(s)&&!['lobby','complete'].includes(s.phase)?this.session.room:'';}
 async join(){
  this.active=true;
  // A tab opened in the background takes no seat until somebody looks at it.
  if(document.hidden)await new Promise(r=>document.addEventListener('visibilitychange',r,{once:true}));
  this.own=location.pathname.startsWith('/room/')?location.pathname.split('/')[2]:'';
  let identity={};try{identity=JSON.parse(localStorage.getItem('goodbye-visitor')||'{}');}catch{}
  let saved=JSON.parse(sessionStorage.getItem('goodbye-room')||'null');
  // The plain link leads to a lobby that is open right now, or back to your own
  // room. A new visitor does not have to ask first: the server picks one.
  const code=this.own||this.keep||(identity.id||saved?(await this.api('/current'+(saved?'?mine='+encodeURIComponent(saved.room):''))).code:'');
  const takeLock=(person,room=code)=>new Promise(resolve=>{navigator.locks.request('goodbye-room-'+person+'-'+room,{ifAvailable:true},lock=>{resolve(Boolean(lock));if(lock)return new Promise(release=>this.releaseLock=release);});});
  let alone=false;
  if(navigator.locks&&identity.id){
   // The browser knows whether another tab of yours is really in here. One that
   // was just closed gets a moment to let go.
   alone=await takeLock(identity.id)||(await new Promise(r=>setTimeout(r,250)),await takeLock(identity.id));
   if(!alone)saved=null; // A cloned tab must go through fail-fast admission.
  }
  if(saved&&saved.room===code){this.session=saved;if(!await this.signIn())this.session=null;}
  if(!this.session){
   this.tab??=crypto.randomUUID();this.session=await this.api('/join',{...(code?{code}:{}),tab:this.tab,alone,visitorId:identity.id,visitorToken:identity.token});localStorage.setItem('goodbye-visitor',JSON.stringify({id:this.session.person,token:this.session.visitorToken}));sessionStorage.setItem('goodbye-room',JSON.stringify(this.session));
  }
  this.answered();if(navigator.locks&&!this.releaseLock)await takeLock(this.session.person,this.session.room);
  this.waiting=true;this.waitingSince=Date.now();this.render();setTimeout(()=>{if(this.waiting&&this.active)this.render();},SLOW+100);let initial=this.session.subscription;
  this.live=new Live({token:async()=>{if(initial){const t=initial;initial=null;return t;}return this.api('/'+this.session.room+'/subscription',{});},snapshot:()=>this.snapshot(),message:m=>this.message(m),
   version:()=>this.state?.revision||0,moving:()=>this.waiting||this.ended||this.opening.on||!['lobby','complete'].includes(this.state?.phase),
   status:t=>{const live=t.startsWith('Connected');$('#connection').textContent=live?'Connected to Inngest Realtime':t;$('#connection').classList.toggle('is-live',live);}});this.live.start();
  clearInterval(this.heartbeat);this.heartbeat=setInterval(()=>{if(!document.hidden){this.pulse();if(this.state?.phase==='lobby')this.live?.look();}},10000);
 }
 // Take a new seat: for another goodbye, because this one began without you, or
 // because yours was given away while you were gone.
 move(keep=''){
  return this.moving??=(async()=>{
   this.keep=keep;
   this.live?.stop();clearInterval(this.heartbeat);clearTimeout(this.gapTimer);this.releaseLock?.();sessionStorage.removeItem('goodbye-room');this.pending.clear();
   Object.assign(this,{releaseLock:null,session:null,state:null,waiting:true,ended:false,portraitSent:false,met:null,lastRender:'',lastPhase:'',waveSent:''});
   await this.join();
  })().finally(()=>{this.moving=null;});
 }
 async seated(){for(const end=Date.now()+20000;this.waiting&&Date.now()<end;)await new Promise(r=>setTimeout(r,100));}
 again(){this.camera.stop();this.camera.chosen=false;this.sawRound='';sessionStorage.removeItem('goodbye-round');return this.move();}
 async snapshot(){
  const session=this.session;if(!session)return;
  const result=await this.api('/'+session.room);if(!this.active||this.session!==session)return;
  if(result.status==='rejected'){this.reject();return;}
  // You have left and are reading the ending. What the room does next is not yours.
  if(this.ended&&(result.status==='expired'||result.state.phase!=='complete'||result.state.round?.id!==this.state.round.id)){this.live.stop();return;}
  if(result.status==='expired'){await this.move();return;}
  this.waiting=result.status!=='admitted';this.state=result.state;this.pending.clear();this.changed();
  // The room gives everybody the same first face. Only a different one is news.
  const mine=this.camera.portrait.value,known=this.state.members[session.person]?.portrait;
  if(this.session===session&&!this.waiting&&!this.ended&&!this.portraitSent){this.portraitSent=true;if(JSON.stringify(mine)!==JSON.stringify(known))await this.action('portrait',{portrait:mine});}
 }
 async message(m){
  if(!this.session)return;
  if(m.topic==='admission'&&m.data.requestId===this.session.requestId){if(m.data.status==='rejected'){this.reject();return;}if(m.data.status==='admitted'){this.waiting=false;await this.snapshot();}return;}
  if(m.topic!=='state'||!this.state)return;const delta=m.data;
  // Somebody else came, went, or looked at another tab.
  if(delta.presence){if(!this.ended){this.merge(delta.presence);this.state.people=delta.people;this.changed();}return;}
  if(delta.revision<=this.state.revision)return;
  if(this.ended&&(delta.patch.phase||delta.patch.round&&delta.patch.round.id!==this.state.round.id)){this.live.stop();return;}
  this.pending.set(delta.revision,delta);
  while(this.pending.has(this.state.revision+1)){const d=this.pending.get(this.state.revision+1);this.pending.delete(d.revision);Object.assign(this.state,d.patch);this.merge(d.members);this.state.revision=d.revision;if(typeof d.people==='number')this.state.people=d.people;}
  if(this.pending.size){clearTimeout(this.gapTimer);this.gapTimer=setTimeout(()=>this.snapshot().catch(e=>this.error(e.message)),1200);}this.changed();
 }
 merge(members={}){for(const[id,member]of Object.entries(members)){if(member)this.state.members[id]=member;else if(id!==this.session.person)delete this.state.members[id];}}
 reject(){this.waiting=true;this.rejected=true;clearInterval(this.heartbeat);this.live?.stop();sessionStorage.removeItem('goodbye-room');this.render();}
 async action(action,data={},again=true){
  if(!this.session||this.waiting)return false;
  if(action==='decline')this.camera.gestureSent=true;
  if(['wave','raise','decline'].includes(action))this.live?.expect(5000);
  try{if(action==='wave'){this.sound.start().then(()=>this.soundUI?.()).catch(()=>{});this.camera.capture();this.theatre.wave();data.wave=this.camera.portrait.wave;}
   await this.api('/'+this.session.room+'/action',{action,requestId:crypto.randomUUID(),...(this.state?.round?{roundId:this.state.round.id}:{}),...data});if(action==='wave')this.waveSent=this.state.round.id;
  }catch(e){
   if(e.status!==410){this.error(e.message);return false;}
   await this.move(this.playing());if(!again)return false;await this.seated();return this.action(action,data,false);
  }
 }
 async leave(){
  Buzzer.set({id:'room-leave',lines:['Trying','to leave'],locked:true});this.leaving=true;
  try{
   await this.sound.start();this.soundUI?.();
   const news=await this.camera.getReady(()=>{this.sound.play('bell');this.opening.dim();});if(news===null)return;
   const face=news&&this.showFace();
   this.theatre.apply();
   // Somebody else may have pressed Leave while you were getting ready.
   const waiting=()=>['lobby','complete'].includes(this.state?.phase);
   if(waiting())await this.opening.play({attr:'data-copy',begin:async()=>{await face;this.live?.expect();return!waiting()||this.action('leave');},begun:()=>Boolean(this.state)&&this.looking(this.state)!=='lobby'});
   await face;
  }finally{this.leaving=false;this.theatre.awake=null;this.lastRender=this.keysHtml='';this.render();}
 }
 async changeFace(){if(!await this.camera.portrait.edit())return;this.camera.picked=true;this.theatre.apply();await this.showFace();}
 showFace(){return this.action('portrait',{portrait:this.camera.portrait.value});}
 changed(){
  const s=this.state;if(!s){this.render();return;}
  // Between the spotlight and the next countdown the room is in no scene for a
  // moment. Nobody needs to see that.
  if(s.phase==='goodbyes'&&(this.pause||this.lastPhase==='spotlight')){this.pause??=setTimeout(()=>{this.pause=null;this.lastPhase='';this.changed();},2500);return;}
  clearTimeout(this.pause);this.pause=null;
  const late=this.late(s);
  // This goodbye began without you. The plain link finds you another lobby; in a
  // friend's room you wait for the next one.
  if(late&&!this.own&&this.skipped!==s.round.id){this.skipped=s.round.id;this.move().catch(e=>this.error(e.message));return;}
  if(s.round&&!late&&!['lobby','complete'].includes(s.phase)&&this.sawRound!==s.round.id){this.sawRound=s.round.id;sessionStorage.setItem('goodbye-round',s.round.id);}
  const fresh=late||this.missed(s),phase=fresh?'lobby':s.phase;
  // The wave does not wait for people who are still choosing a face.
  if(!fresh&&phase!=='host'&&phase!=='lobby'){this.camera.hurry();this.opening.skip();}
  this.greet(s);this.onState(s);this.camera.setPhase(phase);this.sound.sync({tileStates:fresh?{}:s.copies,phase:fresh?'lobby':this.looking(s),early:true,createdAt:!fresh&&s.startedAt||Date.now()});
  if(phase==='complete'&&this.lastPhase!=='complete'){
   this.savedMoments=Object.fromEntries(['idle','awkward','away','wave'].map(name=>[name,this.camera.moments[name]?.[0]?.canvas]));
   if(this.camera.active)try{sessionStorage.setItem('room-photos-'+s.round.id,JSON.stringify(Object.fromEntries(Object.entries(this.savedMoments).filter(([,c])=>c).map(([k,c])=>[k,c.toDataURL('image/jpeg',.8)]))));}catch{}
   this.camera.rest();
   // You have left. Nobody waits for you any more and the room is free again.
   this.pulse('close');this.ended=true;clearInterval(this.heartbeat);this.releaseLock?.();this.releaseLock=null;
  }this.lastPhase=phase;
  this.render();
  if(this.ended&&(s.notes||s.failure))this.live?.stop();
 }
 cameraKey(){return '<button id="room-camera" class="key" aria-pressed="'+this.camera.active+'">'+icon('camera')+'<span>'+(this.camera.active?'Camera on':'Use my camera')+'</span></button>';}
 // Whoever was pulled along by somebody else can still get on television.
 lateKey(){return this.camera.active||this.camera.chosen?'':this.cameraKey();}
 keys(){return this.cameraKey()+'<button id="record-bye" class="key">'+icon('mic')+'<span>Record my bye</span></button><p class="key-links"><button id="room-draw">Change my face</button><button id="room-link">Invite a friend</button><button id="private-room">Play alone</button></p><p id="mode-label" class="fine">'+(this.camera.active?'Camera on. Other people only see a cartoon.':'Optional. Your video never leaves this device.')+'</p>';}
 bind(){
  const on=(id,call)=>{const b=$('#'+id);if(b)b.onclick=()=>Promise.resolve(call(b)).catch(e=>this.error(e.message));};
  on('room-camera',async b=>{b.disabled=true;if(this.camera.active)this.camera.stop();else if(!await this.camera.start())this.error(this.camera.excuse,false);this.refresh();});
  on('record-bye',()=>this.record());on('room-minutes',()=>this.downloadMinutes());on('room-photo',()=>this.photo());on('room-draw',()=>this.changeFace());on('again-link',()=>this.again());on('private-room',()=>this.privateMeeting());
  on('room-link',async b=>{
   // From here on this is your room as well: the friend and you keep the same link.
   this.own=this.state.code;history.replaceState(null,'','/room/'+this.own);const url=location.href;
   try{
    // On a phone this opens WhatsApp and the others straight away.
    if(this.theatre.touch&&navigator.share)await navigator.share({title:'The Long Goodbye',text:'Help me leave this meeting. We can only get out together.',url});
    else await navigator.clipboard.writeText(url);
   }catch(e){if(e.name==='AbortError')return;this.error('Send this link to a friend: '+url,false);return;}
   this.error('Link copied. Send it to a friend. You can only leave together.',false);b.textContent='Link copied';setTimeout(()=>{b.textContent='Invite a friend';},2500);});
 }
 people(shown,overflow){return shown.length<2?'':'<div class="humans"><h3>Real people here</h3><div class="presence-grid">'+shown.map(m=>'<article class="human" data-person="'+esc(m.id)+'"><canvas width="160" height="100" aria-label="'+esc(m.name)+'"></canvas><strong>'+(m.id===this.session.person?'You':esc(m.name)+(m.ghost?' (ghost)':''))+'</strong><span class="person-action"></span></article>').join('')+'</div>'+(overflow>0?'<p class="fine">And '+overflow+' more trying to leave.</p>':'')+'</div>';}
 // An ending belongs to the tabs that watched the round. Anyone who opens a
 // finished room gets the opening stage and can start the next goodbye.
 missed(s){return s.phase==='complete'&&(this.sawRound??=sessionStorage.getItem('goodbye-round'))!==s.round?.id;}
 late(s){return Boolean(s.round)&&!['lobby','complete'].includes(s.phase)&&!s.round.people.includes(this.session.person);}
 // The room waits in its wave phase until everybody has waved. Once yours is
 // in, you watch your own eleven copies take their turns.
 looking(s){return this.late(s)||this.missed(s)?'lobby':s.phase==='wave'&&(this.waveSent===s.round?.id||s.round?.timeouts.includes(this.session.person))?'goodbyes':s.phase;}
 // Somebody walks in, or was already here when you came. A crowd does not need
 // announcing.
 greet(s){
  const real=Object.values(s.members).filter(m=>!m.ghost&&m.id!==this.session.person),fresh=real.filter(m=>!this.met?.has(m.id));this.met=new Set(real.map(m=>m.id));
  if(fresh.length&&real.length<4&&this.looking(s)==='lobby'&&!this.opening.on){this.sound.play('join');this.error(names(fresh)+(fresh.length>1?' are':' is')+' here. You can only leave together.',false);}
 }
 refresh(){this.theatre.apply();this.keysHtml='';this.render();}
 render(){
  if(this.opening.on)return;
  const stage=$('#stage'),panel=$('#panel'),controls=$('#controls'),s=this.state,controlsTo=html=>{if(this.keysHtml!==html){this.keysHtml=html;controls.innerHTML=html;this.bind();}};
  if(this.waiting){
   this.scene('lobby');$('#human-counter').textContent='';
   stage.innerHTML=this.rejected?'<div class="notice-card" role="alert"><h2>One you per meeting.</h2><p>Your other tab is already in this meeting. Please use that tab.</p></div>':wings()+alone();panel.innerHTML='';
   controlsTo('<p class="key-links"><button id="private-room">Play alone</button></p>');
   Buzzer.set(this.rejected?{id:'room-leave',lines:['Seat','taken'],locked:true}:{id:'room-leave',lines:['Finding','your seat'],locked:true});
   this.say(!this.rejected&&Date.now()-this.waitingSince>SLOW?'Everybody is leaving at once. Your seat is on its way.':'One meeting. Twelve versions of you. Just try to leave.');return;
  }
  if(!s)return;const phase=this.looking(s),late=this.late(s),me=this.session.person,members=Object.values(s.members).filter(m=>phase==='lobby'||m.ghost||s.round.people.includes(m.id)),people=s.people??members.filter(m=>!m.ghost).length,hasCopies=!['lobby','host','complete'].includes(phase),cap=ROOM_TILE_CAP-(hasCopies?12:0)-(phase==='spotlight'?1:0),shown=members.slice(0,cap),overflow=Math.max(0,people-cap),others=members.filter(m=>m.id!==me),real=others.filter(m=>!m.ghost),leaver=s.round&&s.round.leaver!==me?s.members[s.round.leaver]:null;
  const floor=phase==='spotlight'&&s.spotlight.id!==me?s.members[s.spotlight.id]?.portrait||s.spotlight.portrait||{avatar:{}}:null;
  this.scene(phase,{tiles:phase==='lobby'?{}:s.copies||{},samFrame:s.samFrame||0,deadline:phase==='countdown'?s.exitDeadline:0,people:phase==='lobby'?[null,...others.slice(0,11)]:null,floor});
  $('#participant-count').textContent=count(people,'person','people');$('.meeting-id').textContent=s.title;
  $('#human-counter').textContent=phase==='lobby'?real.length?(real.length>1?'Anybody can press Leave. Then everybody has to wave.':'Either of you can press Leave. Then both of you have to wave.'):'You are the first one here.'+(s.stats.fannedOut?' '+count(s.stats.fannedOut,'goodbye','goodbyes')+' said so far.':''):'';
  // At the end the panel stays put: people leave and the minutes arrive late.
  const signature=(phase==='complete'?[phase,s.round?.id,s.stats.cancelled]:[phase,phase==='lobby'?others.slice(0,11).map(m=>m.id+m.ghost).join():shown.map(m=>m.id).join(),s.round?.id,overflow,s.spotlight?.id]).join('|');
  if(signature!==this.lastRender){
   const entering=this.lastRender.split('|')[0]!==phase;this.lastRender=signature;
   if(entering&&['host','wave','countdown'].includes(phase))this.sound.play('curtain');if(entering&&phase==='spotlight')this.sound.play('interrupt');if(entering&&phase==='complete')this.sound.play('win');
   const flat=alone(floor?s.spotlight.name:'You'),grid=['goodbyes','mic-hunt','wrap'].includes(phase);
   if(phase==='lobby')stage.innerHTML=wings([null,...others.slice(0,11)])+flat;
   else if(phase==='host')stage.innerHTML='<div class="flat-sam"><canvas data-sam width="640" height="480" aria-hidden="true"></canvas></div>'+(leaver?news(leaver.name+' pressed Leave!',real.length>1?'Now everybody has to say goodbye.':'Now both of you have to say goodbye.',true):'');
   else if(grid){if(!stage.querySelector('[data-copy]'))stage.innerHTML=wall({attr:'data-copy',joined:true});}
   else if(phase==='complete'&&this.lights.recapping){if(!stage.querySelector('.is-recap'))stage.innerHTML=this.lights.wall();}
   else stage.innerHTML=(phase==='spotlight'?floor?news(s.spotlight.name+' raised a hand!','Nobody gets out until they are done.'):yourTurn(this.lowerHow()):wings())+flat+(phase==='wave'?waveCue(this.waveBy()):'');
   const heading={host:'Sam is wrapping up',wave:'Wave goodbye to the whole room',goodbyes:'Everyone wants to say goodbye',countdown:'',spotlight:floor?'Nobody is leaving yet':'The floor is yours'}[phase]??'One last goodbye';
   if(phase==='lobby')panel.innerHTML='';
   else if(phase==='complete'){
    const freed=s.round.people.length,took=Math.round((s.finishedAt-s.startedAt)/1000);
    panel.innerHTML='<h2 class="ending">This meeting could have been an event.</h2>'+this.lights.head(real.length?'You and '+names(real)+' left the meeting.':'Everyone left the meeting.')+'<div class="score"><div><strong>'+took+'s</strong><span>to say goodbye</span></div><div><strong>'+freed+'</strong><span>'+(freed===1?'person':'people')+' set free</span></div><div><strong>'+s.stats.cancelled+'</strong><span>'+(s.stats.cancelled===1?'exit':'exits')+' cancelled</span></div></div>'+offAir(this.camera)+'<p id="room-notes-status" class="fine"></p><div class="prize is-ghost"><h3>You got out. Your ghost can stay.</h3><p>For 24 hours your '+(this.camera.portrait.value.strokes?.length?'drawing':'cartoon')+' waves at whoever joins next.'+(this.camera.rerun?' Never your video.':'')+'</p><button id="ghost-yes" class="key">'+icon('ghost')+'<span>Leave my ghost</span></button></div>';
    $('#ghost-yes').onclick=async()=>{await this.action('ghost',{portrait:this.camera.portrait.value,wave:this.camera.portrait.wave});$('#ghost-yes span').textContent='Your ghost stays. Bye!';$('#ghost-yes').disabled=true;};
   }else{
    panel.innerHTML=(heading?'<h2>'+heading+'</h2>':'')+'<p id="room-prompt" role="status"></p>'+(phase==='countdown'?'':featureCard())+(phase==='countdown'?'':this.people(shown,overflow));
   }
  }
  const minutes=$('#room-notes-status'),credit=s.failure?s.failure:s.notes?'Minutes by the '+(s.notes.source==='ai'?'AI notetaker.':'scripted notetaker.'):'The notetaker is finishing.';if(minutes&&minutes.textContent!==credit)minutes.textContent=credit;
  if(phase==='lobby')controlsTo(this.keys());
  else if(phase==='countdown')controlsTo('<p class="countdown-note">Everyone leaves in <strong id="exit-seconds">6</strong></p><p class="fine">Keyboard: <kbd>H</kbd> to raise your hand</p>');
  else if(phase==='host')controlsTo(this.lateKey());
  else if(phase==='wave')controlsTo(this.lateKey()+'<p class="fine">Keyboard: <kbd>W</kbd> or <kbd>Space</kbd></p>');
  else if(phase==='complete')controlsTo('<div class="key-pair"><button id="room-photo" class="key" aria-label="Download your photo strip">'+icon('film')+'<span>Photo strip</span></button><button id="room-minutes" class="key" aria-label="Download the room minutes" '+(s.notes?'':'disabled')+'>'+icon('minutes')+'<span>Minutes</span></button></div><p class="key-links"><button id="again-link">Play again</button><a href="/?private=1">Play alone</a></p>'+madeFor());
  else controlsTo('');
  if(!this.leaving)Buzzer.set(late?{id:'room-leave',lines:['You are','next'],locked:true}:phase==='lobby'?{id:'room-leave',lines:['Leave','meeting'],call:true,press:()=>this.leave().catch(e=>this.error(e.message))}:
   phase==='wave'?{id:'room-wave',lines:['Wave','goodbye'],call:true,press:()=>this.action('wave').then(()=>this.render())}:
   phase==='countdown'?{id:'room-raise',lines:['Raise','hand'],press:()=>this.action('raise')}:
   phase==='spotlight'&&!floor?{id:'room-decline',lines:['Stop','talking'],label:'Stop talking',call:true,press:()=>this.action('decline')}:
   phase==='complete'?{id:'room-again',lines:['One more','quick sync?'],label:'One more quick sync?',press:()=>this.again().catch(e=>this.error(e.message))}:
   {id:'wait-button',lines:phase==='spotlight'?['Please','listen']:['Not yet'],locked:true});
  const timeout=s.round?.timeouts.includes(me),prompt=$('#room-prompt');
  const waved=m=>WAVED.includes(m.action)||Boolean(s.round?.timeouts.includes(m.id)),ready=real.filter(waved),slow=real.filter(m=>!waved(m));
  const line=phase==='spotlight'?floor?s.spotlight.name+' raised their hand. Go ahead.':'You raised your hand. Now everyone thinks you have a question.':phase==='countdown'?s.stats.cancelled?'Let’s try that again. Hands down this time.':'Leaving together. Any raised hand stops everyone.':phase==='host'?(leaver?leaver.name+' pressed Leave. ':real.length?'You pressed Leave, so '+names(real)+(real.length>1?' are':' is')+' leaving with you. ':'')+'The host just needs one second.':timeout?'Everyone left without you. Your wave timed out.':phase==='wave'?this.waveBy().how+(ready.length?' '+names(ready)+' already waved.':''):s.phase==='wave'&&slow.length?'Your wave is in. Waiting for '+names(slow)+' to wave.':real.length?'Eleven copies of each of you are saying goodbye. Everybody only sees their own.':'Your wave is in. Now your eleven copies want to say goodbye too.';
  if(prompt&&prompt.textContent!==line)prompt.textContent=line;if(phase==='wave')changeWave(this.waveBy());
  this.say(this.sound.hold&&!this.sound.lines.speaking&&hasCopies&&phase!=='countdown'?'Your exit is important to us. Please hold.':late?'They are still saying goodbye. You get the next one.':phase==='lobby'?real.length?'You are in here with '+names(real)+'. You can only leave together.':'One meeting. Twelve versions of you. Just try to leave.':phase==='complete'?'This meeting could have been an event.':line);
  // On camera, the others still see your cartoon. That one is "you, to them".
  put(panel.querySelector('[data-person="'+CSS.escape(me)+'"] strong'),this.camera.onAir?'You, to them':'You');
  for(const m of shown){const el=panel.querySelector('[data-person="'+CSS.escape(m.id)+'"]');if(el){el.classList.toggle('speaking',m.action==='bye');const text=m.action==='bye'?'Bye!':m.action==='queued'?'In the queue':m.action==='wave'?'Has waved':s.phase==='wave'&&!m.ghost&&!waved(m)?'No wave yet':'',a=el.querySelector('.person-action');if(a.textContent!==text)a.textContent=text;}}
  put($('#speaking-queue'),members.filter(m=>['bye','queued'].includes(m.action)).slice(0,12).map(m=>'<li><span>'+(m.action==='bye'?'Speaking':'Queued')+'</span>'+esc(m.name)+'</li>').join('')||'<li class="empty-queue">Nobody is waiting to speak right now.</li>');
  put($('#chat-burst'),s.chat.map(m=>'<p>'+esc(m.name)+': Bye! <small>batched</small></p>').join('')||'<p>The chat has not caught up yet.</p>');
  const seen=new Set(s.primitives||s.trace.map(t=>t.primitive)),latest=s.trace.at(-1);$('#live-primitive-count').textContent=seen.size+' / 12 fired';$('#live-operation').textContent=latest?.message||'Connected to the shared room.';
  $('#watch-mode').disabled=$('#fast-forward').disabled=true;document.querySelectorAll('[data-sabotage]').forEach(b=>b.disabled=true);
 }
 animate(){
  if(!this.active||!this.state)return;const s=this.state,now=performance.now();
  if(!this.theatre.show){
   document.querySelectorAll('[data-copy] canvas').forEach((c,i)=>{const id=c.closest('[data-copy]').dataset.copy;this.camera.draw(c,i,id==='you',(this.opening.tiles||s.copies)[id],id);});
   document.querySelectorAll('[data-tile] canvas').forEach((c,i)=>{const id=c.closest('[data-tile]').dataset.tile;this.camera.draw(c,i,id==='you',s.copies[id],id);});
   document.querySelectorAll('.flat-you canvas').forEach(c=>{const floor=this.theatre.floor;if(floor)drawPortrait(c.getContext('2d'),floor,c.width,c.height);else this.camera.draw(c,0,true);});
   document.querySelectorAll('[data-sam]').forEach(c=>this.sam.draw(c,s.samFrame||0));
  }
  if(now-(this.painted||0)<80)return;this.painted=now;
  document.querySelectorAll('[data-copy]').forEach(tile=>{
   const id=tile.dataset.copy,t=!this.opening.on&&s.copies[id]||{};tile.dataset.action=t.action||'waiting';tile.classList.toggle('speaking',this.sound.bye?t.action==='bye':this.sound.lines.speaking===id);tile.classList.toggle('is-heard',this.sound.lines.speaking===id);
   const line=this.sound.bye?t.action==='bye'?'Bye!':'':this.sound.lines.bubble(id,t.action);words(tile.querySelector('.tile-bubble'),line);
  });
  spoken(this.sound.lines);
  document.querySelectorAll('.human canvas').forEach(c=>{const m=s.members[c.parentElement.dataset.person];if(m)drawPortrait(c.getContext('2d'),m.portrait,c.width,c.height,'',m.action==='wave'||m.ghost?m.wave:null,Date.now()-(m.actionAt||s.createdAt));});
  const left=$('#exit-seconds');if(left&&s.phase==='countdown'){const n=String(Math.max(1,Math.ceil(((s.exitDeadline||Date.now())-Date.now())/1000)));if(left.textContent!==n){left.textContent=n;this.sound.play('tick');}}
 }
 async downloadMinutes(){if(!this.state.notes)return;this.save(new Blob([this.state.notes.text],{type:'text/plain'}),'room-meeting-minutes.txt');await this.action('download');}
 async photo(){
  const restored={};try{const saved=JSON.parse(sessionStorage.getItem('room-photos-'+this.state.round.id)||'{}');for(const[k,src]of Object.entries(saved)){const img=new Image();img.src=src;await img.decode();restored[k]=img;}}catch{}
  const captions=['Trying to leave','Still here','One quick thing','Finally free'],shots=['idle','awkward','away','wave'].map((name,i)=>{
   let image=this.savedMoments?.[name]||restored[name]||this.camera.moments[name]?.[0]?.canvas;
   if(!image){image=document.createElement('canvas');image.width=640;image.height=400;drawPortrait(image.getContext('2d'),this.camera.portrait.value,640,400);}
   return{image,caption:captions[i]};});
  (await drawPhotoStrip(shots,'Made on this device')).toBlob(b=>b&&this.save(b,'the-long-goodbye-photo-strip.png'),'image/png');
 }
 save(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
 stop(){this.pulse('close');this.active=false;this.live?.stop();this.releaseLock?.();this.releaseLock=null;clearTimeout(this.gapTimer);clearInterval(this.heartbeat);}
}
