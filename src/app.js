import { PARTICIPANTS, PRIMITIVES, TERMINAL, samBeat } from '/shared.js';
import { Camera } from './camera.js';
import { Sound } from './media.js';
import { Features } from './features.js';
import { Live } from './live.js';
import { Room } from './rooms.js';
import { Sam } from './sam.js';
import { Theatre } from './theatre.js';
import { Opening } from './opening.js';
import { Buzzer } from './buzzer.js';
import { drawPortrait } from './portrait.js';
import { icon } from './icons.js';
import { esc,wall,wings,alone,madeFor,offAir,yourTurn,askAgain,waveCue,changeWave,whoIsEating,almostOut } from './wall.js';
import { Lights,featureCard } from './lights-ui.js';
const $=s=>document.querySelector(s),stage=$('#stage'),panel=$('#panel'),controls=$('#controls');
let state=null,session=null,phase='lobby',busy=false,lastSpeaking=null,joined=new Set(),restore=false,waveSent=false;
const sound=new Sound(),sam=new Sam();let privateLive=null,heartbeatTimer=null;
Buzzer.sound=sound;
const camera=new Camera($('#camera-source'),action=>sendAction(action),message=>{if(message)setError(message,false);updateCameraUI();if(room.active)room.render();});
const theatre=new Theatre({camera,sam});
// Mouths follow the recorded voices, unless the copies are using your own bye.
theatre.voice=id=>sound.bye?undefined:sound.lines.mouth(id);
const opening=new Opening({theatre,camera,sound,scene:setScene,say:setCaption});
const extras=new Features({getState:()=>state,getSession:()=>session,action:sendAction,start:startMeeting,api,camera,sound,error:setError});
// Bulbs, explaining card and the twelve-feature ending, for both kinds of game.
const lights=new Lights({onRecap:()=>{
 if(room.active)room.render();else setScene(phase,live(state));
 stage.innerHTML=lights.wall();const head=$('#ending-head');if(head)head.outerHTML=lights.head('');panel.scrollTop=0;
}});
const ARRIVED=Date.now();
const room=new Room({camera,sound,sam,theatre,opening,lights,error:setError,record:recordBye,scene:setScene,say:setCaption,waveBy:()=>waveBy(),lowerHow:()=>lowerHow(),privateMeeting:()=>location.assign('/?private=1'),onState:s=>{
 // A room that was used before still knows its last goodbye. That one is not yours.
 phase=room.looking(s);const own=s.round&&phase!=='lobby';lights.watch({game:own?s.round.id:s.code,trace:own?s.trace:[],since:s.startedAt||0,state:s,room:true});
 state={...s,id:s.code,createdAt:ARRIVED,finishedAt:phase==='complete'?s.finishedAt:0,trace:s.trace.map(t=>({...t,primitives:[t.primitive]}))};updateDetails();
}});

// Scenes with something to read put the controls beside the stage; the rest
// keep them on the desk below it.
const BESIDE=new Set(['boot','host','wave','goodbyes','mic-hunt','wrap','spotlight','complete','alone','expired']);
// Phones drop the words in <i>, so the label never pushes the sound button away.
const LIGHT={lobby:'On air',countdown:'Leaving<i> soon</i>',spotlight:'<i>Exit </i>cancelled',leaving:'Leaving',complete:'Off air',alone:'Off air',expired:'Off air'};
function setScene(name,extra={}){
 document.body.dataset.phase=name;document.body.dataset.layout=BESIDE.has(name)?'beside':'front';
 const light=$('#meeting-status');light.innerHTML=LIGHT[name]||'On air';light.dataset.state=['complete','alone','expired'].includes(name)?'off':name==='spotlight'?'stop':'on';
 document.body.toggleAttribute('data-recap',name==='complete'&&lights.recapping);
 theatre.update({phase:name,people:null,floor:null,tiles:{},recap:lights.recapping,dark:lights.dark,...extra});
}
let toastTimer=0;
function setError(message,isError=true){const e=$('#error');clearTimeout(toastTimer);e.hidden=!message;e.textContent=message;e.classList.toggle('notice',!isError);if(message&&!isError)toastTimer=setTimeout(()=>{e.hidden=true;},6000);}
function setCaption(text,who=''){const c=$('#caption');if(c.textContent!==text)c.textContent=text;$('#caption-who').textContent=who;}
function connection(text){const live=text.startsWith('Connected');$('#connection').textContent=live?'Connected to Inngest Realtime':text;$('#connection').classList.toggle('is-live',live);}
const people=n=>n+(n===1?' person':' people');

