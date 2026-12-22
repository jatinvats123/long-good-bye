import { PARTICIPANTS, PRIMITIVES } from '/shared.js';
import { Camera, Sound } from './media.js';
import { Features } from './features.js';
import { Live } from './live.js';
import { Room } from './rooms.js';
import { Sam } from './sam.js';
import { openingMarkup,bindOpening } from './opening.js';
const $=s=>document.querySelector(s), stage=$('#stage'), controls=$('#controls'), caption=$('#caption');
const paths={
 phone:'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2z',
 camera:'M23 7l-7 5 7 5V7z M1 5h15v14H1z',
 mic:'M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z M5 10v2a7 7 0 0 0 14 0v-2 M12 19v4 M8 23h8',
 volume:'M11 5L6 9H2v6h4l5 4V5z M15.5 8.5a5 5 0 0 1 0 7 M19 5a10 10 0 0 1 0 14',
 info:'M12 8h.01 M11 12h1v5h1 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 hand:'M8 13V5a2 2 0 0 1 4 0v6 M12 10V3a2 2 0 0 1 4 0v9 M16 11V5a2 2 0 0 1 4 0v10c0 5-3 8-7 8-3 0-5-1-7-4l-4-6a2 2 0 0 1 3-2l3 3',
 arrow:'M5 12h14 M12 5l7 7-7 7',
 check:'M5 12l4 4L19 6'
};
const icon=(name)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state=null,session=null,phase='lobby',busy=false,lastSpeaking=null,joined=new Set(),pollTimer=null,restore=false;
const sound=new Sound();
const sam=new Sam();let privateLive=null,heartbeatTimer=null;
const camera=new Camera($('#camera-source'),action=>sendAction(action),msg=>{setError(msg,false);updateCameraUI();});
const extras=new Features({getState:()=>state,getSession:()=>session,action:sendAction,start:startMeeting,api,camera,sound,error:setError});
const mediaFrame=(extra='')=>'<div class="media-frame '+extra+'"><canvas width="640" height="400" aria-label="Your local camera or your own drawing"></canvas><div class="media-shade"></div></div>';
const room=new Room({camera,sound,sam,error:setError,privateMeeting:()=>location.assign('/?private=1'),onState:s=>{
 phase=s.phase;document.body.dataset.phase=phase;state={...s,id:s.code,trace:s.trace.map(t=>({...t,primitives:[t.primitive]}))};updateDetails();
}});

