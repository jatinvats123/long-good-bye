import { PARTICIPANTS,PRIMITIVES,TERMINAL } from '/shared.js';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export class Features{
 constructor({getState,getSession,action,start,api,camera,sound,error}){
  Object.assign(this,{getState,getSession,action,start,api,camera,sound,error});
  this.photos=new Map();this.config={dashboardBase:'http://localhost:8288',mode:'inngest-dev'};this.lastTrace=0;this.lastHeartbeat=0;this.proximity=0;
  this.guest=new Image();this.guest.src='/guest.jpg';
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
  if(!id)return '<span class="run-pending">waiting for a run</span>';
  const route=this.config.mode==='inngest-dev'?'/runs?runID=':'/runs/';
  return '<a class="run-link" href="'+esc(this.config.dashboardBase.replace(/\/$/,'')+route+encodeURIComponent(id))+'" target="_blank" rel="noopener" title="Open real Inngest run '+esc(id)+'">'+esc(id.slice(-8))+' ↗</a>';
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
    ctx.save();ctx.translate(480,0);ctx.scale(-1,1);ctx.drawImage(video,0,0,480,300);ctx.restore();
   }else if(this.guest.complete&&this.guest.naturalWidth){
    const img=this.guest,scale=Math.max(480/img.width,300/img.height);
    ctx.drawImage(img,(480-img.width*scale)/2,(300-img.height*scale)/2,img.width*scale,img.height*scale);
   }else{ctx.fillStyle='#304331';ctx.fillRect(0,0,480,300);ctx.fillStyle='#def0cd';ctx.font='24px Arial';ctx.fillText('Camera-off gameplay',25,150);}
   ctx.fillStyle='#16281dcc';ctx.fillRect(0,270,480,30);ctx.fillStyle='#e0efcf';ctx.font='12px Arial';
   ctx.fillText(s.phase+' · '+Math.round((Date.now()-s.createdAt)/1000)+' seconds',12,289);
   this.photos.set(cue.id,{canvas,caption:cue.caption,camera:this.camera.active});
   try{
    const saved=[...this.photos].map(([id,p])=>({id,caption:p.caption,camera:p.camera,image:p.canvas.toDataURL?p.canvas.toDataURL('image/jpeg',.8):p.canvas.src}));
    sessionStorage.setItem('goodbye-photos-'+s.id,JSON.stringify(saved));
   }catch{}
  }
 }
 update(s){
  const active=Boolean(s)&&!TERMINAL.includes(s.phase);
  $('#fast-forward').disabled=!active||s.controls.fast;
  $('#fast-forward').textContent=s?.controls.fast?'Fast-forward on':'Fast-forward »';
  $('#watch-mode').textContent=s?.controls.autoplay?'Pause autoplay':'Watch it play itself';
  $('#watch-mode').disabled=Boolean(s)&&TERMINAL.includes(s.phase);
  document.querySelectorAll('[data-sabotage]').forEach(b=>b.disabled=!active||['boot','host','wave'].includes(s.phase));
  if(!s)return;
  const original=$('[data-id="you"]');
  if(original){
   let tech=original.querySelector('.tile-tech');if(!tech){tech=document.createElement('div');tech.className='tile-tech';original.append(tech);}
   tech.innerHTML='<span class="primitive-badge">12 · Agent Evals / director</span>'+this.runLink(s.trace.findLast(t=>t.tileId==='you')?.runId);
   original.classList.toggle('run-active',s.trace.at(-1)?.tileId==='you');
  }
  for(const p of PARTICIPANTS){
   const tile=$('[data-id="'+p.id+'"]');if(!tile)continue;
   const t=s.tileStates[p.id],rows=s.trace.filter(r=>r.tileId===p.id),latest=rows.at(-1);
   const run=latest?.runId||t?.runId;
   let tech=tile.querySelector('.tile-tech');if(!tech){tech=document.createElement('div');tech.className='tile-tech';tile.append(tech);}
   tech.innerHTML='<span class="primitive-badge">'+p.primitives.map(n=>String(n).padStart(2,'0')+' '+PRIMITIVES[n-1][0]).join(' · ')+'</span>'+this.runLink(run);
   tile.classList.toggle('run-active',s.activeSpeakers?.includes(p.id)||t?.action==='wave'||s.trace.at(-1)?.tileId===p.id);
   tile.dataset.action=t?.action||'waiting';
   if(s.crashed?.[p.id]){tile.dataset.action='crashed';tile.classList.add('copy-crashed');}else tile.classList.remove('copy-crashed');
   let action=tile.querySelector('.tile-action');if(!action){action=document.createElement('span');action.className='tile-action';tile.append(action);}
   action.textContent=s.crashed?.[p.id]?'Crashed · retrying step':t?.action||'Waiting';
   const wave=tile.querySelector('.tile-reaction');if(wave)wave.hidden=t?.action!=='wave';
   const bubble=tile.querySelector('.tile-bubble');if(bubble)bubble.textContent=t?.action==='bye'?t.line||'…':'';
   const name=tile.querySelector('.tile-tag');if(name&&s.phase==='mic-hunt'&&p.id==='lunch')name.textContent=s.mic.muted?'MIC MUTED':'SOMEONE IS EATING';
  }
  $('#speaking-queue').innerHTML=(s.activeSpeakers||[]).map(id=>'<li class="queue-active"><span>Speaking</span>'+esc(PARTICIPANTS.find(t=>t.id===id)?.name)+'</li>').join('')+
   (s.speakingQueue||[]).map(t=>'<li><span>'+(t.priority?'Priority +'+t.priority:'Queued')+'</span>'+esc(t.name)+'</li>').join('')||'<li class="empty-queue">The actual speaking queue appears here.</li>';
  $('#chat-burst').innerHTML=(s.chat||[]).slice(-4).map(t=>'<p>'+esc(t.text)+' <small>batched</small></p>').join('')||'<p>Waiting for the chat to catch up.</p>';
  const latest=s.trace.at(-1);
  $('#live-operation').innerHTML=latest?'<p>'+esc(latest.message)+'</p>'+this.runLink(latest.runId):'Waiting for a real run.';
  const seen=new Set(s.trace.flatMap(t=>t.primitives));
  $('#live-primitive-count').textContent=seen.size+' / 12 fired';
  if(s.phase==='mic-hunt')this.setupHunt(s);
  if(s.phase==='complete'){
   $('#notes-status')&&( $('#notes-status').textContent=s.forced?'You left early. Pending goodbyes were cancelled.':s.notes?((s.notes.source==='ai'?'AI':'Scripted fallback')+' · '+s.notes.style):'Notetaker is finishing…');
   $('#download-receipt')&&($('#download-receipt').disabled=!s.notes);
   $('#download-receipt')&&($('#download-receipt').hidden=Boolean(s.forced));
   if(s.cameo&&$('#phone-cameo'))$('#phone-cameo').innerHTML='<strong>'+esc(s.cameo.name)+'</strong><span>'+esc(s.cameo.line)+'</span>'+this.runLink(s.cameo.runId);
   if($('#scorer-status'))$('#scorer-status').textContent=s.forced?'The notetaker experiment was not started after this early exit.':s.scoring?
    (s.scoring.cloud?'Cloud score submitted':'Local outcome measured')+' · downloaded = '+s.scoring.outcome:
    s.notes?'Deferred scorer is waiting for a minutes or photo download.':'Notetaker experiment is preparing.';
  }
  this.sound.hunt(s.phase==='mic-hunt'&&s.mic.leaking,this.proximity);
 }
 setupHunt(s){
  for(const p of PARTICIPANTS){
   const tile=$('[data-id="'+p.id+'"]');if(!tile||tile.querySelector('.mute-copy'))continue;
   const b=document.createElement('button');b.className='mute-copy';b.textContent='Mute mic';b.setAttribute('aria-label','Mute '+p.name);b.onclick=()=>this.action('mute',{tileId:p.id});tile.append(b);
  }
  document.querySelectorAll('.mute-copy').forEach(b=>{b.disabled=Boolean(s.mic.muted);});
  const hint=$('#hunt-hint');if(hint)hint.textContent=s.mic.quiet?'Quiet confirmed. Wait for it…':s.mic.muted?'Muted. Waiting for quiet…':s.mic.hint||'Hover over tiles, or Tab between their mic buttons. M mutes the focused copy.';
 }
 point(x,y){
  const s=this.getState();if(s?.phase!=='mic-hunt'||!s.mic.leaking){this.proximity=0;return;}
  const tile=$('[data-id="'+s.mic.culprit+'"]');if(!tile)return;
  const r=tile.getBoundingClientRect(),d=Math.hypot(x-r.x-r.width/2,y-r.y-r.height/2);
  this.proximity=Math.max(.03,1-d/650);
  const signal=$('#hunt-waveform');if(signal)signal.style.setProperty('--signal',String(this.proximity));
  const meter=$('#signal-label');if(meter)meter.textContent=this.proximity>.8?'Someone is very close…':this.proximity>.45?'Getting clearer…':'Faint background noise…';
  this.sound.hunt(true,this.proximity);
 }
 async stats(){
  try{const s=await this.api('/api/stats');$('#human-counter').textContent='Humans currently stuck in this meeting: '+s.stuck+' · Escaped today: '+s.escaped;
   $('#human-counter').title='Active visitor sessions with a 90-second presence window. Escaped today is counted in UTC. Updated by Inngest batchEvents.';}
  catch{}
 }
 async heartbeat(){
  const s=this.getState();if(!s||(['complete','expired'].includes(s.phase))||Date.now()-this.lastHeartbeat<20000)return;
  this.lastHeartbeat=Date.now();await this.action('heartbeat');
 }
 async download(kind){
  try{
   if(kind==='photo'){
    const labels=['trying','still','floor','free'],canvas=document.createElement('canvas');canvas.width=1040;canvas.height=810;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#f4f3ed';ctx.fillRect(0,0,1040,810);
    ctx.fillStyle='#29362f';ctx.font='32px Georgia';ctx.fillText('The Long Goodbye',30,45);
    for(let i=0;i<4;i++){
     const x=30+(i%2)*500,y=75+Math.floor(i/2)*350,p=this.photos.get(labels[i]);
     if(p)ctx.drawImage(p.canvas,x,y,480,300);
     else{ctx.fillStyle='#344333';ctx.fillRect(x,y,480,300);ctx.fillStyle='#d5e8c0';ctx.font='16px Arial';ctx.fillText('Frame not captured',x+25,y+150);}
     ctx.fillStyle='#29362f';ctx.font='16px Arial';ctx.fillText(p?.caption||'Gameplay frame unavailable',x,y+326);
    }
    ctx.font='14px Arial';ctx.fillText('This meeting could have been an event. · '+(this.photos.get('trying')?.camera?'Local webcam frames':'Camera-off gameplay frames'),30,794);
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
 save(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();this.urls??=[];this.urls.push(url);}
 reset(){if(this.photoMeeting)sessionStorage.removeItem('goodbye-photos-'+this.photoMeeting);this.photoMeeting=null;this.photos.clear();for(const url of this.urls||[])URL.revokeObjectURL(url);this.urls=[];this.lastHeartbeat=0;this.proximity=0;this.sound.hunt(false,0);}
}