function cameraKey(){return '<button id="camera-toggle" class="key" aria-pressed="'+camera.active+'">'+icon('camera')+'<span>'+(camera.active?'Camera on':'Use my camera')+'</span></button>';}
// The camera only counts once somebody is looking through it.
const WAVE={camera:'Wave an open hand at your camera, or hit the button.',touch:'Swipe left and right, or hit the button.',mouse:'Shake your mouse left and right, or hit the button.'};
const waveBy=()=>{const by=camera.eyes?.sees.hand?'camera':matchMedia('(hover: none)').matches?'touch':'mouse';return{by,how:WAVE[by]};};
const lowerHow=()=>camera.byHand?'Put your hand down to get out, or press “Stop talking”.':'Press “Stop talking” to put your hand down.';
function updateCameraUI(){
 if($('#wave-how')&&!waveSent){$('#wave-how').textContent=waveBy().how;changeWave(waveBy());}
 document.body.classList.toggle('camera-active',camera.active);
 const label=$('#mode-label');if(label&&!room.active)label.textContent=camera.active?'Camera on. Video stays on this device.':'Optional. Your video never leaves this device.';
 const b=$('#camera-toggle');if(b){b.querySelector('span').textContent=camera.active?'Camera on':'Use my camera';b.setAttribute('aria-pressed',String(camera.active));}
 theatre.apply();
}
async function cameraToggle(){
 const b=$('#camera-toggle');if(b)b.disabled=true;
 if(camera.active){camera.stop();if(session)await camera.portrait.edit();}else if(!await camera.start())setError(camera.excuse,false);
 updateCameraUI();const now=$('#camera-toggle');if(now)now.disabled=false;
}
const attachCamera=()=>{const b=$('#camera-toggle');if(b)b.onclick=cameraToggle;};