function setError(message,isError=true){const e=$('#error');e.hidden=!message;e.textContent=message;e.classList.toggle('notice',!isError);}
function setCaption(text){caption.textContent=text;}
function updateCameraUI(){
 document.body.classList.toggle('camera-active',camera.active);
 $('#mode-label').textContent=camera.active?'CAMERA ON · VIDEO STAYS ON YOUR DEVICE':'YOUR DRAWING · CAMERA & MIC OPTIONAL';
 const b=$('#camera-toggle');if(b){b.innerHTML=icon('camera')+'<span>'+(camera.active?'Camera on':'Use my camera')+'</span>';b.setAttribute('aria-pressed',String(camera.active));}
}
async function cameraToggle(){
 const b=$('#camera-toggle');if(b)b.disabled=true;
 if(camera.active){camera.stop();if(session)await camera.portrait.edit();}else await camera.start();
 updateCameraUI();if(b)b.disabled=false;
}
function cameraButton(){return '<button id="camera-toggle" class="control-button" aria-pressed="'+camera.active+'">'+icon('camera')+'<span>'+(camera.active?'Camera on':'Use my camera')+'</span></button>';}
function attachControls(){const b=$('#camera-toggle');if(b)b.onclick=cameraToggle;}
function renderLobby(){
 document.body.dataset.phase='lobby';
 stage.className='stage opening-stage';
 stage.innerHTML=openingMarkup({camera:camera.active,waiting:!new URLSearchParams(location.search).has('private')});
 controls.innerHTML=cameraButton()+'<button id="record-bye" class="control-button">Record my bye · mic opt-in</button><span class="control-divider"></span><button id="leave-button" class="leave-button">'+icon('phone')+'<span>Leave meeting</span></button>';attachControls();
 $('#record-bye').onclick=recordBye;
 $('#leave-button').onclick=()=>startMeeting();
 bindOpening(stage,{leave:startMeeting,camera:cameraToggle,record:recordBye,getCamera:()=>camera.active,error:setError});
 setCaption('You’ve said “alright then” three times. It’s time to go.');
 updateCameraUI();
}
function renderWave(){
 stage.className='stage wave-stage';
 stage.innerHTML='<div class="wave-self">'+mediaFrame()+'<div class="camera-name">You <span>(trying to leave)</span></div></div><div class="wave-instructions"><span class="small-tag light">ONE LAST SOCIAL OBLIGATION</span><h2>A quick wave<br>before you go?</h2><p>'+(camera.active?'Wave your open hand left and right.<br>W, Space, or shake the cursor also works.':'Shake the cursor, press W, or use the button.<br>Same meeting. Same social obligations.')+'</p><button class="primary-button" id="wave-button">'+icon('hand')+'<span>Wave goodbye</span><span class="keycap">W / SPACE</span></button><small>One wave. How complicated could it be?</small><div id="wave-sent" hidden>Perfect. Just waiting for the others…</div></div>';
 controls.innerHTML=cameraButton()+'<span class="control-divider"></span><button id="escape-button" class="control-button">I really have to go</button>';attachControls();$('#escape-button').onclick=escapeMeeting;
 $('#wave-button').onclick=()=>sendAction('wave');
 setCaption('Leaving without waving? We could never.');
 updateCameraUI();
}
function renderGrid(){
 stage.className='stage grid-stage';
 stage.innerHTML='<div class="video-grid"><article class="tile original joined" data-id="you">'+mediaFrame()+'<div class="tile-top"><span class="tile-tag">THE ORIGINAL</span><span class="muted-icon">'+icon('mic')+'</span></div><div class="tile-bottom"><span>You</span><span class="you-label">HOST</span></div></article>'+
 PARTICIPANTS.map((t,i)=>'<article class="tile waiting kind-'+t.kind+'" data-id="'+t.id+'" style="--tile-color:'+t.color+'">'+mediaFrame()+'<div class="waiting-content"><span class="inviting-dots">•••</span><span>Inviting another you</span></div><div class="tile-top"><span class="tile-tag">'+t.label+'</span><span class="muted-icon">'+icon('mic')+'</span></div><div class="tile-bubble"></div><div class="tile-bottom"><span>'+t.name+'</span><span class="tile-reaction">'+icon('hand')+'</span></div></article>').join('')+'</div><div class="countdown-banner" id="countdown-banner" hidden><div><span class="spinner"></span><strong>Everyone said goodbye. Leaving in <span id="exit-seconds">3</span>…</strong></div><span>Surely.</span></div>';
 controls.innerHTML='<div class="meeting-pulse"><i></i><span id="farewell-counter">Collecting goodbyes · 0 / 11</span></div>';setCaption('Oh. Everyone wants to say goodbye.');
 updateGrid();updateCameraUI();
}
function updateGrid(){
 if(!state)return;
 for(const t of PARTICIPANTS){
  const el=stage.querySelector('[data-id="'+t.id+'"]');if(!el)continue;
  const visible=state.tiles.includes(t.id);
  el.classList.toggle('joined',visible);el.classList.toggle('waiting',!visible);
  if(visible&&!joined.has(t.id)){joined.add(t.id);sound.play('join');}
  const active=state.activeSpeakers?.includes(t.id);el.classList.toggle('speaking',active);
  el.querySelector('.tile-bubble').textContent=active?t.line:'';
 }
 const counter=$('#farewell-counter');if(counter)counter.textContent='Collecting goodbyes · '+state.replies.length+' / 11';
 if(state.speaking?.id!==lastSpeaking){
  lastSpeaking=state.speaking?.id;
  if(state.speaking)setCaption(state.speaking.line==='…'?'You are on mute. Yes, still.':state.speaking.line);
 }
 if(phase==='countdown'){$('#countdown-banner').hidden=false;setCaption('We did it. Nobody say anything else.');}
}
function renderSpotlight(){
 stage.className='stage spotlight-stage';sound.play('interrupt');
 stage.innerHTML='<div class="spotlight-self">'+mediaFrame()+'<div class="camera-name">You <span>(apparently have something to add)</span></div><div class="raised-hand">'+icon('hand')+'</div><div class="attention-label"><span></span> ALL EYES ON YOU</div></div><div class="spotlight-message"><span class="small-tag light">EXIT CANCELLED · HAND RAISED</span><h2>You raised<br>your hand.<br><em>Go ahead.</em></h2><p>Your goodbye wave has been interpreted<br>as an enthusiastic request to speak.</p><button class="primary-button" id="decline-button"><span>I have nothing to add</span>'+icon('arrow')+'</button><small>'+(camera.active?'Lower your hand, or press Space.':'Or press Space. We’ll handle the awkwardness.')+'</small></div><div class="mini-audience">'+PARTICIPANTS.slice(0,5).map(t=>'<div class="mini-tile">'+mediaFrame()+'<span>'+t.name+'</span></div>').join('')+'<span class="more-audience">+6<br><small>waiting</small></span></div>';
 controls.innerHTML='<div class="meeting-pulse alert"><i></i><span>You have the floor. We’re all listening.</span></div>';
 $('#decline-button').onclick=()=>sendAction('decline');
 setCaption('Actually… one quick thing.');updateCameraUI();
}
function renderLeaving(){
 stage.classList.add('leaving-stage');
 const b=$('#decline-button');if(b){b.disabled=true;b.textContent='Absolutely nothing. Got it.';}
 controls.innerHTML='<div class="meeting-pulse"><i></i><span>Leaving. For real this time.</span></div>';setCaption(state?.caption||'Okay. Bye. Bye. Bye.');
}
function renderComplete(){
 camera.stop();document.body.classList.remove('camera-active');sound.play('exit');
 stage.className='stage complete-stage';
 const elapsed=Math.max(1,Math.round(((state.finishedAt||Date.now())-state.createdAt)/1000));
 stage.innerHTML='<div class="exit-proof">'+icon('check')+'<span>YOU LEFT THE MEETING</span></div><h2>This meeting<br>could have been<br><em>an event.</em></h2><code>meeting/left</code><div class="receipt-stats"><div><strong>'+elapsed+'s</strong><span>to say goodbye</span></div><div><strong>'+state.tiles.length+'</strong><span>other versions of you</span></div><div><strong>'+state.exitCount+'</strong><span>successful exit</span></div></div><div class="completion-actions"><button class="primary-button" id="again-button">One more quick sync? '+icon('arrow')+'</button><button class="text-light" id="download-receipt" disabled>Keep the meeting minutes ↓</button><button class="text-light" id="download-photo">Download photo strip ↓</button></div><p id="notes-status" class="notes-status">Notetaker is finishing…</p><div class="follow-up"><strong>Great meeting. I’ve scheduled a follow-up.</strong><button id="download-calendar">Download the recurring event (.ics) ↓</button><small>Weekly, Monday at 9 AM · only added if you import it.</small></div><p id="scorer-status" class="scorer-status"></p><div id="phone-cameo" class="phone-cameo" aria-live="polite"></div>';
 controls.innerHTML='<span class="meeting-ended-label">ALL ACTION ITEMS: LEAVE. ✓</span>';
 $('#again-button').onclick=restart;$('#download-receipt').onclick=downloadReceipt;
 $('#download-photo').onclick=()=>extras.download('photo');$('#download-calendar').onclick=()=>extras.download('calendar');
 setCaption('This meeting could have been an event.');
 $('#participant-count').textContent='0 participants';$('#mode-label').textContent='CALL ENDED · CAMERA RELEASED';
}

