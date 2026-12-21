import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const base='http://127.0.0.1:'+(process.env.CLOUD_PORT||'3002'),normal=process.argv.includes('--normal');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const start=await fetch(base+'/api/meetings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fast:!normal,autoplay:true})});
if(!start.ok)throw Error('Cloud app could not start a meeting: '+start.status);
const s=await start.json(),headers={'X-Meeting-Token':s.token,'Content-Type':'application/json'};
async function read(){return(await fetch(base+'/api/meetings/'+s.id,{headers})).json();}
let state;
for(let i=0;i<300;i++){
 state=await read();if(state.phase==='complete'&&state.endingReady)break;
 if(state.phase==='expired')throw Error('Cloud meeting expired');
 await pause(1000);
}
assert.equal(state.phase,'complete');assert.equal(state.exitCount,1);assert.equal(state.replies.length,11);
assert.ok(state.maxSpeaking<=3);
const cutter=state.priorityHistory?.find(p=>p.id==='overachiever'&&p.queuedOrdinary>0),order=state.speechHistory.map(s=>s.id);
assert.ok(cutter,'A priority copy must enter a genuinely busy queue');
assert.ok(cutter.queuedIds.some(id=>order.indexOf(id)>order.indexOf('overachiever')),'Urgent copy must actually overtake queued work');
assert.equal(state.notes?.source,'ai','Cloud notetaker should use actual AI');
const minutes=await fetch(base+'/api/meetings/'+s.id+'/artifact?kind=minutes',{headers});
assert.equal(minutes.status,200);
await fetch(base+'/api/meetings/'+s.id+'/action',{method:'POST',headers,body:JSON.stringify({action:'download',kind:'minutes',requestId:crypto.randomUUID()})});
for(let i=0;i<90;i++){state=await read();if(state.scoring?.cloud)break;await pause(1000);}
assert.equal(state.scoring?.outcome,true);assert.equal(state.scoring?.cloud,true);
assert.equal(state.scoring.variant,state.variant);
let remoteStatus=null,cancelledExitStatus=null;
if(process.env.INNGEST_API_KEY){
 for(let attempt=0;attempt<10;attempt++){
  const response=await fetch('https://api.inngest.com/v2/runs/'+state.scoring.parentRunId,{headers:{Authorization:'Bearer '+process.env.INNGEST_API_KEY}});
  remoteStatus=response.ok?(await response.json()).data?.status:'HTTP '+response.status;
  if(remoteStatus!=='RUNNING')break;await pause(1500);
 }
 assert.equal(remoteStatus,'COMPLETED','The original Cloud run must finish successfully');
 const timer=state.trace.find(t=>t.message.startsWith('Exit attempt 1')).runId;
 const response=await fetch('https://api.inngest.com/v2/runs/'+timer,{headers:{Authorization:'Bearer '+process.env.INNGEST_API_KEY}});
 cancelledExitStatus=(await response.json()).data?.status;
 assert.equal(cancelledExitStatus,'CANCELLED','The first Cloud exit must actually be cancelled');
}
const result={ok:true,meetingId:s.id,parentRunId:state.scoring.parentRunId,scorerRunId:state.scoring.runId,variant:state.variant,
 aiProvider:state.notes.provider,aiModel:state.notes.model,cloudScoreSubmitted:true,outcome:true,remoteStatus,
 seconds:Math.round((state.finishedAt-state.createdAt)/1000),maxSpeaking:state.maxSpeaking,priorityQueueObserved:true,cancelledExitStatus};
if(normal)assert.ok(result.seconds>=105&&result.seconds<145,'Normal Cloud duration '+result.seconds);
await mkdir('test-results',{recursive:true});await writeFile('test-results/'+(normal?'cloud-normal-check.json':'cloud-check.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