function renderLobby(){
 setScene('lobby');panel.innerHTML='';
 stage.innerHTML=wings()+alone();
 if(new URLSearchParams(location.search).has('private')){
  controls.innerHTML=cameraKey()+'<button id="record-bye" class="key">'+icon('mic')+'<span>Record my bye</span></button><p class="key-links"><a href="/">Play with others</a></p><p id="mode-label" class="fine"></p>';
  attachCamera();$('#record-bye').onclick=recordBye;
  Buzzer.set({id:'leave-button',lines:['Leave','meeting'],call:true,press:()=>startMeeting()});
 }else{controls.innerHTML='<p id="mode-label" class="fine"></p>';Buzzer.set({id:'leave-button',lines:['Finding','your seat'],locked:true});}
 setCaption('One meeting. Twelve versions of you. Just try to leave.');
 updateCameraUI();
}
function renderHost(){
 panel.innerHTML='<h2>One second. Sam is wrapping up.</h2><p>Ask to leave, or wait while Sam goes through the agenda.</p>'+featureCard();
 stage.innerHTML='<div class="flat-sam"><canvas data-sam width="640" height="480" aria-hidden="true"></canvas></div>';
 controls.innerHTML=cameraKey()+'<p id="mode-label" class="fine"></p>';attachCamera();
 Buzzer.set({id:'host-button',lines:['Can I','go now?'],label:'Can I go now?',call:true,press:()=>sendAction('host')});
 samSays();updateCameraUI();
}
function samSays(){setCaption(samBeat(state?.samFrame).line,'Sam');}
function renderWave(){
 waveSent=false;
 panel.innerHTML='<h2>Wave goodbye to everyone</h2><p id="wave-how" role="status">'+waveBy().how+'</p><div class="meter" id="wave-meter" role="img" aria-label="Wave-o-meter"><strong>Wave-o-meter</strong><div class="meter-bulbs">'+'<i></i>'.repeat(9)+'</div></div>'+featureCard();
 stage.innerHTML=wings()+alone()+waveCue(waveBy());
 controls.innerHTML=cameraKey()+'<button id="escape-button" class="key is-quiet"><span>I really have to go</span></button><p class="fine">Keyboard: <kbd>W</kbd> or <kbd>Space</kbd></p>';attachCamera();$('#escape-button').onclick=()=>sendAction('escape');
 Buzzer.set({id:'wave-button',lines:['Wave','goodbye'],call:true,press:()=>sendAction('wave')});
 setCaption('Leaving without waving? We could never.');updateCameraUI();
}
function waveMeter(turns){const m=$('#wave-meter');if(m)m.style.setProperty('--lit',Math.min(9,turns*3));m?.querySelectorAll('i').forEach((b,i)=>b.classList.toggle('is-lit',i<turns*3));}
const board=(label,value,id)=>'<div class="board"><span>'+label+'</span><strong'+(id?' id="'+id+'"':'')+'>'+value+'</strong></div>';
function renderGrid(){
 if(phase==='goodbyes')setCaption('Eleven copies of you would also like to say goodbye.');
 stage.innerHTML=wall();controls.innerHTML='';
 updateCameraUI();
}
function renderGridPanel(){
 if(phase==='mic-hunt'){
  panel.innerHTML='<h2>Someone left their mic on</h2><p id="hunt-hint"></p><div class="meter"><strong>Chew-o-meter</strong><div id="hunt-waveform" class="hunt-waveform" style="--signal:.1">'+'<i></i>'.repeat(13)+'</div><span id="signal-label">Quiet. Too quiet.</span></div>'+featureCard();
 }else if(phase==='wrap'){
  panel.innerHTML='<h2>Sam is giving you your time back</h2>'+board('Goodbyes collected','11 / 11','farewell-counter')+featureCard('card-count');
 }else if(phase==='countdown')panel.innerHTML='';
 else panel.innerHTML='<h2>Everyone wants to say goodbye</h2>'+board('Goodbyes collected','0 / 11','farewell-counter')+featureCard('card-count');
 if(phase==='countdown'){
  stage.innerHTML=wings()+alone();controls.innerHTML='<p id="countdown-banner" class="countdown-note">Leaving in <strong id="exit-seconds">12</strong></p><p class="fine">Keyboard: <kbd>H</kbd> to raise your hand</p>';
  Buzzer.set({id:'raise-button',lines:['Raise','hand'],press:()=>sendAction('raise')});setCaption('We did it. Nobody say anything else.');
 }else Buzzer.set({id:'wait-button',lines:['Not yet'],locked:true});
}
function updateGrid(){
 if(!state)return;
 for(const t of PARTICIPANTS){
  const el=stage.querySelector('[data-id="'+t.id+'"]');if(!el)continue;
  const visible=state.tiles.includes(t.id);el.classList.toggle('joined',visible);
  if(visible&&!joined.has(t.id)){joined.add(t.id);sound.play('join');}
  el.classList.toggle('speaking',Boolean(state.activeSpeakers?.includes(t.id)));
 }
 const counter=$('#farewell-counter'),n=state.replies.length;if(counter){const text=n+' / 11';if(counter.textContent!==text){counter.textContent=text;if(n)sound.play('bell');}const small=$('#card-count');if(small)small.textContent=text+' byes';}
 if(state.speaking?.id!==lastSpeaking){
  lastSpeaking=state.speaking?.id;
  if(sound.bye&&state.speaking&&phase==='goodbyes'){setCaption(state.speaking.line,PARTICIPANTS.find(p=>p.id===state.speaking.id)?.name||'');}
 }
}
function renderSpotlight(){
 sound.play('interrupt');
 panel.innerHTML='<h2>You raised your hand. Go ahead.</h2><p>Your goodbye wave was taken as a request to speak. The whole room is waiting.</p>'+featureCard();
 stage.innerHTML=yourTurn(lowerHow())+alone();
 controls.innerHTML='<p class="fine">Keyboard: <kbd>Space</kbd></p>';
 Buzzer.set({id:'decline-button',lines:['Stop','talking'],label:'Stop talking',call:true,press:()=>sendAction('decline')});
 setCaption('Actually, one quick thing.');updateCameraUI();
}
function renderLeaving(){
 panel.innerHTML='';controls.innerHTML='<p class="fine">Please keep your hands down until the meeting has come to a complete stop.</p>';
 // You are done talking, and the exit sign hangs where that text was.
 if(stage.querySelector('.flat-you'))$('.your-turn')?.remove();else stage.innerHTML=alone();
 Buzzer.set({id:'wait-button',lines:['Nearly','there'],locked:true});setCaption(state?.caption||'Okay. Bye. Bye. Bye.');
}
function renderComplete(){
 const elapsed=Math.max(1,Math.round(((state.finishedAt||Date.now())-state.createdAt)/1000));
 camera.rest();sound.play('win');
 stage.innerHTML=wings()+alone();
 panel.innerHTML='<h2 class="ending">This meeting could have been an event.</h2>'+lights.head('You left the meeting.')+'<div class="score"><div><strong>'+elapsed+'s</strong><span>to say goodbye</span></div><div><strong>'+state.tiles.length+'</strong><span>copies of you</span></div><div><strong>'+state.exitCount+'</strong><span>successful '+(state.exitCount===1?'exit':'exits')+'</span></div></div>'+offAir(camera)+
 '<div class="prize"><h3>You’ve won a weekly recurring meeting!</h3><p>Mondays at 9 AM. It only reaches your calendar if you import it.</p><button id="download-calendar" class="key">'+icon('calendar')+'<span>Download the recurring event</span></button></div>'+
 '<canvas id="strip" class="photo-strip" width="1000" height="190" aria-label="Your four souvenir photos"></canvas>'+
 '<p id="notes-status" class="fine">The notetaker is finishing.</p><div id="phone-cameo" class="phone-cameo" aria-live="polite"></div><p id="scorer-status" class="fine"></p>';
 controls.innerHTML='<div class="key-pair"><button class="key" id="download-photo" aria-label="Download photo strip">'+icon('film')+'<span>Photo strip</span></button><button class="key" id="download-receipt" aria-label="Keep the meeting minutes" disabled>'+icon('minutes')+'<span>Minutes</span></button></div><p class="key-links is-extra"><button id="again-link">Play again</button><a href="/">Play with others</a></p>'+madeFor();
 $('#again-link').onclick=restart;$('#download-receipt').onclick=()=>extras.download('minutes');$('#download-photo').onclick=()=>extras.download('photo');$('#download-calendar').onclick=()=>extras.download('calendar');
 Buzzer.set({id:'again-button',lines:['One more','quick sync?'],label:'One more quick sync?',press:restart});
 setCaption('This meeting could have been an event.');extras.strip($('#strip'));updateCameraUI();$('#participant-count').textContent='0 people';
}
function renderAlone(){
 camera.stop();stage.innerHTML=alone();
 panel.innerHTML='<h2>Everyone left without you. Again.</h2><p>You never waved, so eleven copies of you finished their goodbyes and went home.</p>';controls.innerHTML='';
 Buzzer.set({id:'again-button',lines:['Try','again'],label:'Try again',call:true,press:restart});setCaption('You’re the last one here.');updateCameraUI();
}
function renderExpired(){
 camera.stop();stage.innerHTML='';panel.innerHTML='<h2>Everyone went to lunch</h2><p>This meeting timed out. Your camera is off.</p>';controls.innerHTML='';
 Buzzer.set({id:'again-button',lines:['Start','again'],label:'Start again',call:true,press:restart});setCaption('Some goodbyes take too long.');sessionStorage.removeItem('long-goodbye-session');updateCameraUI();
}
const GRID=['goodbyes','mic-hunt','wrap','countdown'];
const live=s=>({tiles:s.tileStates||{},replies:s.replies,crashed:s.crashed,samFrame:s.samFrame||0,deadline:s.phase==='countdown'?s.exitDeadline:0});
async function applyState(s){
 if(state?.id===s.id&&!restore&&(s.revision||0)<=(state.revision||0))return;
 const old=phase,before=state;state=s;phase=s.phase;await extras.observeCues(s,restore);camera.setPhase(phase);
 lights.watch({game:s.id,trace:s.trace,state:s});setScene(phase,live(s));
 $('#participant-count').textContent=people(phase==='complete'?0:phase==='alone'?1:1+s.tiles.length);
 if(old!==phase||restore){
  const first=restore||!GRID.includes(old);restore=false;
  if(['host','wave','countdown','leaving'].includes(phase)&&old!==phase)sound.play('curtain');
  if(phase==='boot'||phase==='host')renderHost();
  else if(phase==='wave')renderWave();
  else if(GRID.includes(phase)){if(phase!=='countdown'&&(first||!stage.querySelector('[data-id]')))renderGrid();renderGridPanel();}
  else if(phase==='spotlight')renderSpotlight();
  else if(phase==='leaving')renderLeaving();
  else if(phase==='complete')renderComplete();
  else if(phase==='alone')renderAlone();
  else if(phase==='expired')renderExpired();
 }
 if(phase==='host'){samSays();if((s.samFrame||0)>(before?.samFrame||0)&&before?.phase==='host')sound.play('bell');}
 if(GRID.includes(phase))updateGrid();
 if(phase==='mic-hunt')setCaption(s.mic.quiet?'Silence. For a moment.':s.mic.muted?'Muted. Waiting for quiet.':'Someone is eating lunch. It might be you.');
 if(phase==='wrap'&&!sound.lines.speaking)wrapCaption();
 extras.update(s);updateDetails();
 sound.sync(s);if(sound.hold&&!sound.lines.speaking&&GRID.includes(phase))setCaption('Your exit is important to us. Please hold.');
}
function wrapCaption(){setCaption(state.mic.tail?.line||'I’ll give you your time back.','Sam');}
async function api(path,body){
 const res=await fetch(path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(session?{'X-Meeting-Token':session.token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const json=await res.json();if(!res.ok)throw Error(json.error||'The meeting server did not respond.');return json;
}
async function startMeeting(options={}){
 if(busy)return;busy=true;setError('');
 $('#workflow-dialog').close();
 Buzzer.set({id:'leave-button',lines:['Trying','to leave'],locked:true});
 try{
  await sound.start();soundUI();
  if(await camera.getReady(()=>{sound.play('bell');opening.dim();})===null){renderLobby();return;}
  theatre.apply();
  await opening.play({attr:'data-id',begun:()=>true,begin:async()=>{session=await api('/api/meetings',{autoplay:options.autoplay===true,fast:options.fast===true});sessionStorage.setItem('long-goodbye-session',JSON.stringify(session));}});
  phase='boot';setScene('boot',{samFrame:0});renderHost();setCaption('Asking the host if you can leave.');sound.play('curtain');
  connectPrivate();
 }catch(e){setError(e.message);phase='lobby';renderLobby();}
 finally{busy=false;theatre.awake=null;}
}
function connectPrivate(){
 privateLive?.stop();privateLive=new Live({token:()=>api('/api/meetings/'+session.id+'/subscription',{}),snapshot:async()=>applyState(await api('/api/meetings/'+session.id)),message:m=>applyState(m.data),status:connection,version:()=>state?.revision||0,moving:()=>Boolean(state)&&(!TERMINAL.includes(state.phase)||state.phase==='complete'&&!state.endingReady)});privateLive.start();
 clearInterval(heartbeatTimer);heartbeatTimer=setInterval(()=>extras.heartbeat(),20000);
}
async function sendAction(action,payload={}){
 if(room.active){await room.action(action,payload);return;}
 if(!session)return;
 if(action==='wave'&&(phase!=='wave'||waveSent)||action==='decline'&&phase!=='spotlight')return;
 try{
  if(action==='wave'){camera.capture();theatre.wave();waveMeter(3);}
  if(action==='decline')camera.gestureSent=true;
  await api('/api/meetings/'+session.id+'/action',{action,...payload,requestId:crypto.randomUUID()});
  if(action==='wave'&&$('#wave-how')){waveSent=true;$('.wave-cue')?.remove();$('#wave-how').textContent='Lovely wave. Now everyone wants a turn.';$('#wave-how').className='good';Buzzer.set({id:'wave-button',lines:['Wave','sent'],locked:true});}
 }catch(e){setError(e.message);}
}
function restart(){
 privateLive?.stop();clearInterval(heartbeatTimer);camera.stop();sound.release();extras.reset();lights.reset();session=null;state=null;phase='lobby';busy=false;joined=new Set();lastSpeaking=null;
 sessionStorage.removeItem('long-goodbye-session');$('#participant-count').textContent='1 person';setError('');renderLobby();updateDetails();extras.update(null);extras.stats();
}
function updateDetails(){
 const rows=state?.trace||[],seen=new Set([...(room.active?room.state?.primitives||[]:[]),...rows.flatMap(t=>t.primitives)]);
 $('#primitive-list').innerHTML=PRIMITIVES.map(([name,desc],i)=>'<div class="lamp '+(seen.has(i+1)?'is-lit':'')+'"><i aria-hidden="true"></i><div><strong>'+name+'</strong><span class="sr">'+(seen.has(i+1)?' (fired)':' (not yet)')+'</span><p>'+esc(desc)+'</p></div></div>').join('');
 $('#trace-count').textContent=rows.length+(rows.length===1?' operation':' operations');
 $('#trace-list').innerHTML=rows.length?rows.slice().reverse().map(t=>'<article class="trace-item"><time>'+new Date(t.at).toLocaleTimeString()+'</time><p>'+esc(t.message)+' '+(t.runId?extras.runLink(t.runId):'')+'</p></article>').join(''):'<p class="empty-trace">Try leaving the meeting. Real operations will appear here.</p>';
}
$('#open-workflow').innerHTML=icon('backstage')+'<span>Behind the goodbye</span>';$('#close-workflow').innerHTML=icon('close');
$('#open-workflow').onclick=()=>{updateDetails();$('#workflow-dialog').showModal();$('#workflow-dialog').scrollTop=0;};
$('#close-workflow').onclick=()=>$('#workflow-dialog').close();
$('#workflow-dialog').onclick=e=>{if(e.target===$('#workflow-dialog'))$('#workflow-dialog').close();};
function soundUI(){const b=$('#sound-toggle'),label=sound.enabled?'Mute sound':'Turn sound on';b.innerHTML=icon(sound.enabled?'sound':'soundOff');b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',String(sound.enabled));b.title=label;}
room.soundUI=soundUI;
sound.lines.changed=()=>{const id=sound.lines.speaking;if(room.active){room.painted=0;return;}if(!state)return;extras.bubbles(state);if(id&&['goodbyes','wrap'].includes(phase))setCaption(sound.lines.line,PARTICIPANTS.find(p=>p.id===id)?.name||'');else if(phase==='wrap')wrapCaption();};
$('#sound-toggle').onclick=async()=>{await sound.toggle();soundUI();};
async function recordBye(){try{setError('Say “bye”. Recording for up to 3 seconds, on this device only.',false);await sound.recordBye();setError('Got it. Every copy will use your voice. The audio stays in this browser.',false);soundUI();}catch{setError('The microphone is not available, so your copies will use captions.',false);}}
$('#record-voice').onclick=recordBye;
let cursorSamples=[],lastCursorWave=0;
document.addEventListener('pointermove',e=>{
 camera.portrait.point(e.clientX/innerWidth,e.clientY/innerHeight);theatre.point(e.clientX,e.clientY);
 if(phase!=='wave')return;
 const now=performance.now();cursorSamples.push({x:e.clientX,t:now});cursorSamples=cursorSamples.filter(p=>p.t>now-1000);
 let turns=0,last=0;
 for(let i=1;i<cursorSamples.length;i++){const dx=cursorSamples[i].x-cursorSamples[i-1].x;if(Math.abs(dx)<8)continue;const sign=Math.sign(dx);if(last&&sign!==last)turns++;last=sign;}
 if(!waveSent)waveMeter(turns);
 if(turns>=3&&now-lastCursorWave>1400){lastCursorWave=now;cursorSamples=[];Buzzer.hit();sendAction('wave');}
});
document.addEventListener('pointerdown',e=>theatre.point(e.clientX,e.clientY));
document.addEventListener('keydown',e=>{
 if(e.repeat||document.querySelector('dialog[open]')||['INPUT','TEXTAREA'].includes(document.activeElement?.tagName))return;
 const key=e.key.toLowerCase();
 if(key==='w'&&phase==='wave'){e.preventDefault();Buzzer.hit();sendAction('wave');}
 if(key==='h'&&phase==='countdown'){e.preventDefault();Buzzer.hit();sendAction('raise');}
 if(key==='m'&&phase==='mic-hunt'){
  const tile=document.activeElement?.closest('[data-id]');if(tile){e.preventDefault();extras.press(tile.dataset.id);}
 }
 if(e.code==='Space'&&document.activeElement?.tagName!=='BUTTON'&&['wave','spotlight','host'].includes(phase)){
  e.preventDefault();Buzzer.hit();sendAction(phase==='wave'?'wave':phase==='host'?'host':'decline');
 }
});
const paintPerson=(canvas,portrait,wave)=>drawPortrait(canvas.getContext('2d'),portrait,canvas.width,canvas.height,'',wave,Date.now());
let lastTick=0;
function animate(){
 requestAnimationFrame(animate);
 theatre.frame(paintPerson);lights.tick();askAgain(camera.lowered,lowerHow());
 if(phase==='mic-hunt'&&state?.mic)whoIsEating(stage,state.mic,extras.hunt);else if(phase==='wrap')almostOut(stage);else $('.hunt-cue')?.remove();
 if(room.active)room.animate();
 // Flat pictures are only drawn when there is no 3D stage to show them.
 else if(!theatre.show){
  stage.querySelectorAll('.media-frame canvas').forEach((c,i)=>{const at=c.closest('[data-id],[data-tile]')?.dataset,id=at?.id||at?.tile||'you';camera.draw(c,i,id==='you',(opening.tiles||state?.tileStates)?.[id],id);});
  stage.querySelectorAll('[data-sam]').forEach(c=>sam.draw(c,state?.samFrame||0));
 }
 if(phase==='countdown'&&$('#exit-seconds')){const left=Math.max(1,Math.ceil(((state.exitDeadline||Date.now()+3000)-Date.now())/1000)),el=$('#exit-seconds');if(el.textContent!==String(left)){el.textContent=left;sound.play('tick');}}
 const now=Math.floor(Date.now()/250);if(now===lastTick)return;lastTick=now;
 const elapsed=state?Math.max(0,Math.floor(((state.finishedAt||Date.now())-state.createdAt)/1000)):0;$('#meeting-time').textContent=String(57+Math.floor((3+elapsed)/60)).padStart(2,'0')+':'+String((3+elapsed)%60).padStart(2,'0');
}
renderLobby();soundUI();updateDetails();extras.mount();extras.update(null);extras.stats();animate();
const solo=new URLSearchParams(location.search).has('private');theatre.open(solo?null:room.asked,module=>Buzzer.load(module));
if(solo){
 try{const saved=JSON.parse(sessionStorage.getItem('long-goodbye-session'));if(saved?.id&&saved?.token){session=saved;restore=true;connectPrivate();}}catch{sessionStorage.removeItem('long-goodbye-session');}
}else try{await room.join();}catch(e){setError(e.message);}
try{const status=await api('/api/status');if(!session&&!room.active)connection('Connected');extras.config=status;$('#workflow-mode').textContent=status.mode==='inngest-dev'?'Running on the local Inngest Dev Server':'Running on Inngest Cloud';$('#dev-console').hidden=status.mode!=='inngest-dev';}catch{connection('Meeting server unavailable');}
window.addEventListener('pagehide',()=>{camera.stop();sound.release();privateLive?.stop();room.stop();clearInterval(heartbeatTimer);});
// Coming back with the browser's Back button may revive a page that was already closed.
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