function renderExpired(){
 camera.stop();stage.className='stage complete-stage';stage.innerHTML='<span class="eyebrow">THE QUICK SYNC WAS NOT QUICK</span><h2>Everyone went<br>to lunch.</h2><p>This meeting timed out. Your camera is off.</p><button id="again-button" class="primary-button">Start a fresh call '+icon('arrow')+'</button>';controls.innerHTML='';$('#again-button').onclick=restart;setCaption('Some goodbyes take too long.');sessionStorage.removeItem('long-goodbye-session');
}
function renderHost(){
 stage.className='stage wave-stage';
 stage.innerHTML='<div class="wave-self sam-host"><canvas data-sam width="640" height="400" aria-label="Sam · Eel Slap host reaction"></canvas><div class="camera-name">Sam <span>(Eel Slap reaction)</span></div></div><div class="wave-instructions"><span class="small-tag light">HOST ACKNOWLEDGEMENT PENDING</span><h2>One second.<br>Sam is wrapping up.</h2><p>Ask to leave, or let the host find the agenda.<br>Nothing can possibly go wrong.</p><button class="primary-button" id="host-button">Can I go now? '+icon('arrow')+'</button></div>';
 controls.innerHTML=cameraButton();attachControls();$('#host-button').onclick=()=>sendAction('host');updateCameraUI();
 setCaption('A quick acknowledgement before the quick goodbye.');
}
function renderAlone(){
 camera.stop();document.body.classList.remove('camera-active');stage.className='stage complete-stage';
 stage.innerHTML='<span class="eyebrow">WAIT FOR EVENT · TIMED OUT</span><h2>Everyone left.<br>You’re the last<br>one here. <em>Again.</em></h2><p>No wave arrived. Eleven independent copies finished leaving without you.</p><button class="primary-button" id="again-button">Try saying goodbye this time '+icon('arrow')+'</button>';
 controls.innerHTML='<span class="meeting-ended-label">1 PARTICIPANT · STILL YOU</span>';$('#again-button').onclick=restart;setCaption("Everyone left. You're the last one here. Again.");
}
async function applyState(s){
 if(state?.id===s.id&&(s.revision||0)<(state.revision||0))return;
 const old=phase;state=s;phase=s.phase;await extras.observeCues(s,restore);document.body.dataset.phase=phase;camera.setPhase(phase);
 $('#participant-count').textContent=(phase==='complete'?0:phase==='alone'?1:1+s.tiles.length)+' participants';
 const labels={boot:'THE MEETING IS PREPARING TO END.',host:'WAITING FOR HOST ACKNOWLEDGEMENT.',wave:'GOODBYES ARE A TEAM SPORT.',goodbyes:'THERE ARE MORE OF YOU THAN EXPECTED.','mic-hunt':'WHO LEFT THEIR MICROPHONE ON?',wrap:'SAM IS GIVING YOU YOUR TIME BACK.',countdown:'THE END IS IN SIGHT. PROBABLY.',spotlight:'AN UNEXPECTED AGENDA ITEM.',leaving:'NO FURTHER QUESTIONS. PLEASE.',complete:'THIS MEETING HAS FINALLY ENDED.',alone:'THE MEETING LEFT WITHOUT YOU.',expired:'MEETING ADJOURNED.'};
 $('#meeting-status').textContent=labels[phase]||labels.boot;
 const gridPhases=['goodbyes','mic-hunt','wrap','countdown'];
 if(old!==phase||restore){
  restore=false;
  if(phase==='host')renderHost();
  else if(phase==='wave')renderWave();
  else if(gridPhases.includes(phase)){
   if(!gridPhases.includes(old)||!$('#farewell-counter')||phase==='wrap')renderGrid();
   if(phase==='mic-hunt'){
    stage.insertAdjacentHTML('afterbegin','<div class="hunt-banner"><div><strong>We can leave once everyone is quiet.</strong><p id="hunt-hint"></p></div><div class="hunt-signal"><div id="hunt-waveform" class="hunt-waveform" style="--signal:0.1"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><span id="signal-label">Find the open mic</span></div></div>');
   }
   if(phase==='wrap')stage.insertAdjacentHTML('afterbegin','<div class="hunt-banner"><strong>“…bye.” Okay. Sam is giving you your time back.</strong><span>Fast-forward is available.</span></div>');
  }
  else if(phase==='spotlight')renderSpotlight();
  else if(phase==='leaving')renderLeaving();
  else if(phase==='complete')renderComplete();
  else if(phase==='alone')renderAlone();
  else if(phase==='expired')renderExpired();
 }
 if(gridPhases.includes(phase))updateGrid();
 if(phase==='mic-hunt')setCaption(s.mic.quiet?'Silence. For a moment.':s.mic.muted?'Waiting for quiet…':'Someone is eating lunch. It might be you.');
 if(phase==='wrap')setCaption(s.mic.tail?.line||'We’ll give you your time back.');
 extras.update(s);updateDetails();
 sound.sync(s);if(sound.hold)setCaption('Your exit is important to us.');
}
async function api(path,body){
 const res=await fetch(path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(session?{'X-Meeting-Token':session.token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const json=await res.json();if(!res.ok)throw Error(json.error||'The meeting server did not respond.');return json;
}
async function startMeeting(options={}){
 if(busy)return;busy=true;setError('');
 $('#workflow-dialog').close();
 $('#leave-button').disabled=true;$('#leave-button span').textContent='Attempting to leave…';
 try{
  await sound.enable();soundUI();
  if(!camera.active)await camera.portrait.edit();
  session=await api('/api/meetings',{autoplay:options.autoplay===true,fast:options.fast===true});sessionStorage.setItem('long-goodbye-session',JSON.stringify(session));
  phase='boot';document.body.dataset.phase=phase;setCaption('Asking the meeting secretary if we can leave…');
  connectPrivate();
 }catch(e){setError(e.message);phase='lobby';renderLobby();}
 finally{busy=false;}
}
function connectPrivate(){
 privateLive?.stop();privateLive=new Live({token:()=>api('/api/meetings/'+session.id+'/subscription',{}),snapshot:async()=>applyState(await api('/api/meetings/'+session.id)),message:m=>applyState(m.data),status:t=>{$('#connection').textContent=t;}});privateLive.start();
 clearInterval(heartbeatTimer);heartbeatTimer=setInterval(()=>extras.heartbeat(),20000);
}
async function sendAction(action,payload={}){
 if(room.active){await room.action(action,payload);return;}
 if(!session)return;
 if(action==='wave'&&phase!=='wave'||action==='decline'&&phase!=='spotlight')return;
 try{
  if(action==='wave')camera.capture();
  await api('/api/meetings/'+session.id+'/action',{action,...payload,requestId:crypto.randomUUID()});
  if(action==='wave'&&$('#wave-sent'))$('#wave-sent').hidden=false;
 }catch(e){setError(e.message);}
}
function escapeMeeting(){sendAction('escape');}
function restart(){
 privateLive?.stop();clearInterval(heartbeatTimer);clearTimeout(pollTimer);camera.stop();sound.release();extras.reset();session=null;state=null;phase='lobby';busy=false;joined=new Set();lastSpeaking=null;
 sessionStorage.removeItem('long-goodbye-session');$('#meeting-status').textContent='MEETING IN PROGRESS. TECHNICALLY.';
 $('#participant-count').textContent='1 participant';setError('');renderLobby();updateDetails();extras.update(null);
}
function downloadReceipt(){extras.download('minutes');}
function updateDetails(){
 const rows=state?.trace||[],seen=new Set([...(room.active?room.state?.primitives||[]:[]),...rows.flatMap(t=>t.primitives)]);
 $('#primitive-list').innerHTML=PRIMITIVES.map(([name,desc],i)=>'<div class="primitive '+(seen.has(i+1)?'used':'')+'"><span class="primitive-number">'+String(i+1).padStart(2,'0')+'</span><div><strong>'+name+'</strong><p>'+desc+'</p></div><span class="primitive-check">'+(seen.has(i+1)?'✓':'—')+'</span></div>').join('');
 $('#trace-count').textContent=rows.length+' operations';
 $('#trace-list').innerHTML=rows.length?rows.slice().reverse().map(t=>'<article class="trace-item"><time>'+new Date(t.at).toLocaleTimeString()+'</time><p>'+esc(t.message)+'</p>'+(t.runId?extras.runLink(t.runId):'')+'</article>').join(''):'<p class="empty-trace">Try leaving the meeting. Actual operations will appear here.</p>';
}
$('#open-workflow').onclick=$('#info-toggle').onclick=()=>{updateDetails();$('#workflow-dialog').showModal();};
$('#info-toggle').innerHTML=icon('info');$('#sound-toggle').innerHTML=icon('volume');
$('#close-workflow').onclick=()=>$('#workflow-dialog').close();

$('#workflow-dialog').onclick=e=>{if(e.target===$('#workflow-dialog'))$('#workflow-dialog').close();};
function soundUI(){const b=$('#sound-toggle');b.classList.toggle('enabled',sound.enabled);b.setAttribute('aria-label',sound.enabled?'Mute sound':'Turn sound on');b.setAttribute('aria-pressed',String(sound.enabled));b.title=sound.enabled?'Mute sound':'Turn sound on';}
$('#sound-toggle').onclick=async()=>{await sound.toggle();soundUI();};
async function recordBye(){try{setError('Say “bye”. Recording locally for up to 3 seconds.',false);await sound.recordBye();setError('Your bye is ready. Audio stays in this browser.',false);soundUI();}catch{setError('Microphone unavailable. Recorded team voices will be used when available.',false);}}
document.querySelector('#record-voice').onclick=recordBye;
let cursorSamples=[],lastCursorWave=0;
document.addEventListener('pointermove',e=>{
 camera.portrait.point(e.clientX/innerWidth,e.clientY/innerHeight);
 if(phase!=='wave')return;
 const now=performance.now();cursorSamples.push({x:e.clientX,t:now});cursorSamples=cursorSamples.filter(p=>p.t>now-1000);
 let turns=0,last=0;
 for(let i=1;i<cursorSamples.length;i++){const dx=cursorSamples[i].x-cursorSamples[i-1].x;if(Math.abs(dx)<8)continue;const sign=Math.sign(dx);if(last&&sign!==last)turns++;last=sign;}
 if(turns>=3&&now-lastCursorWave>1400){lastCursorWave=now;cursorSamples=[];sendAction('wave');}
});
document.addEventListener('keydown',e=>{
 if(e.repeat||document.querySelector('dialog[open]')||['INPUT','TEXTAREA'].includes(document.activeElement?.tagName))return;
 const key=e.key.toLowerCase();
 if(key==='w'&&phase==='wave'){e.preventDefault();sendAction('wave');}
 if(key==='h'&&phase==='countdown'){e.preventDefault();sendAction('raise');}
 if(key==='m'&&phase==='mic-hunt'){
  const tile=document.activeElement?.closest('[data-id]');if(tile){e.preventDefault();sendAction('mute',{tileId:tile.dataset.id});}
 }
 if(e.code==='Space'&&document.activeElement?.tagName!=='BUTTON'&&['wave','spotlight','host'].includes(phase)){
  e.preventDefault();sendAction(phase==='wave'?'wave':phase==='host'?'host':'decline');
 }
});
function animate(){
 if(room.active)room.animate();
 else stage.querySelectorAll('.media-frame canvas').forEach((c,i)=>{
  const tile=c.closest('[data-id]'),id=tile?.dataset.id||'you';
  camera.draw(c,i,id==='you',state?.tileStates?.[id],id);
 });
 if(!room.active)stage.querySelectorAll('[data-sam]').forEach(c=>sam.draw(c,state?.samFrame||0,state?.samAt||0));
 // Interpolate a server-issued wave visually. Only the next server state stops it.
 stage.querySelectorAll('.tile[data-action="wave"] .tile-reaction svg').forEach(el=>{
  const id=el.closest('[data-id]').dataset.id,t=state?.tileStates?.[id];if(t)el.style.transform='rotate('+Math.sin((Date.now()-t.actionAt)/140)*20+'deg)';
 });
 if(phase==='countdown'&&$('#exit-seconds'))$('#exit-seconds').textContent=Math.max(1,Math.ceil(((state.exitDeadline||Date.now()+3000)-Date.now())/1000));
 const elapsed=state?Math.floor((Date.now()-state.createdAt)/1000):0;$('#meeting-time').textContent=String(57+Math.floor((3+elapsed)/60)).padStart(2,'0')+':'+String((3+elapsed)%60).padStart(2,'0');
 requestAnimationFrame(animate);
}
renderLobby();updateDetails();extras.mount();extras.update(null);extras.stats();animate();
if(new URLSearchParams(location.search).has('private')){
 try{const saved=JSON.parse(sessionStorage.getItem('long-goodbye-session'));if(saved?.id&&saved?.token){session=saved;restore=true;connectPrivate();}}catch{sessionStorage.removeItem('long-goodbye-session');}
}else try{await room.join();}catch(e){setError(e.message);}
try{const status=await api('/api/status');$('#connection').innerHTML='<i class="status-dot"></i>Real Inngest workflow';extras.config=status;$('#workflow-mode').textContent=status.mode==='inngest-dev'?'Inngest Dev Server · local execution':'Inngest Cloud · live execution';$('#dev-console').hidden=status.mode!=='inngest-dev';}catch{$('#connection').textContent='Meeting server unavailable';}
window.addEventListener('pagehide',()=>{camera.stop();sound.release();privateLive?.stop();room.stop();clearInterval(heartbeatTimer);});
