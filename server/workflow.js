import { Inngest, NonRetriableError, RetryAfterError, experiment } from 'inngest';
import { scoreMiddleware } from 'inngest/experimental';
import { PARTICIPANTS } from '../shared.js';
import { read, change, log, transition } from './store.js';

export const local=process.argv.includes('--dev') || process.env.INNGEST_DEV==='1';
export const inngest=new Inngest({id:'the-long-goodbye', isDev:local, middleware:[scoreMiddleware()]});
const key='event.data.meetingId', match='data.meetingId';
const cancel=[{event:'goodbye/abandoned',match}];
const event=(meetingId,name,extra={})=>({name:'goodbye/'+name,data:{meetingId,...extra}});
const closed=s=>!s || ['complete','expired'].includes(s.phase);

const secretary=inngest.createFunction({id:'meeting-secretary',triggers:{event:'goodbye/secretary'},retries:1},
 async({event,step,runId})=>{
  await step.run('prepare-minutes',()=>change(event.data.meetingId,'secretary',s=>log(s,[3],'Secretary prepared the sign-off without restarting the meeting.',runId)));
  return {dry:'Thanks for aligning on our alignment. Bye.',awkward:'No, you hang up first. No, really. You.'};
});

const settleWave=inngest.createFunction({
 id:'settle-the-wave',triggers:{event:'goodbye/wave'},cancelOn:cancel,
 debounce:{key,period:'1s',timeout:'3s'}
},async({event:e,step,runId})=>{
 const id=e.data.meetingId;
 const s=await step.run('one-goodbye-is-enough',()=>change(id,'wave-settled',s=>{
  if(s.phase!=='wave')return;
  log(s,[8],'The flurry of waves settled into one farewell.',runId);
 }));
 if(s?.phase==='wave') await step.sendEvent('tell-the-meeting',event(id,'wave.settled'));
});

const reply=inngest.createFunction({
 id:'one-copy-says-goodbye',triggers:{event:'goodbye/reply.queued'},cancelOn:cancel,
 concurrency:{limit:1,key},throttle:{limit:3,period:'1s',burst:1,key},
 priority:{run:'event.data.urgent == true ? 120 : 0'},retries:2
},async({event:e,step,runId,attempt})=>{
 const {meetingId:id,tileId,duplicate}=e.data;
 const tile=PARTICIPANTS.find(x=>x.id===tileId);
 await step.run('check-device-identity',()=>{
  if(duplicate || !tile){
   change(id,'duplicate-rejected',s=>{s.duplicateRejected=true;log(s,[2],'A duplicate phone tried to join. Already here. Rejected permanently.',runId)});
   throw new NonRetriableError('Duplicate device. One you per device, please.');
  }
 });
 if(closed(read(id)))return;
 await step.run('join-and-speak',async()=>{
  if(tileId==='wifi' && attempt===0 && read(id)?.chaos) {
   change(id,'wifi-retrying',s=>log(s,[1],'Hotel Wi-Fi dropped. Only that copy will retry. Scripted connection incident.',runId));
   throw new RetryAfterError('Reconnecting the hotel Wi-Fi copy.','2s');
  }
  change(id,'joined-'+tileId,s=>{
   if(closed(s))return;
   if(!s.tiles.includes(tileId))s.tiles.push(tileId);
   s.speaking={id:tileId,at:Date.now(),line:tile.line};
   if(tileId==='wifi'&&s.chaos)s.retryRecovered=true;
   log(s,tile.urgent?[6,7,10]:[6,7],tile.urgent?'“One quick thing” got the next available speaking slot.':tile.name+' took a speaking turn.',runId);
  });
  // This step occupies a real speaking slot, leaving a backlog for priority.
  await new Promise(r=>setTimeout(r,620));
 });
 await step.sendEvent('acknowledge-the-goodbye',{id:id+'-ack-'+tileId,...event(id,'reply.ack',{tileId})});
});

const attendance=inngest.createFunction({
 id:'batch-the-attendance',triggers:{event:'goodbye/reply.ack'},
 batchEvents:{maxSize:4,timeout:'2s',key}
},async({events,step,runId})=>{
 const id=events[0].data.meetingId;
 const s=await step.run('write-one-attendance-batch',()=>change(id,'batch-'+runId,s=>{
  const newIds=events.map(e=>e.data.tileId).filter(x=>!s.replies.includes(x));
  s.replies=[...new Set([...s.replies,...newIds])];
  s.batchSizes.push(newIds.length);
  log(s,[11],newIds.length+' replies written together. Attendance '+s.replies.length+'/11.',runId);
 }));
 if(s?.replies.length===11)await step.sendEvent('everyone-has-said-bye',{id:id+'-all-replied',...event(id,'all-replied')});
});

const exitTimer=inngest.createFunction({
 id:'schedule-an-exit',triggers:{event:'goodbye/exit.requested'},
 cancelOn:[...cancel,{event:'goodbye/hand.raised',match:'data.attemptId'}]
},async({event:e,step,runId})=>{
 const {meetingId:id,attemptId,final}=e.data;
 await step.run('arm-this-exit',()=>change(id,'armed-'+attemptId,s=>{
  if(closed(s))return;
  s.exitAttempt=attemptId;s.exitDeadline=Date.now()+(final?1800:5500);
  if(!final)transition(s,'countdown');
  log(s,[5],'Exit attempt '+(final?'2':'1')+' is sleeping. A hand raise can cancel this attempt.',runId);
 }));
 await step.sendEvent('exit-is-armed',event(id,'exit.armed',{attemptId}));
 await step.sleep('awkward-exit-countdown',final?'2s':'6s');
 if(!final)return {missedInterruption:true};
 await step.run('leave-exactly-once',()=>change(id,'final-exit',s=>{
  if(closed(s))return;
  s.phase='complete';s.finishedAt=Date.now();s.exitCount=1;
  log(s,[1,5],'You left. One final exit was committed.',runId);
 }));
 await step.sendEvent('confirm-the-exit',event(id,'left'));
 return {left:true};
});

