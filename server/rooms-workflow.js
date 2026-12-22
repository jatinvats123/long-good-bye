import { NonRetriableError,RetryAfterError,experiment } from 'inngest';
import { createDefer } from 'inngest/experimental';
import { setTimeout as delay } from 'node:timers/promises';
import { roomRead,roomChange,roomLog,requestRead,claimDevice,rejectRequest,kindName,liveMembers,recentGhosts,saveGhost } from './rooms-store.js';
import { roomChannel } from './channels.js';
import { writeMinutes } from './notetaker.js';
import { PARTICIPANTS,SAM_TV } from '../shared.js';

export function createRoomFunctions(inngest,{local}){
 // Room bursts checkpoint every completed step before proceeding.
 const define=(options,handler)=>inngest.createFunction({...options,checkpointing:true},handler);
 const key='event.data.room',roundMatch='data.roundId',cancel=[{event:'room/closed',match:roundMatch}];
 const send=(room,name,data={})=>({name:'room/'+name,data:{room,...data}});
 const publish=async(step,room,id,fn)=>{
  const delta=await step.run(id,()=>roomChange(room,id,fn));
  if(delta)await step.realtime.publish('push-'+id,roomChannel(room).state,delta);return delta;
 };
 const roundOpen=(s,r)=>s?.round?.id===r&&!['complete','lobby'].includes(s.phase);
 const admission=define({id:'room-admit-visitor',triggers:{event:'room/join'},throttle:{key,limit:4,period:'1s',burst:4},retries:2},async({event:e,step,runId})=>{
  const {room,requestId}=e.data,r=await step.run('join-request',()=>requestRead(requestId));if(!r)return;
  const accepted=await step.run('one-device-per-person',()=>{if(!claimDevice(r)){rejectRequest(requestId);return false;}return true;});
  if(!accepted){await publish(step,room,'duplicate-'+requestId,s=>roomLog(s,2,'A second tab was rejected permanently. One you per room.',runId));await step.realtime.publish('reject-duplicate',roomChannel(room).admission,{requestId,status:'rejected'});throw new NonRetriableError('A second tab of the same person cannot join this room.');}
  const admitted=await publish(step,room,'admit-'+requestId,s=>{
   // Expire disconnected visitors on each admission, without a browser clock.
   for(const[id,m]of Object.entries(s.members))if(!m.ghost&&m.seen<Date.now()-60000)delete s.members[id];
   const previous=s.members[r.person];s.members[r.person]={id:r.person,name:previous?.name||kindName(),portrait:previous?.portrait||{avatar:{shape:0,hair:0,accessory:0}},wave:previous?.wave||[],action:'waiting',seen:Date.now(),ghost:false};
   if(liveMembers(s).length===1)for(const g of recentGhosts(r.person))s.members[g.id]=g;
   else for(const[id,m]of Object.entries(s.members))if(m.ghost)delete s.members[id];
   roomLog(s,7,'Visitor admitted by the room join throttle.',runId);
  });
  await step.realtime.publish('admitted',roomChannel(room).admission,{requestId,status:'admitted',person:r.person});
  if(admitted.people===1)await step.sendEvent('room-presence-lease',send(room,'lease',{generation:requestId}));
 });
 const lease=define({id:'room-expire-disconnected-visitors',triggers:{event:'room/lease'},concurrency:{key,limit:1}},async({event:e,step,runId})=>{
  const {room}=e.data;
  for(let i=0;i<10;i++){
   await step.sleep('presence-window-'+i,'30s');
   const result=await publish(step,room,'expire-'+runId+'-'+i,s=>{for(const[id,m]of Object.entries(s.members))if(!m.ghost&&m.seen<Date.now()-60000)delete s.members[id];});
   if(!result.people)return;
  }
  await step.sendEvent('continue-presence-lease',send(room,'lease',{generation:runId}));
 });
 const action=define({id:'room-record-action',triggers:{event:'room/action'},retries:2},async({event:e,step,runId})=>{
  const {room,person,action,portrait,wave,roundId}=e.data,s=roomRead(room);if(!s?.members[person])return;
  if(action==='portrait'||action==='heartbeat'){
   await publish(step,room,e.id,x=>{const m=x.members[person];if(!m)return;m.seen=Date.now();if(action==='portrait')m.portrait=portrait;});return;
  }
  if(action==='leave'){
   const delta=await publish(step,room,'start-'+e.id,x=>{
    if(!['lobby','complete'].includes(x.phase))return;
    const people=liveMembers(x);x.round={id:e.id,leaver:person,people:people.map(m=>m.id),done:[],ready:[],waves:{},timeouts:[],attempt:0};x.phase='host';x.samFrame=0;x.startedAt=Date.now();x.notes=null;x.downloads={};x.stats.fannedOut+=people.length;
    for(const m of Object.values(x.members)){m.action='waiting';m.actionAt=Date.now();}x.copies={};x.copiesDone=null;roomLog(x,1,'Room roster checkpoint saved once.',runId);roomLog(x,9,'Goodbye fanned out to '+people.length+' real visitors.',runId);
   });
   // Only the transaction winner launches this round. Concurrent Leave clicks
   // become no-ops rather than starting competing meetings.
   if(delta.patch.round?.id===e.id)await step.sendEvent('start-room-director',send(room,'started',{roundId:e.id,person}));return;
  }
  if(action==='wave'&&s.round?.id===roundId&&s.phase==='wave'&&s.round.people.includes(person)){
   await publish(step,room,e.id,x=>{const m=x.members[person];m.wave=wave;m.seen=Date.now();m.action='wave';m.actionAt=Date.now();});
   await step.sendEvent('raw-wave',send(room,'wave',{person,roundId}));return;
  }
  if(action==='raise'&&s.round?.id===roundId&&s.phase==='countdown'){
   const attemptId=s.exitAttempt;
   await publish(step,room,'raised-'+e.id,x=>{if(x.phase!=='countdown'||x.exitAttempt!==attemptId)return;x.phase='spotlight';x.spotlight={id:person,name:x.members[person].name};x.stats.cancelled++;roomLog(x,5,x.members[person].name+' raised their hand. Go ahead.',runId);});
   await step.sendEvent('cancel-everyones-exit',[send(room,'hand.raised',{roundId,attemptId,person}),send(room,'exit.outcome',{roundId,attemptId,hand:true})]);return;
  }
  if(action==='decline'&&s.round?.id===roundId&&s.phase==='spotlight'&&s.spotlight?.id===person){await step.sendEvent('floor-declined',send(room,'declined',{roundId,person}));return;}
  if(action==='download'&&s.phase==='complete'&&s.notes&&s.round?.id===roundId){await publish(step,room,'download-'+e.id,x=>{x.downloads[person]=Date.now();x.roundDownloads??={};x.roundDownloads[roundId]=true;});await step.sendEvent('minutes-downloaded',send(room,'downloaded',{roundId}));return;}
  if(action==='ghost'&&s.phase==='complete'&&s.round?.id===roundId)await step.run('opt-in-only',()=>saveGhost(person,s.members[person].portrait,s.members[person].wave,s.members[person].name));
 });
 const wave=define({id:'room-settle-frantic-waves',triggers:{event:'room/wave'},debounce:{key:"event.data.room + ':' + event.data.person",period:'1s',timeout:'3s'}},async({event:e,step,runId})=>{
  const {room,person,roundId}=e.data;await publish(step,room,'wave-settled-'+roundId+'-'+person,s=>{if(!roundOpen(s,roundId))return;s.round.waves[person]=true;roomLog(s,8,s.members[person]?.name+' settled into one goodbye.',runId);});
  await step.sendEvent('settled',send(room,'wave.settled',{person,roundId}));
 });
 const unmute=define({id:'room-find-unmute',triggers:{event:'room/unmute'}},async({event:e,step})=>step.run('locate-unmute',()=>({person:e.data.person,found:true})));
 const personBye=define({id:'room-person-goodbye',triggers:{event:'room/person.goodbye'},cancelOn:cancel,retries:2},async({event:e,step,runId})=>{
  const {room,person,roundId}=e.data;let waved=false;
  const checks=Math.ceil(Number(process.env.ROOM_WAVE_TIMEOUT||24)/2);
  for(let i=0;i<checks;i++){
   if(await step.run('wave-check-'+i,()=>Boolean(roomRead(room)?.round?.waves[person]))){waved=true;break;}
   const signal=await step.waitForEvent('wait-for-person-wave-'+i,{event:'room/wave.settled',timeout:'2s',if:'event.data.room == async.data.room && event.data.roundId == async.data.roundId && event.data.person == async.data.person'});if(signal){waved=true;break;}
  }
  await step.invoke('unmute',{function:unmute,data:{room,person,roundId}});
  const delta=await publish(step,room,'ready-'+roundId+'-'+person,s=>{if(!roundOpen(s,roundId))return;const m=s.members[person];if(m){m.action='queued';m.actionAt=Date.now();}s.round.ready.push(person);roomLog(s,3,'Invoked unmute for '+(m?.name||'visitor')+'.',runId);if(!waved){s.round.timeouts.push(person);roomLog(s,4,'Everyone left without you · '+(m?.name||'visitor')+' did not wave.',runId);}});
  if(delta.patch.round&&delta.patch.round.ready.length===delta.patch.round.people.length)await step.sendEvent('release-room-queue',{id:roundId+'-dispatch',...send(room,'dispatch',{roundId})});
 });
 const dispatch=define({id:'room-priority-dispatch',triggers:{event:'room/dispatch'},cancelOn:cancel},async({event:e,step})=>{
  const {room,roundId}=e.data,r=await step.run('ready-room-queue',()=>roomRead(room)?.round);
  if(!r||r.id!==roundId)return;
  await Promise.all([
   step.waitForEvent('leaver-gets-first-slot',{event:'room/speaker.started',timeout:'5s',if:'event.data.roundId == async.data.roundId && async.data.person == "'+r.leaver+'"'}),
   step.sendEvent('priority-first',{id:roundId+'-speech-'+r.leaver,...send(room,'speak',{person:r.leaver,roundId,priority:100})})
  ]);
  await step.run('confirm-first-speaker',()=>{if(!roomRead(room)?.round?.speechOrder?.includes(r.leaver))throw new RetryAfterError('Waiting for the leaver’s real speaking slot.','2s');return true;});
  await step.sendEvent('admit-the-rest',r.people.filter(p=>p!==r.leaver).map(p=>({id:roundId+'-speech-'+p,...send(room,'speak',{person:p,roundId,priority:0})})));
 });
 const speaker=define({id:'room-three-speakers',triggers:{event:'room/speak'},concurrency:{key,limit:3},priority:{run:'event.data.priority'},cancelOn:cancel,retries:2},async({event:e,step,runId})=>{
  const {room,person,roundId}=e.data;
  await step.run('hold-a-real-speaking-slot',async()=>{
   const delta=roomChange(room,'speaking-'+roundId+'-'+person,s=>{if(!roundOpen(s,roundId))return;const m=s.members[person];if(m){m.action='bye';m.actionAt=Date.now();m.runId=runId;}s.round.speechOrder??=[];s.round.speechOrder.push(person);s.maxSpeaking=Math.max(s.maxSpeaking||0,Object.values(s.members).filter(m=>m.action==='bye').length);roomLog(s,6,(m?.name||'Visitor')+' is speaking in one of three room slots.',runId);if(e.data.priority)roomLog(s,10,'The person leaving took a priority speaking slot.',runId);});
   // This publish happens during the occupied step so every browser sees the
   // same actual speaker; the durable completion publish follows below.
   await inngest.realtime.publish(roomChannel(room).state,delta);
   await inngest.send({id:roundId+'-speaker-started-'+person,...send(room,'speaker.started',{roundId,person})});
   await delay(Number(process.env.ROOM_SPEECH_MS||900));
   const ended=roomChange(room,'leave-'+roundId+'-'+person,s=>{if(!roundOpen(s,roundId))return;const m=s.members[person];if(m){m.action='leave';m.actionAt=Date.now();}});
   await inngest.realtime.publish(roomChannel(room).state,ended);
  });
  await publish(step,room,'leave-'+roundId+'-'+person,s=>{if(!roundOpen(s,roundId))return;const m=s.members[person];if(m){m.action='leave';m.actionAt=Date.now();}});
  await step.sendEvent('write-bye-in-a-batch',{id:roundId+'-chat-'+person,...send(room,'bye',{person,roundId})});
 });
 // Five is the largest batch the free Inngest Cloud plan accepts. One bigger batch stops the whole app from syncing.
 const batch=define({id:'room-batch-byes',triggers:{event:'room/bye'},batchEvents:{key:"event.data.room + ':' + event.data.roundId",maxSize:5,timeout:'1s'}},async({events,step,runId})=>{
  const {room,roundId}=events[0].data;
  const delta=await publish(step,room,'batch-'+runId,s=>{if(!roundOpen(s,roundId))return;const ids=[...new Set(events.map(e=>e.data.person))].filter(id=>!s.round.done.includes(id));if(!ids.length)return;s.round.done.push(...ids);s.chat.push(...ids.map(id=>({name:s.members[id]?.name||'Kind visitor',text:'Bye!',at:Date.now()})));s.chat=s.chat.slice(-12);s.stats.batches++;roomLog(s,11,ids.length+' real bye messages written in one batch.',runId);});
  const r=delta.patch.round;if(r&&r.done.length===r.people.length)await step.sendEvent('everyone-done',send(room,'all.done',{roundId}));
 });
 const wifi=define({id:'room-hotel-wifi-frames',triggers:{event:'room/frame'},throttle:{key,limit:1,period:'1s',burst:1},cancelOn:cancel},async({event:e,step,runId})=>{
  const {room,roundId,frame}=e.data;await publish(step,room,'frame-'+roundId+'-'+frame,s=>{if(!roundOpen(s,roundId))return;s.copies.wifi={...(s.copies.wifi||{}),frameToken:frame,runId};roomLog(s,7,'Wi-Fi released frame token '+frame+'.',runId);});
 });
 const echo=define({id:'room-debounce-echo',triggers:{event:'room/echo'},debounce:{key,period:'1s',timeout:'3s'},cancelOn:cancel},async({event:e,step,runId})=>publish(step,e.data.room,'echo-'+e.data.roundId,s=>{if(!roundOpen(s,e.data.roundId))return;s.copies.echo={...(s.copies.echo||{}),echoAt:Date.now(),runId};roomLog(s,8,'Debounce released one second of bye, repeated three times.',runId);}));
 const copies=define({id:'room-local-copy-turns',triggers:{event:'room/copies'},cancelOn:cancel},async({event:e,step,runId})=>{
  const {room,roundId}=e.data;
  for(const p of PARTICIPANTS){await publish(step,room,'copy-'+roundId+'-'+p.id,s=>{if(!roundOpen(s,roundId))return;s.copies[p.id]={...(s.copies[p.id]||{}),action:'wave',actionAt:Date.now(),waveAt:Date.now(),runId};});await step.sleep('copy-turn-'+p.id,'1s');await publish(step,room,'copy-bye-'+roundId+'-'+p.id,s=>{if(!roundOpen(s,roundId))return;Object.assign(s.copies[p.id],{action:'bye',actionAt:Date.now()});});}
  // The recorded voices queue up behind the waves. Four more seconds let all ten be heard.
  await step.sleep('let-the-last-voices-finish','4s');
  await publish(step,room,'copies-done-'+roundId,s=>{if(roundOpen(s,roundId))s.copiesDone=roundId;});await step.sendEvent('copies-finished',send(room,'copies.done',{roundId}));
 });
 const timer=define({id:'room-cancellable-exit',triggers:{event:'room/exit'},cancelOn:[{event:'room/hand.raised',match:'data.attemptId'}]},async({event:e,step,runId})=>{
  const {room,roundId,attemptId}=e.data;
  await publish(step,room,'arm-'+attemptId,s=>{if(!roundOpen(s,roundId)||s.phase==='spotlight')return;s.phase='countdown';s.exitAttempt=attemptId;s.exitDeadline=Date.now()+6000;roomLog(s,5,'Everyone’s exit countdown armed.',runId);});
  await step.sleep('six-seconds-to-leave','6s');
  const result=await publish(step,room,'commit-'+attemptId,s=>{if(s.round?.id!==roundId||s.phase!=='countdown'||s.exitAttempt!==attemptId)return;s.phase='complete';s.finishedAt=Date.now();roomLog(s,1,'Everyone left in one committed room exit.',runId);});
  if(result.patch.phase==='complete')await step.sendEvent('room-left',[send(room,'left',{roundId}),send(room,'exit.outcome',{roundId,attemptId,left:true})]);
 });
 const minutes=define({id:'room-minutes',triggers:{event:'room/minutes'},retries:1},async({event:e,step})=>step.run('whole-room-minutes',()=>writeMinutes(e.data.style,e.data.facts)));
 const score=createDefer(inngest,{id:'room-score-minutes-download'},async({event:e,step,parents,runId})=>{
  const {room,roundId}=e.data;let outcome=await step.run('early-minutes-download',()=>Boolean(roomRead(room)?.roundDownloads?.[roundId]));
  if(!outcome){const signal=await step.waitForEvent('anyone-downloads-minutes',{event:'room/downloaded',match:roundMatch,timeout:'15m'});outcome=Boolean(signal)||await step.run('reconcile-download',()=>Boolean(roomRead(room)?.roundDownloads?.[roundId]));}
  const parent=parents[0];if(!local)await step.run('score-original-room-experiment',()=>inngest.score.experiment({name:'room-minutes-downloaded',value:outcome,experiment:parent.experiment,runId:parent.runId}));
  await publish(step,room,'score-'+roundId,s=>{if(s.round?.id!==roundId)return;s.scoring={outcome,cloud:!local,runId,parentRunId:parent.runId};roomLog(s,12,(local?'Local room outcome measured.':'Original room experiment scored in Cloud.')+' Download='+outcome,runId);});
 });
 const director=define({id:'room-wide-goodbye',triggers:{event:'room/started'},retries:2},async({event:e,step,group,defer,runId})=>{
  const {room,roundId}=e.data,s=await step.run('checkpoint-roster',()=>({round:roomRead(room)?.round}));
  for(const [i,beat] of SAM_TV.entries()){await publish(step,room,'sam-tv-'+roundId+'-'+i,x=>{if(x.round?.id!==roundId)return;x.samFrame=i;if(beat.of)roomLog(x,1,'Sam added to the agenda: '+beat.item.toLowerCase()+'. This is item 1 of '+beat.of+'.',runId);});await step.sleep('sam-tv-hold-'+i,beat.seconds*1000);}
  await publish(step,room,'wave-prompt-'+roundId,x=>{if(x.round?.id===roundId){x.phase='wave';roomLog(x,4,'Each visitor is waiting for their own wave.',runId);}});
  await step.sendEvent('one-goodbye-per-real-person',s.round.people.map(person=>({id:roundId+'-person-'+person,...send(room,'person.goodbye',{roundId,person,priority:person===s.round.leaver?100:0})})));
  await step.sendEvent('local-copy-performances',[
   send(room,'copies',{roundId}),...[...Array(12)].map((_,frame)=>send(room,'frame',{roundId,frame})),send(room,'echo',{roundId})
  ]);
  const done=await step.waitForEvent('wait-for-room-byes',{event:'room/all.done',match:roundMatch,timeout:'150s'});
  if(!done&&roomRead(room)?.round?.done.length!==s.round.people.length){await publish(step,room,'failed-'+roundId,x=>{if(x.round?.id===roundId){x.phase='complete';x.failure='The goodbye could not finish. Please start another meeting.';}});return;}
  const copiesFinished=await step.run('read-copy-barrier',()=>roomRead(room)?.copiesDone===roundId);
  if(!copiesFinished)await step.waitForEvent('all-local-copies-finished',{event:'room/copies.done',match:roundMatch,timeout:'25s'});
  for(let attempt=0;attempt<20;attempt++){
   const attemptId=roundId+'-exit-'+attempt;
   const result=await Promise.all([
    step.waitForEvent('hand-or-exit-'+attempt,{event:'room/exit.outcome',timeout:'20s',if:'event.data.roundId == async.data.roundId && async.data.attemptId == "'+attemptId+'"'}),
    step.sendEvent('request-exit-'+attempt,send(room,'exit',{roundId,attemptId}))
   ]);
   const current=await step.run('exit-state-'+attempt,()=>roomRead(room));if(current.phase==='complete')break;
   if(result[0]||current.phase==='spotlight'){
    await step.waitForEvent('give-person-the-floor-'+attempt,{event:'room/declined',match:roundMatch,timeout:'10s'});
    await publish(step,room,'resume-'+attemptId,x=>{if(x.round?.id===roundId){x.phase='goodbyes';x.spotlight=null;}});
   }
  }
  const facts=await step.run('room-facts',()=>{const x=roomRead(room);return{room:true,people:s.round.people.length,seconds:Math.round((x.finishedAt-x.startedAt)/1000),interruptions:x.stats.cancelled,batches:x.stats.batches};});
  const choice=await group.experiment('room-notetaker-style',{variants:{Corporate:()=>step.invoke('corporate-room-minutes',{function:minutes,data:{room,style:'Corporate',facts}}),'Brutally Honest':()=>step.invoke('honest-room-minutes',{function:minutes,data:{room,style:'Brutally Honest',facts}})},select:experiment.weighted({Corporate:50,'Brutally Honest':50})});
  await publish(step,room,'minutes-'+roundId,x=>{if(x.round?.id===roundId){x.notes=choice.result;roomLog(x,12,'Whole-room minutes experiment selected '+choice.variant+'. Waiting for anyone to download.',runId);}});defer('room-download-outcome',{function:score,data:{room,roundId},experiment:choice.experimentRef});
 });
 return[admission,lease,action,wave,unmute,personBye,dispatch,speaker,batch,wifi,echo,copies,timer,minutes,score,director];
}
