import { PARTICIPANTS, PRIMITIVES } from '/shared.js';
import { Camera, Sound } from './media.js';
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
let state=null,session=null,phase='lobby',busy=false,lastSpeaking=null,joined=new Set(),pollTimer=null,restore=false,chaos=false;
const sound=new Sound();
const camera=new Camera($('#camera-source'),action=>sendAction(action),msg=>{setError(msg,false);updateCameraUI();});
const mediaFrame=(extra='')=>'<div class="media-frame '+extra+'"><img class="guest-image" src="/guest.jpg" alt="Stock portrait used as the camera-off stand-in"><canvas width="640" height="400" aria-label="Your local camera"></canvas><div class="media-shade"></div></div>';

function setError(message,isError=true){const e=$('#error');e.hidden=!message;e.textContent=message;e.classList.toggle('notice',!isError);}
function setCaption(text){caption.textContent=text;}
function updateCameraUI(){
 document.body.classList.toggle('camera-active',camera.active);
 $('#mode-label').textContent=camera.active?'CAMERA ON · VIDEO STAYS ON YOUR DEVICE':'STAND-IN MODE · STILL PORTRAIT';
 const b=$('#camera-toggle');if(b){b.innerHTML=icon('camera')+'<span>'+(camera.active?'Camera on':'Use my camera')+'</span>';b.setAttribute('aria-pressed',String(camera.active));}
}
async function cameraToggle(){
 const b=$('#camera-toggle');if(b)b.disabled=true;
 if(camera.active)camera.stop();else await camera.start();
 updateCameraUI();if(b)b.disabled=false;
}
function cameraButton(){return '<button id="camera-toggle" class="control-button" aria-pressed="'+camera.active+'">'+icon('camera')+'<span>'+(camera.active?'Camera on':'Use my camera')+'</span></button>';}
function attachControls(){const b=$('#camera-toggle');if(b)b.onclick=cameraToggle;}
function renderLobby(){
 document.body.dataset.phase='lobby';
 stage.className='stage lobby';
 stage.innerHTML='<div class="intro"><div class="small-tag"><span></span>THE MEETING IS OVER</div><h1>Leaving is<br>the hard part<span>.</span></h1><p>One meeting. Twelve versions of you.<br>Just try to say goodbye.</p><div class="intro-note"><span class="tiny-arrow">↳</span> A 30-second lesson in social obligations.</div></div><div class="lobby-camera">'+mediaFrame()+'<div class="camera-name"><i class="speaking-dot"></i>You <span>(still here)</span></div><span class="host-badge">HOST. UNFORTUNATELY.</span><div class="wave-sticker">'+icon('hand')+'<span>bye?<span></div></div>';
 controls.innerHTML=cameraButton()+'<span class="control-divider"></span><button id="leave-button" class="leave-button">'+icon('phone')+'<span>Leave meeting</span></button>';attachControls();
 $('#leave-button').onclick=startMeeting;
 setCaption('You’ve said “alright then” three times. It’s time to go.');
 updateCameraUI();
}
function renderWave(){
 stage.className='stage wave-stage';
 stage.innerHTML='<div class="wave-self">'+mediaFrame()+'<div class="camera-name">You <span>(trying to leave)</span></div></div><div class="wave-instructions"><span class="small-tag light">ONE LAST SOCIAL OBLIGATION</span><h2>A quick wave<br>before you go?</h2><p>'+(camera.active?'Wave your open hand left and right.<br>Your copies are very particular about manners.':'Your camera is off. That’s okay.<br>We’ve hired a stand-in with excellent manners.')+'</p><button class="primary-button" id="wave-button">'+icon('hand')+'<span>Wave goodbye</span><span class="keycap">SPACE</span></button><small>One wave. How complicated could it be?</small><div id="wave-sent" hidden>Perfect. Just waiting for the others…</div></div>';
 controls.innerHTML=cameraButton()+'<span class="control-divider"></span><button id="escape-button" class="control-button">I really have to go</button>';attachControls();$('#escape-button').onclick=escapeMeeting;
 $('#wave-button').onclick=()=>sendAction('wave');
 setCaption('Leaving without waving? We could never.');
 updateCameraUI();
}
function renderGrid(){
 stage.className='stage grid-stage';
 stage.innerHTML='<div class="video-grid"><article class="tile original joined" data-id="you">'+mediaFrame()+'<div class="tile-top"><span class="tile-tag">THE ORIGINAL</span><span class="muted-icon">'+icon('mic')+'</span></div><div class="tile-bottom"><span>You</span><span class="you-label">HOST</span></div></article>'+
 PARTICIPANTS.map((t,i)=>'<article class="tile waiting kind-'+t.kind+'" data-id="'+t.id+'" style="--tile-color:'+t.color+';--tile-delay:'+i*.09+'s">'+mediaFrame()+'<div class="waiting-content"><span class="inviting-dots">•••</span><span>Inviting another you</span></div><div class="tile-top"><span class="tile-tag">'+t.label+'</span><span class="muted-icon">'+icon('mic')+'</span></div><div class="tile-bubble"></div><div class="tile-bottom"><span>'+t.name+'</span><span class="tile-reaction">'+icon('hand')+'</span></div></article>').join('')+'</div><div class="countdown-banner" id="countdown-banner" hidden><div><span class="spinner"></span><strong>Everyone said goodbye. Leaving in <span id="exit-seconds">3</span>…</strong></div><span>Surely.</span></div>';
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
  const active=state.speaking?.id===t.id;el.classList.toggle('speaking',active);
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
 stage.innerHTML='<div class="exit-proof">'+icon('check')+'<span>YOU LEFT THE MEETING</span></div><h2>This meeting<br>could have been<br><em>an event.</em></h2><code>meeting/left</code><div class="receipt-stats"><div><strong>'+elapsed+'s</strong><span>to say goodbye</span></div><div><strong>'+state.tiles.length+'</strong><span>other versions of you</span></div><div><strong>'+state.exitCount+'</strong><span>successful exit</span></div></div><div class="completion-actions"><button class="primary-button" id="again-button">One more quick sync? '+icon('arrow')+'</button><button class="text-light" id="download-receipt">Keep the meeting minutes ↓</button></div><div class="rating" id="rating">'+(state.forced?'You used the emergency exit. Socially brave.':state.rating!==null?'Your vote is in. Thanks for the feedback.':'<span>Would you put this goodbye on air?</span><button data-rating="1">Absolutely</button><button data-rating="0">Needs another meeting</button>')+'</div>';
 controls.innerHTML='<span class="meeting-ended-label">ALL ACTION ITEMS: LEAVE. ✓</span>';
 $('#again-button').onclick=restart;$('#download-receipt').onclick=downloadReceipt;
 stage.querySelectorAll('[data-rating]').forEach(b=>b.onclick=()=>sendAction('rate',Number(b.dataset.rating)));
 setCaption(state.forced?'You skipped the social obligations. Respect.':state.caption);
 $('#participant-count').textContent='0 participants';$('#mode-label').textContent='CALL ENDED · CAMERA RELEASED';
 sessionStorage.removeItem('long-goodbye-session');
}
function renderExpired(){
 camera.stop();stage.className='stage complete-stage';stage.innerHTML='<span class="eyebrow">THE QUICK SYNC WAS NOT QUICK</span><h2>Everyone went<br>to lunch.</h2><p>This meeting timed out. Your camera is off.</p><button id="again-button" class="primary-button">Start a fresh call '+icon('arrow')+'</button>';controls.innerHTML='';$('#again-button').onclick=restart;setCaption('Some goodbyes take too long.');sessionStorage.removeItem('long-goodbye-session');
}
function applyState(s){
 const old=phase;state=s;phase=s.phase;document.body.dataset.phase=phase;camera.setPhase(phase);
 $('#participant-count').textContent=(1+s.tiles.length)+' participant'+(s.tiles.length?'s':'');
 const labels={boot:'THE MEETING IS PREPARING TO END.',wave:'GOODBYES ARE A TEAM SPORT.',goodbyes:'THERE ARE MORE OF YOU THAN EXPECTED.',countdown:'THE END IS IN SIGHT. PROBABLY.',spotlight:'AN UNEXPECTED AGENDA ITEM.',leaving:'NO FURTHER QUESTIONS. PLEASE.',complete:'THIS MEETING HAS FINALLY ENDED.',expired:'MEETING ADJOURNED.'};
 $('#meeting-status').textContent=labels[phase]||labels.boot;
 if(old!==phase||restore){
  restore=false;
  if(phase==='wave')renderWave();
  else if(['goodbyes','countdown'].includes(phase)){if(!['goodbyes','countdown'].includes(old)||!$('#farewell-counter'))renderGrid();}
  else if(phase==='spotlight')renderSpotlight();
  else if(phase==='leaving')renderLeaving();
  else if(phase==='complete')renderComplete();
  else if(phase==='expired')renderExpired();
 }
 if(['goodbyes','countdown'].includes(phase))updateGrid();
 updateDetails();
}
async function api(path,body){
 const res=await fetch(path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(session?{'X-Meeting-Token':session.token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const json=await res.json();if(!res.ok)throw Error(json.error||'The meeting server did not respond.');return json;
}
async function startMeeting(){
 if(busy)return;busy=true;setError('');
 $('#leave-button').disabled=true;$('#leave-button span').textContent='Attempting to leave…';
 try{
  session=await api('/api/meetings',{chaos});sessionStorage.setItem('long-goodbye-session',JSON.stringify(session));
  phase='boot';document.body.dataset.phase=phase;setCaption('Asking the meeting secretary if we can leave…');
  await poll();
 }catch(e){setError(e.message);phase='lobby';renderLobby();}
 finally{busy=false;}
}
async function poll(){
 clearTimeout(pollTimer);if(!session)return;
 try{const s=await api('/api/meetings/'+session.id);applyState(s);$('#connection').innerHTML='<i class="status-dot"></i>Connected · real Inngest workflow';if($('#error').textContent.startsWith('Connection lost'))setError('');}
 catch(e){setError('Connection lost. Retrying. '+e.message);}
 if(!['complete','expired'].includes(phase))pollTimer=setTimeout(poll,450);
}
async function sendAction(action,rating){
 if(!session||busy)return;
 if(action==='wave'&&phase!=='wave'||action==='decline'&&phase!=='spotlight')return;
 busy=true;
 try{
  if(action==='wave'){camera.capture();$('#wave-button').disabled=true;$('#wave-button span').textContent='Waving…';}
  if(action==='decline')$('#decline-button').disabled=true;
  await api('/api/meetings/'+session.id+'/action',{action,...(rating!==undefined?{rating}:{})});
  if(action==='wave'){$('#wave-sent').hidden=false;setCaption('Goodbye received. Not everyone is ready to let go.');}
  if(action==='rate'){state.rating=rating;$('#rating').textContent='Your vote is in. Thanks for the feedback.';}
  if(action==='escape'){await poll();}
 }catch(e){setError(e.message);if($('#wave-button'))$('#wave-button').disabled=false;if($('#decline-button'))$('#decline-button').disabled=false;}
 finally{busy=false;}
}
function escapeMeeting(){sendAction('escape');}
function restart(){clearTimeout(pollTimer);session=null;state=null;phase='lobby';busy=false;joined=new Set();lastSpeaking=null;sessionStorage.removeItem('long-goodbye-session');$('#meeting-status').textContent='MEETING IN PROGRESS. TECHNICALLY.';$('#participant-count').textContent='1 participant';setError('');renderLobby();updateDetails();}
function downloadReceipt(){
 const lines=['THE LONG GOODBYE','Minutes of a very quick sync','', 'Task: Leave a meeting','Result: '+(state.forced?'Emergency exit':'meeting/left'),'Time: '+Math.round((state.finishedAt-state.createdAt)/1000)+' seconds','Copies: '+state.tiles.length,'Successful exits: '+state.exitCount,'Sign-off: '+state.caption,'',...state.trace.map(t=>new Date(t.at).toISOString()+' | '+t.message+(t.runId?' | run '+t.runId:'')),'','This meeting could have been an event.'];
 const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain'}));const a=document.createElement('a');a.href=url;a.download='meeting-minutes.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function updateDetails(){
 const rows=state?.trace||[],seen=new Set(rows.flatMap(t=>t.primitives));
 $('#primitive-list').innerHTML=PRIMITIVES.map(([name,desc],i)=>'<div class="primitive '+(seen.has(i+1)?'used':'')+'"><span class="primitive-number">'+String(i+1).padStart(2,'0')+'</span><div><strong>'+name+'</strong><p>'+desc+'</p></div><span class="primitive-check">'+(seen.has(i+1)?'✓':'—')+'</span></div>').join('');
 $('#trace-count').textContent=rows.length+' operations';
 $('#trace-list').innerHTML=rows.length?rows.slice().reverse().map(t=>'<article class="trace-item"><time>'+new Date(t.at).toLocaleTimeString()+'</time><p>'+esc(t.message)+'</p>'+(t.runId?'<code>run '+esc(t.runId)+'</code>':'')+'</article>').join(''):'<p class="empty-trace">Try leaving the meeting. Actual operations will appear here.</p>';
}
$('#open-workflow').onclick=$('#info-toggle').onclick=()=>{updateDetails();$('#workflow-dialog').showModal();};
$('#info-toggle').innerHTML=icon('info');$('#sound-toggle').innerHTML=icon('volume');
$('#close-workflow').onclick=()=>$('#workflow-dialog').close();
$('#chaos-toggle').onchange=e=>{chaos=e.target.checked;};
$('#workflow-dialog').onclick=e=>{if(e.target===$('#workflow-dialog'))$('#workflow-dialog').close();};
$('#sound-toggle').onclick=async()=>{const enabled=await sound.toggle();$('#sound-toggle').classList.toggle('enabled',enabled);$('#sound-toggle').setAttribute('aria-label',enabled?'Turn sound off':'Turn sound on');if(enabled)sound.play();};
document.addEventListener('keydown',e=>{
 if(e.code!=='Space'||e.repeat||$('#workflow-dialog').open||['INPUT','TEXTAREA','BUTTON'].includes(document.activeElement?.tagName))return;
 if(['wave','spotlight'].includes(phase)){e.preventDefault();sendAction(phase==='wave'?'wave':'decline');}
});
function animate(){
 if(camera.active)stage.querySelectorAll('.media-frame canvas').forEach((c,i)=>camera.draw(c,i,i===0||phase==='spotlight'||phase==='lobby'||phase==='wave'));
 if(phase==='countdown'&&$('#exit-seconds'))$('#exit-seconds').textContent=Math.max(1,Math.ceil(((state.exitDeadline||Date.now()+3000)-Date.now())/1000));
 const elapsed=state?Math.floor((Date.now()-state.createdAt)/1000):0;$('#meeting-time').textContent=String(57+Math.floor((3+elapsed)/60)).padStart(2,'0')+':'+String((3+elapsed)%60).padStart(2,'0');
 requestAnimationFrame(animate);
}
renderLobby();updateDetails();animate();
try{const saved=JSON.parse(sessionStorage.getItem('long-goodbye-session'));if(saved?.id&&saved?.token){session=saved;restore=true;await poll();}}catch{sessionStorage.removeItem('long-goodbye-session');}
try{const status=await api('/api/status');$('#connection').innerHTML='<i class="status-dot"></i>Real Inngest workflow';$('#workflow-mode').textContent=status.mode==='inngest-dev'?'Inngest Dev Server · local execution':'Inngest Cloud · deployed execution';$('#dev-console').hidden=status.mode!=='inngest-dev';}catch{$('#connection').textContent='Meeting server unavailable';}
window.addEventListener('pagehide',()=>camera.stop());