const meeting=inngest.createFunction({
 id:'leave-one-meeting',triggers:{event:'goodbye/started'},cancelOn:cancel,retries:2
},async({event:e,step,group,runId})=>{
 const id=e.data.meetingId;
 await step.run('reserve-eleven-copies',()=>change(id,'roster',s=>log(s,[1],'Meeting roster checkpointed. Eleven copies, even after retry.',runId)));
 const copy=await step.invoke('ask-the-meeting-secretary',{function:secretary,data:{meetingId:id}});
 const choice=await group.experiment('the-last-goodbye',{
  variants:{dry:()=>step.run('dry-signoff',()=>copy.dry),awkward:()=>step.run('awkward-signoff',()=>copy.awkward)},
  select:experiment.weighted({dry:50,awkward:50})
 });
 await step.run('open-the-farewell',()=>change(id,'open',s=>{
  if(!transition(s,'wave'))return;
  s.caption=choice.result;s.experiment={variant:choice.variant,ref:choice.experimentRef,runId};
  log(s,[4,12],'Waiting for your wave. Sign-off experiment assigned '+choice.variant+'.',runId);
 }));
 const wave=await step.waitForEvent('wait-for-one-wave',{event:'goodbye/wave.settled',match,timeout:'3m'});
 if(!wave && !read(id)?.waveAt)return expire(step,id,'wave');
 await step.run('begin-the-goodbyes',()=>change(id,'goodbyes',s=>{
  if(!transition(s,'goodbyes'))return;
  log(s,[4,9],'Your goodbye launched eleven independent replies.',runId);
 }));
 await step.sendEvent('invite-every-version',[
  ...PARTICIPANTS.map(p=>({id:id+'-reply-'+p.id,...event(id,'reply.queued',{tileId:p.id,urgent:Boolean(p.urgent)})})),
  {id:id+'-duplicate-phone',...event(id,'reply.queued',{tileId:'phone',duplicate:true,urgent:false})}
 ]);
 const replies=await step.waitForEvent('wait-for-all-the-byes',{event:'goodbye/all-replied',match,timeout:'90s'});
 if(!replies && read(id)?.replies.length!==11)return expire(step,id,'replies');
 // Register the wait while dispatching the child so an early arming event is observed.
 const attemptId=id+'-exit-1';
 await Promise.all([
  step.waitForEvent('first-exit-ready',{event:'goodbye/exit.armed',match,timeout:'10s'}),
  step.sendEvent('try-to-leave',event(id,'exit.requested',{attemptId,final:false}))
 ]);
 await step.sleep('one-last-second-of-false-hope','2s');
 await step.sendEvent('mistake-the-wave-for-a-hand',event(id,'hand.raised',{attemptId}));
 await step.run('give-you-the-floor',()=>change(id,'spotlight',s=>{
  if(!transition(s,'spotlight'))return;
  s.cancelled=true;
  log(s,[5],'Raised hand sent cancellation for exit attempt 1. The main meeting survives.',runId);
 }));
 // Persisted input reconciles a fast click that arrives before its wait is
 // registered. Short durable waits bound that recovery to two seconds.
 let declined=false;
 for(let i=0;i<90;i++){
  const saved=await step.run('read-floor-response-'+i,()=>Boolean(read(id)?.declineAt));
  if(saved){declined=true;break;}
  const response=await step.waitForEvent('nothing-to-add-'+i,{event:'goodbye/floor.declined',match,timeout:'2s'});
  if(response){declined=true;break;}
 }
 if(!declined)return expire(step,id,'floor');
 await step.run('the-second-goodbye',()=>change(id,'finally',s=>{if(transition(s,'leaving'))log(s,[4],'You declined the floor. Everyone has enough alignment now.',runId)}));
 await step.sendEvent('leave-for-real',event(id,'exit.requested',{attemptId:id+'-exit-2',final:true}));
 const left=await step.waitForEvent('wait-for-the-door',{event:'goodbye/left',match,timeout:'20s'});
 if(!left && read(id)?.phase!=='complete')return expire(step,id,'exit');
 return {event:'meeting/left',meetingId:id};
});
async function expire(step,id,stage){
 return step.run('expire-'+stage,()=>change(id,'expired-'+stage,s=>{
  if(closed(s))return;s.phase='expired';
  log(s,[],'The meeting timed out. Start a new call to try again.');
 }));
}
const rate=inngest.createFunction({id:'rate-the-last-goodbye',triggers:{event:'goodbye/rated'},retries:2},async({event:e,step,runId})=>{
 const id=e.data.meetingId;
 const receipt=await step.run('load-original-experiment',()=>read(id)?.experiment);
 if(!receipt)return;
 if(!local) await step.run('score-original-run',()=>inngest.score.experiment({name:'would-put-on-air',value:e.data.rating,experiment:receipt.ref,runId:receipt.runId}));
 await step.run('keep-the-real-vote',()=>change(id,'vote-recorded',s=>{
  s.rating=e.data.rating;
  log(s,[12],'Real vote recorded for '+receipt.variant+(local?' locally. Cloud scoring requires a Cloud run.':' in Inngest Cloud.'),runId);
 }));
});
export const functions=[meeting,secretary,settleWave,reply,attendance,exitTimer,rate];
