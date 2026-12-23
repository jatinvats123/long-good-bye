import { Inngest,NonRetriableError,RetryAfterError,experiment } from 'inngest';
import { scoreMiddleware,createDefer } from 'inngest/experimental';
import { setTimeout as delay } from 'node:timers/promises';
import { PARTICIPANTS,SAM_TV,TERMINAL } from '../shared.js';
import { read,change,log,transition,tileAction,counterBatch } from './store.js';
import { writeMinutes } from './notetaker.js';
import { createRoomFunctions } from './rooms-workflow.js';
import { privateChannel,teller } from './channels.js';

export const local=process.argv.includes('--dev')||process.env.INNGEST_DEV==='1';
export const inngest=new Inngest({id:'the-long-goodbye',isDev:local,checkpointing:{bufferedSteps:2,maxInterval:'1s'},middleware:[scoreMiddleware()]});
const key='event.data.meetingId',match='data.meetingId';
const copyKey="'copy:' + event.data.meetingId + ':' + event.data.tileId";
const cancel=[{event:'goodbye/abandoned',match}];
const event=(id,name,data={})=>({name:'goodbye/'+name,data:{meetingId:id,...data}});
const closed=s=>!s||TERMINAL.includes(s.phase);
const seconds=(id,n,fast=1)=>read(id)?.controls.fast?fast:n;
// A slow Cloud handoff should not lengthen every speaking turn as well.
// Each actual speaking step still holds its scheduler slot for 2–5 seconds.
const speakingSeconds=id=>{const late=Date.now()-(read(id)?.createdAt||Date.now());return seconds(id,late>=90000?2:late>=60000?3:5,late>=60000?2:3);};
// Save a change once, then show the browser the new state. Both happen in one
// durable step: a retry finds the saved change and only repeats the message.
const tell=teller(inngest);
const save=async(id,name,fn)=>{
 const s=change(id,name,fn);if(!s)return null;
 const{experiment,...safe}=s;await tell(privateChannel(id).state,safe);return s;
};
const effect=(step,id,name,fn)=>step.run(name,async()=>{
 const s=await save(id,name,fn);
 return s&&{phase:s.phase,version:s.phaseVersion,autoplay:s.controls.autoplay};
});
async function pace(step,id,name,n,fast=1){
 // This read chooses the parameters of a durable wait. The wait itself is
 // checkpointed by Inngest; reading speed does not create another job.
 const duration=seconds(id,n,fast);
 if(duration>0)await step.waitForEvent(name,{event:'goodbye/speed.changed',match,timeout:duration*1000});
}
async function openPhase(step,id,phase,extra={}){
 const now=await effect(step,id,'phase-'+phase,s=>{if(transition(s,phase))Object.assign(s,extra);});
 if(now?.autoplay)await step.sendEvent('autoplay-'+phase,event(id,'auto.phase',{phase,version:now.version}));
}
// Every input is saved before its event is sent. One that slips in between a look
// and a wait is therefore found at the next look, a few seconds later.
async function waitInput(step,id,name,field,n,fast=3){
 const look=i=>step.run(name+'-read-'+i,()=>Boolean(field.split('.').reduce((o,k)=>o?.[k],read(id))));
 for(let i=0,left=seconds(id,n,fast);left>0;i++){
  if(await look(i))return true;
  const wait=Math.min(left,i?6:3);left-=wait;
  if(await step.waitForEvent(name+'-'+i,{event:'goodbye/'+name,match,timeout:wait+'s'}))return true;
 }
 return look('last');
}
const input=inngest.createFunction({id:'record-player-input',triggers:{event:'goodbye/player.input'},retries:3},
 async({event:e,step,runId})=>{
 const id=e.data.meetingId,{action,kind,tileId,enabled}=e.data;
 const s=read(id);
 if(!s)return;
 if(action==='download'){
  if(s.phase!=='complete'||!['minutes','photo'].includes(kind))return;
  await effect(step,id,'download-'+kind,x=>{x.downloads[kind]=Date.now();log(x,[12],'Player triggered the '+kind+' download.',runId,'you');});
  await step.sendEvent('download-observed',event(id,'downloaded',{kind}));return;
 }
 if(action==='fast'){
  await effect(step,id,'fast-forward',x=>{x.controls.fast=true;log(x,[4],'Fast-forward requested. Durable waits can wake early.',runId,'you');});
  await step.sendEvent('wake-durable-waits',event(id,'speed.changed'));return;
 }
 if(action==='autoplay'){
  await effect(step,id,'autoplay-'+e.id,x=>{x.controls.autoplay=Boolean(enabled);log(x,[4],enabled?'Server autoplay enabled.':'Server autoplay paused.',runId,'you');});
  await step.sendEvent('watch-current-scene',event(id,'auto.phase',{phase:s.phase,version:s.phaseVersion}));return;
 }
 if(action==='escape'){
  await effect(step,id,'emergency-exit',x=>{if(!closed(x)){x.phase='complete';x.forced=true;x.finishedAt=Date.now();x.exitCount=1;x.endingReady=true;}});
  await step.sendEvent('stop-the-meeting',[event(id,'abandoned'),event(id,'counter',{kind:'left'})]);return;
 }
 if(closed(s))return;
 if(action==='wave'&&s.phase==='wave'){
  await effect(step,id,'wave-input-'+e.id,x=>{x.waveAt??=Date.now();});
  await step.sendEvent('raw-wave',event(id,'wave'));return;
 }
 if(action==='host'){
  await effect(step,id,'host-ack',x=>{x.hostAck=true;log(x,[4],'Sam acknowledged your request to leave.',runId,'you');});
  await step.sendEvent('host-acknowledged',event(id,'host.ack'));return;
 }
 if(action==='raise'&&s.phase==='countdown'){
  await effect(step,id,'player-raised-hand',x=>{x.raisedAt=Date.now();});
  await step.sendEvent('cancel-that-attempt',event(id,'hand.raised',{attemptId:s.exitAttempt}));return;
 }
 if(action==='decline'&&s.phase==='spotlight'){
  await effect(step,id,'player-decline',x=>{x.declineAt=Date.now();});
  await step.sendEvent('declined-the-floor',event(id,'floor.declined'));return;
 }
 if(action==='mute'&&s.phase==='mic-hunt'){
  if(tileId!=='lunch'){
   await effect(step,id,'wrong-mic-'+e.id,x=>{x.mic.hint='That copy is already quiet. Keep looking.';log(x,[8],'A quiet mic was checked. The lunch mic is still open.',runId,tileId);});return;
  }
  await effect(step,id,'muted-lunch',x=>{x.mic.muted=true;x.mic.leaking=false;x.mutedAt=Date.now();log(x,[8],'Lunch mic muted. Waiting for the room to stay quiet.',runId,'lunch');});
  await step.sendEvent('start-quiet-period',event(id,'mic.activity'));return;
 }
 if(action==='sabotage'){
  const requestId=e.id;
  await effect(step,id,'sabotage-'+requestId,x=>{x.sabotage.push({kind,at:Date.now(),runId});});
  if(kind==='connection')await step.sendEvent('bad-connection',[0,1,2,3].map(i=>event(id,'wifi.probe',{packet:requestId+'-'+i,tileId:'wifi'})));
  if(kind==='echo')await step.sendEvent('three-echoes',[0,1,2].map(i=>event(id,'echo',{echoId:requestId+'-'+i,tileId:'echo'})));
  if(kind==='crash')await step.sendEvent('crash-one-copy',event(id,'copy.crash',{requestId,tileId:tileId||'phone'}));
  if(kind==='duplicate')await step.sendEvent('duplicate-device',event(id,'reply.queued',{tileId:'frozen',duplicate:true}));
 }
});
const autoplay=inngest.createFunction({id:'watch-it-play-itself',triggers:{event:'goodbye/auto.phase'},cancelOn:cancel},
 async({event:e,step})=>{
 const id=e.data.meetingId;
 if(!read(id)?.controls.autoplay)return;
 await pace(step,id,'wait-before-auto-input',2,1);
 const action=(()=>{
  const s=read(id);if(!s?.controls.autoplay||s.phase!==e.data.phase||s.phaseVersion!==e.data.version)return null;
  return ({host:'host',wave:'wave','mic-hunt':'mute',spotlight:'decline'})[s.phase]||null;
 })();
 if(action)await step.sendEvent('perform-auto-input',{id:id+'-auto-'+e.data.version,...event(id,'player.input',{action,tileId:'lunch',source:'autoplay'})});
});
const settleWave=inngest.createFunction({id:'settle-the-wave',triggers:{event:'goodbye/wave'},cancelOn:cancel,debounce:{key,period:'1s',timeout:'3s'}},
 async({event:e,step,runId})=>{
 const id=e.data.meetingId;
 await effect(step,id,'wave-settled',s=>{s.waveSettled=true;log(s,[8],'The flurry of waves settled into one farewell.',runId,'echo');});
 await step.sendEvent('tell-the-meeting',event(id,'wave.settled'));
});
const quiet=inngest.createFunction({id:'wait-for-quiet',triggers:{event:'goodbye/mic.activity'},cancelOn:cancel,debounce:{key,period:'3s',timeout:'8s'}},
 async({event:e,step,runId})=>{
 const id=e.data.meetingId;
 if(!read(id)?.mic.muted)return;
 await effect(step,id,'quiet-period',s=>{s.mic.quiet=true;log(s,[8],'The room stayed quiet. Debounced mic activity accepted.',runId,'lunch');});
 await step.sendEvent('quiet-confirmed',event(id,'quiet'));
});
const echo=inngest.createFunction({id:'debounce-the-echo',triggers:{event:'goodbye/echo'},cancelOn:cancel,debounce:{key,period:'2s',timeout:'5s'}},
 async({event:e,step,runId})=>effect(step,e.data.meetingId,'echo-'+runId,s=>{
 s.tileStates.echo??={};s.tileStates.echo.echoAt=Date.now();
 s.echo={at:Date.now(),line:'Bye… bye… bye.',runId};log(s,[8],'Three echo requests settled into this single reply.',runId,'echo');
}));
const wifi=inngest.createFunction({id:'hotel-wifi-throttle',triggers:{event:'goodbye/wifi.probe'},cancelOn:cancel,throttle:{limit:1,period:'1s',burst:1,key}},
 async({event:e,step,runId})=>effect(step,e.data.meetingId,'packet-'+e.data.packet,s=>{
 s.wifi={packet:e.data.packet,at:Date.now(),runId};log(s,[7],'Hotel Wi-Fi delivered a queued probe. Throttle controls starts.',runId,'wifi');
 s.tileStates.wifi??={};s.tileStates.wifi.frameToken=e.data.frame??((s.tileStates.wifi.frameToken||0)+1);
 log(s,[7],'Released local Wi-Fi frame token '+s.tileStates.wifi.frameToken+'.',runId,'wifi');
}));
const unmute=inngest.createFunction({id:'find-unmute-button',triggers:{event:'goodbye/unmute.find'},retries:1},
 async({event:e,step,runId})=>{
 const {tileId,index=0}=e.data,tile=PARTICIPANTS.find(t=>t.id===tileId);
 await effect(step,e.data.meetingId,'unmute-found-'+tileId,s=>{
  tileAction(s,tileId,'unmute',runId,{clipOffsetMs:index*200,frozen:tileId==='frozen',primitives:tile.primitives});
  log(s,[1,3],'Found the unmute button. Unmute checkpoint saved for '+tileId+'.',runId,tileId);
 });
 return {button:'bottom-right',found:true};
});
const speaker=inngest.createFunction({
 id:'one-copy-speaks',triggers:{event:'goodbye/speech.requested'},cancelOn:cancel,
 // The speaking queue uses one meeting key so priority compares all copies.
 // The reply and repair functions independently share each copy's one lane.
 concurrency:{limit:3,key},
 priority:{run:"event.data.tileId == 'boss' ? 240 : event.data.tileId == 'overachiever' ? 120 : 0"},retries:2
},async({event:e,step,runId})=>{
 const id=e.data.meetingId,{tileId}=e.data,tile=PARTICIPANTS.find(t=>t.id===tileId);
 await step.run('speak-with-a-real-slot',async()=>{
  const s=await save(id,'speech-start-'+tileId,x=>{
   if(closed(x))return;
   if(tile.priority){
    x.priorityEvidence={id:tileId,queuedOrdinary:x.speakingQueue.filter(t=>t.id!==tileId&&!t.priority).length,queuedIds:x.speakingQueue.filter(t=>t.id!==tileId).map(t=>t.id),activeBefore:[...x.activeSpeakers]};
    x.priorityHistory??=[];x.priorityHistory.push(x.priorityEvidence);
   }
   x.speakingQueue=x.speakingQueue.filter(t=>t.id!==tileId);
   x.activeSpeakers.push(tileId);x.activeSpeakers=[...new Set(x.activeSpeakers)];
   x.maxSpeaking=Math.max(x.maxSpeaking,x.activeSpeakers.length);
   x.speechHistory.push({id:tileId,at:Date.now(),runId});
   tileAction(x,tileId,'bye',runId,{line:tile.line,speechEnd:Date.now()+speakingSeconds(id)*1000});
   x.speaking={id:tileId,line:tile.line,at:Date.now()};
   log(x,tile.priority?[6,10]:[6],tile.priority?'Priority '+tile.priority+': '+tile.name+' took the next available slot.':tile.name+' is speaking in one of three slots.',runId,tileId);
  });
  const started=s?.tileStates[tileId]?.actionAt||Date.now();
  // The server-side speaking step occupies real concurrency capacity. Browser
  // animation never decides when a speaker starts or finishes.
  while(!closed(read(id))&&Date.now()-started<speakingSeconds(id)*1000)await delay(200);
  change(id,'speech-end-'+tileId,x=>{x.activeSpeakers=x.activeSpeakers.filter(t=>t!==tileId);if(x.tileStates[tileId])x.tileStates[tileId].speechDone=true;});
  await inngest.send({id:id+'-speech-done-'+tileId,...event(id,'speech.done',{tileId})});
 });
 return {saidGoodbye:true};
});
const reply=inngest.createFunction({id:'one-copy-says-goodbye',triggers:{event:'goodbye/reply.queued'},cancelOn:cancel,
 concurrency:{limit:1,key:copyKey,scope:'env'},retries:3},
 async({event:e,step,runId})=>{
 const id=e.data.meetingId,{tileId,duplicate,index=0}=e.data,tile=PARTICIPANTS.find(t=>t.id===tileId);
 await step.run('check-device-identity',()=>{
  if(duplicate||!tile){
   change(id,'duplicate-rejected-'+e.id,s=>{s.duplicateRejected=true;log(s,[2],'Duplicate frozen device rejected permanently. Already here.',runId,'frozen');});
   throw new NonRetriableError('Duplicate device. One you per device, please.');
  }
 });
 if(closed(read(id)))return;
 await step.invoke('find-the-unmute-button',{function:unmute,data:{meetingId:id,tileId,index}});
 await effect(step,id,'copy-wave-'+tileId,s=>{tileAction(s,tileId,'wave',runId);log(s,[1],'Wave checkpoint saved. A retry will not repeat this wave.',runId,tileId);});
 await pace(step,id,'before-speaking',2,1);
 const ready=await step.run('queue-'+tileId,()=>change(id,'queue-'+tileId,s=>{
  if(closed(s))return;
  tileAction(s,tileId,'queued',runId);
  s.readyCopies??=[];s.readyCopies.push(tileId);
  if(!tile.urgent)s.speakingQueue.push({id:tileId,name:tile.name,priority:tile.priority,queuedAt:Date.now()});
  s.speakingQueue.sort((a,b)=>b.priority-a.priority||a.queuedAt-b.queuedAt);
  log(s,[6],'Speaking request checkpointed'+(tile.urgent?'. This copy will arrive fashionably late.':'.'),runId,tileId);
 })?.readyCopies?.length===11);
 if(ready)await step.sendEvent('release-the-speaking-queue',{id:id+'-dispatch',...event(id,'speaking.dispatch')});
 let speechDone=false;
 for(let i=0;i<3;i++){
  if(await step.run('read-speaking-result-'+i,()=>Boolean(read(id)?.tileStates[tileId]?.speechDone))){speechDone=true;break;}
  const done=await step.waitForEvent('wait-for-speaking-slot-'+i,{
   event:'goodbye/speech.done',timeout:'30s',
   if:'event.data.meetingId == async.data.meetingId && event.data.tileId == async.data.tileId'
  });
  if(done){speechDone=true;break;}
 }
 if(!speechDone)throw new RetryAfterError('The speaking queue is still finishing.','2s');
 await effect(step,id,'copy-leave-'+tileId,s=>{tileAction(s,tileId,'leave',runId);log(s,[1],'Leave checkpoint saved.',runId,tileId);});
 await step.sendEvent('acknowledge-the-goodbye',{id:id+'-ack-'+tileId,...event(id,'reply.ack',{tileId})});
});
const dispatch=inngest.createFunction({id:'release-the-speaking-queue',triggers:{event:'goodbye/speaking.dispatch'},cancelOn:cancel},
 async({event:e,step,runId})=>{
 const id=e.data.meetingId;
 // Release a real burst so priority has queued work to order even when
 // individual copy callbacks arrive slowly over a Cloud connection.
 await step.run('dispatch-and-observe-a-busy-queue',async()=>{
  // Keep this short server-side coordination in one retriable step. Stable
  // event IDs make re-sends safe. We observe an actual executing speaker
  // before admitting the urgent request; no browser clock orders the jobs.
  await inngest.send(PARTICIPANTS.filter(p=>!p.urgent).map(p=>({id:id+'-speech-'+p.id,...event(id,'speech.requested',{tileId:p.id,priority:p.priority})})));
  const started=Date.now();
  while(!closed(read(id))&&!read(id).activeSpeakers.length&&Date.now()-started<12000)await delay(100);
  if(closed(read(id)))return;
  const urgent=PARTICIPANTS.find(p=>p.urgent);
  change(id,'urgent-copy-joins-queue',s=>{
   s.speakingQueue.push({id:urgent.id,name:urgent.name,priority:urgent.priority,queuedAt:Date.now()});
   s.speakingQueue.sort((a,b)=>b.priority-a.priority||a.queuedAt-b.queuedAt);
   log(s,[10],'I know we’re over time, but… An urgent copy joined the existing queue. Current speakers keep their slots.',runId,urgent.id);
  });
  await inngest.send({id:id+'-speech-'+urgent.id,...event(id,'speech.requested',{tileId:urgent.id,priority:urgent.priority})});
 });
});
const crash=inngest.createFunction({id:'repair-a-crashed-copy',triggers:{event:'goodbye/copy.crash'},cancelOn:cancel,
 concurrency:{limit:1,key:copyKey,scope:'env'},retries:3},
 async({event:e,step,runId})=>{
 const id=e.data.meetingId,{tileId,requestId}=e.data;
 await step.run('checkpoint-before-crash',()=>({waveCount:read(id)?.tileStates[tileId]?.waveCount||0}));
 await step.run('crash-and-retry-one-step',()=>{
  let fail=false;
  change(id,'crash-once-'+requestId,s=>{
   fail=true;s.crashed??={};s.crashed[tileId]={requestId,runId};
   log(s,[1],'Copy crashed. Retrying only this step; the wave checkpoint is safe.',runId,tileId);
  });
  if(fail)throw new RetryAfterError('Scripted copy crash. Wave remains checkpointed.','1s');
  change(id,'repair-'+requestId,s=>{
   if(s.crashed?.[tileId]?.requestId===requestId)delete s.crashed[tileId];
   s.retryRecovered=true;log(s,[1],'Copy recovered without replaying its wave.',runId,tileId);
  });
 });
});
const attendance=inngest.createFunction({id:'batch-the-attendance',triggers:{event:'goodbye/reply.ack'},batchEvents:{maxSize:4,timeout:'2s',key}},
 async({events,step,runId})=>{
 const id=events[0].data.meetingId;
 const replied=await step.run('write-one-attendance-batch',async()=>(await save(id,'batch-'+runId,x=>{
  const ids=events.map(e=>e.data.tileId).filter(t=>!x.replies.includes(t));x.replies=[...new Set([...x.replies,...ids])];
  x.batchSizes.push(ids.length);log(x,[11],ids.length+' acknowledgements batched. Attendance '+x.replies.length+'/11.',runId,'last');
 }))?.replies.length);
 if(replied===11)await step.sendEvent('everyone-has-said-bye',{id:id+'-all-replied',...event(id,'all-replied')});
});
const chat=inngest.createFunction({id:'batch-the-chat',triggers:{event:'goodbye/chat'},batchEvents:{maxSize:4,timeout:'2s',key}},
 async({events,step,runId})=>effect(step,events[0].data.meetingId,'chat-'+runId,s=>{
 const messages=events.map(e=>({text:e.data.text,at:Date.now(),runId}));
 s.chat.push(...messages);s.chat=s.chat.slice(-16);log(s,[11],messages.length+' chat messages saved together.',runId,'last');
}));
const liveCounters=inngest.createFunction({id:'batch-human-counter',triggers:{event:'goodbye/counter'},batchEvents:{maxSize:5,timeout:'3s'}},
 async({events,step,runId})=>{
 await step.run('write-counter-batch',()=>counterBatch(events,runId));
 for(const id of new Set(events.map(e=>e.data.meetingId)))await effect(step,id,'counter-'+runId+'-'+id,s=>log(s,[11],'Public presence counters updated in an event batch.',runId,'last'));
});
const exitTimer=inngest.createFunction({id:'schedule-an-exit',triggers:{event:'goodbye/exit.requested'},
 cancelOn:[...cancel,{event:'goodbye/hand.raised',match:'data.attemptId'}]},
 async({event:e,step,runId})=>{
 const id=e.data.meetingId,{attemptId,final}=e.data;
 await effect(step,id,'armed-'+attemptId,s=>{
  if(closed(s))return;s.exitAttempt=attemptId;s.exitDeadline=Date.now()+seconds(id,final?4:12,final?2:7)*1000;
  if(!final)transition(s,'countdown');
  log(s,[5],'Exit attempt '+(final?'2':'1')+' armed with a real durable wait.',runId,'you');
 });
 await step.sendEvent('exit-is-armed',event(id,'exit.armed',{attemptId}));
 if(final)await pace(step,id,'final-exit-delay',4,2);
 else await step.sleep('cancellable-exit-countdown',seconds(id,12,7)*1000);
 if(!final)return {missedInterruption:true};
 await effect(step,id,'final-exit',s=>{
  if(closed(s))return;s.phase='complete';s.finishedAt=Date.now();s.exitCount=1;s.captureCues.push({id:'free',caption:'Me finally free'});
  log(s,[1,5],'You left. One final exit was committed.',runId,'you');
 });
 await step.sendEvent('confirm-the-exit',[event(id,'left'),event(id,'counter',{kind:'escaped'})]);
 return {left:true};
});
const secretary=inngest.createFunction({id:'meeting-secretary',triggers:{event:'goodbye/secretary'},retries:1},
 async({event:e,step,runId})=>{
 const notes=await step.run('write-the-minutes',()=>writeMinutes(e.data.style,e.data.facts));
 await effect(step,e.data.meetingId,'secretary',s=>log(s,[3,12],notes.source==='ai'?'AI notetaker wrote '+e.data.style+' minutes.':'Scripted notetaker fallback used. Configure GEMINI_API_KEY or OPENAI_API_KEY for AI minutes.',runId,'you'));
 return notes;
});
const downloadScorer=createDefer(inngest,{id:'score-real-download',retries:3},async({event:e,step,parents,runId})=>{
 const id=e.data.meetingId;
 let outcome=await step.run('check-early-download',()=>Object.keys(read(id)?.downloads||{}).length>0);
 if(!outcome){
  const signal=await step.waitForEvent('wait-for-a-real-download',{event:'goodbye/downloaded',match,timeout:'15m'});
  outcome=Boolean(signal)||await step.run('reconcile-fast-download',()=>Object.keys(read(id)?.downloads||{}).length>0);
 }
 const parent=parents[0];
 if(!local)await step.run('score-original-experiment',()=>inngest.score.experiment({
  name:'downloaded-minutes-or-photo',value:outcome,experiment:parent.experiment,runId:parent.runId
 }));
 await effect(step,id,'download-scored',s=>{
  s.scoring={outcome,parentRunId:parent.runId,variant:parent.experiment?.variant,runId,cloud:!local};
  log(s,[12],(local?'Local outcome measured. Cloud score requires Cloud execution.':'Cloud experiment score submitted.')+' Download='+outcome,runId,'you');
 });
});
const host=inngest.createFunction({id:'host-acknowledges-exit',triggers:{event:'goodbye/host.requested'},cancelOn:cancel},
 async({event:e,step,runId})=>{
 for(const [i,beat] of SAM_TV.entries()){
  const s=await effect(step,e.data.meetingId,'sam-tv-'+i,s=>{if(s.phase!=='host')return;s.samFrame=i;if(beat.of)log(s,[1],'Sam added to the agenda: '+beat.item.toLowerCase()+'. This is item 1 of '+beat.of+'.',runId,'you');});
  if(s?.phase!=='host')return;
  await pace(step,e.data.meetingId,'sam-tv-hold-'+i,beat.seconds,1);
 }
 await step.sendEvent('host-responds',event(e.data.meetingId,'player.input',{action:'host',source:'host'}));
});
const meeting=inngest.createFunction({id:'leave-one-meeting',triggers:{event:'goodbye/started'},cancelOn:cancel,retries:2},
 async({event:e,step,group,defer,runId})=>{
 const id=e.data.meetingId;
 await effect(step,id,'roster',s=>{log(s,[1],'Eleven-copy roster checkpointed.',runId,'you');s.captureCues.push({id:'trying',caption:'Me trying to leave'});});
 await step.sendEvent('count-this-visitor',event(id,'counter',{kind:'joined'}));
 await openPhase(step,id,'host');
 await step.sendEvent('request-host-ack',event(id,'host.requested'));
 await waitInput(step,id,'host.ack','hostAck',10,3);
 await openPhase(step,id,'wave');
 const waved=await waitInput(step,id,'wave.settled','waveSettled',18,6);
 await effect(step,id,'goodbye-roster',s=>{
  if(transition(s,'goodbyes')){s.noWave=!waved;s.captureCues.push({id:'still',caption:'Me still trying to leave'});log(s,[4,9],waved?'One wave launched eleven independent goodbye runs.':'waitForEvent timed out. The copies will leave without you.',runId,'enthusiast');}
 });
 // The boss request goes first; the scheduler decides actual execution order.
 await step.sendEvent('fan-out-the-goodbyes',PARTICIPANTS.map((p,i)=>({id:id+'-reply-'+p.id,...event(id,'reply.queued',{tileId:p.id,index:i,priority:p.priority})})));
 await step.sendEvent('test-the-frozen-device',event(id,'reply.queued',{tileId:'frozen',duplicate:true}));
 await step.sendEvent('open-hotel-wifi',Array.from({length:16},(_,i)=>event(id,'wifi.probe',{tileId:'wifi',packet:'initial-'+i,frame:i})));
 await step.sendEvent('start-the-real-echo',event(id,'echo',{tileId:'echo',echoId:'initial'}));
 await step.sendEvent('chat-burst',[
  'Thanks everyone!','Great sync.','Dropping for another call.','Can someone send the minutes?'
 ].map(text=>event(id,'chat',{text})));
 const all=await step.waitForEvent('wait-for-all-the-byes',{event:'goodbye/all-replied',match,timeout:'180s'});
 if(!all&&read(id)?.replies.length!==11)return expire(step,id,'replies');
 if(!waved){
  await effect(step,id,'everyone-left',s=>{s.phase='alone';s.finishedAt=Date.now();s.endingReady=true;log(s,[4],"Everyone left. You're the last one here. Again.",runId,'you');});
  return {alone:true};
 }
 await openPhase(step,id,'mic-hunt',{mic:{culprit:'lunch',leaking:true,muted:false,quiet:false}});
 const muted=await waitInput(step,id,'mic.activity','mutedAt',20,6);
 if(!muted)await step.sendEvent('host-mutes-lunch',event(id,'player.input',{action:'mute',tileId:'lunch',source:'host-timeout'}));
 await waitInput(step,id,'quiet','mic.quiet',6,6);
 await pace(step,id,'wait-for-delayed-bye',2,1);
 await effect(step,id,'delayed-bye',s=>{s.mic.tail={line:'…bye',at:Date.now(),runId};log(s,[8],'Silence. Then one delayed “…bye”.',runId,'lunch');});
 await openPhase(step,id,'wrap');
 const remaining=await step.run('two-minute-pacing',()=>Math.max(1,(read(id).createdAt+100000-Date.now())/1000));
 await pace(step,id,'give-you-your-time-back',remaining,1);
 const attemptId=id+'-exit-1';
 await Promise.all([
  step.waitForEvent('first-exit-ready',{event:'goodbye/exit.armed',match,timeout:'10s'}),
  step.sendEvent('try-to-leave',event(id,'exit.requested',{attemptId,final:false}))
 ]);
 const hand=await waitInput(step,id,'hand.raised','raisedAt',2,2);
 if(!hand)await step.sendEvent('mistake-the-wave-for-a-hand',event(id,'hand.raised',{attemptId}));
 await effect(step,id,'spotlight-proof',s=>{
  s.cancelled=true;s.captureCues.push({id:'floor',caption:'Me realizing I have the floor'});
  log(s,[5],'Raised-hand event cancelled only exit attempt 1.',runId,'you');
 });
 await openPhase(step,id,'spotlight');
 const declined=await waitInput(step,id,'floor.declined','declineAt',15,6);
 if(!declined)await step.sendEvent('host-wraps-up',event(id,'player.input',{action:'decline',source:'host-timeout'}));
 await openPhase(step,id,'leaving');
 await step.sendEvent('leave-for-real',event(id,'exit.requested',{attemptId:id+'-exit-2',final:true}));
 await step.waitForEvent('wait-for-the-door',{event:'goodbye/left',match,timeout:'20s'});
 if(read(id)?.phase!=='complete')return expire(step,id,'exit');
 const facts=await step.run('minutes-facts',()=>{const s=read(id);return {seconds:Math.round((s.finishedAt-s.createdAt)/1000),copies:11,successfulExits:s.exitCount,interruptions:1};});
 const choice=await group.experiment('notetaker-writing-style',{
  variants:{
   Corporate:()=>step.invoke('corporate-minutes',{function:secretary,data:{meetingId:id,style:'Corporate',facts}}),
   'Brutally Honest':()=>step.invoke('honest-minutes',{function:secretary,data:{meetingId:id,style:'Brutally Honest',facts}})
  },select:experiment.weighted({Corporate:50,'Brutally Honest':50})
 });
 await effect(step,id,'issue-minutes',s=>{
  s.notes=choice.result;s.caption='This meeting could have been an event.';
  s.experiment={variant:choice.variant,ref:choice.experimentRef,runId};
  log(s,[12],'Notetaker experiment selected '+choice.variant+'. A real download will score this run.',runId,'you');
 });
 defer('score-artifact-download',{function:downloadScorer,data:{meetingId:id},experiment:choice.experimentRef});
 await pace(step,id,'phone-cameo-delay',3,1);
 await effect(step,id,'phone-cameo',s=>{
  s.cameo={name:'You — joined from phone',line:'Sorry, what did I miss?',runId,at:Date.now()};
  s.endingReady=true;log(s,[1],'Phone cameo appeared after the successful exit. The meeting stays ended.',runId,'phone');
 });
 return {event:'meeting/left',meetingId:id};
});
const timedOut=stage=>s=>{if(!closed(s)){s.phase='expired';s.endingReady=true;log(s,[],'Meeting timed out at '+stage+'.');}};
async function expire(step,id,stage){
 await effect(step,id,'expired-'+stage,timedOut(stage));
 await step.sendEvent('remove-expired-presence',event(id,'counter',{kind:'left'}));
}
// The workflow cannot report its own death, so the open tab does it.
export async function rescue(id){
 await save(id,'expired-silent',timedOut('a silent spot'));
 await inngest.send([event(id,'abandoned'),event(id,'counter',{kind:'left'})]);
}
export const functions=[meeting,host,input,autoplay,settleWave,quiet,echo,wifi,unmute,speaker,reply,dispatch,crash,attendance,chat,liveCounters,exitTimer,secretary,downloadScorer,...createRoomFunctions(inngest,{local})];
