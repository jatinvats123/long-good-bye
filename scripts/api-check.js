import assert from 'node:assert/strict';
import { writeFile,mkdir } from 'node:fs/promises';
const base=process.env.TEST_BASE||'http://127.0.0.1:3001',pause=ms=>new Promise(r=>setTimeout(r,ms));
async function request(path,s,body){
 const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(s?{'X-Meeting-Token':s.token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {status:r.status,body:await r.json()};
}
const get=async s=>(await request('/api/meetings/'+s.id,s)).body;
async function until(s,test,timeout=180000){
 const start=Date.now();while(Date.now()-start<timeout){const state=await get(s);if(test(state))return state;await pause(400);}
 throw Error('Timed out: '+JSON.stringify(await get(s)));
}
const act=(s,action,data={})=>request('/api/meetings/'+s.id+'/action',s,{action,...data,requestId:crypto.randomUUID()});
const a=(await request('/api/meetings',null,{fast:true,autoplay:true})).body;
const b=(await request('/api/meetings',null,{fast:true})).body;
assert.ok(a.id&&b.id);
await until(a,s=>s.phase==='goodbyes');
assert.equal((await request('/api/meetings/'+a.id,b)).status,404);
assert.equal((await request('/api/meetings/'+a.id+'/action',a,{action:'unknown'})).status,400);
for(const kind of ['echo','connection','crash','duplicate'])await act(a,'sabotage',{kind,tileId:'phone'});
let finished=await until(a,s=>s.phase==='complete'&&s.endingReady);
assert.equal(finished.exitCount,1);assert.equal(finished.replies.length,11);assert.equal(finished.duplicateRejected,true);assert.equal(finished.cancelled,true);
assert.ok(finished.maxSpeaking<=3);
const queueCutter=finished.priorityHistory?.find(p=>p.id==='overachiever'&&p.queuedOrdinary>0);
assert.ok(queueCutter,'Priority must affect a genuinely queued speaking turn');
const speechOrder=finished.speechHistory.map(s=>s.id);
assert.ok(queueCutter.queuedIds.some(id=>speechOrder.indexOf(id)>speechOrder.indexOf('overachiever')),'Urgent copy must actually speak before a previously queued copy');
for(const t of Object.values(finished.tileStates)){
 assert.equal(t.waveCount,1,'A retry repeated '+t.id+' wave');
 assert.deepEqual(t.history.map(x=>x.action),['unmute','wave','queued','bye','leave']);
}
await until(a,s=>s.retryRecovered&&s.echo);
const used=[...new Set(finished.trace.flatMap(t=>t.primitives))].sort((a,b)=>a-b);
assert.deepEqual(used,Array.from({length:12},(_,i)=>i+1));
await act(a,'download',{kind:'minutes'});
await until(a,s=>s.scoring?.outcome===true);
const noWave=await until(b,s=>s.phase==='alone');
assert.equal(noWave.exitCount,0);assert.equal(noWave.replies.length,11);assert.equal(noWave.noWave,true);
const timer=finished.trace.find(t=>t.message.startsWith('Exit attempt 1')).runId;
const timerResponse=await fetch((process.env.TEST_INNGEST||'http://127.0.0.1:8288')+'/v1/runs/'+timer);
assert.equal((await timerResponse.json()).data.status,'Cancelled');
const oversized=await request('/api/meetings/'+a.id+'/action',a,{action:'wave',junk:'a'.repeat(10000)});
assert.equal(oversized.status,413);
const ics=await fetch(base+'/api/meetings/'+a.id+'/artifact?kind=calendar',{headers:{'X-Meeting-Token':a.token}});
const calendar=await ics.text();assert.ok(calendar.includes('RRULE:FREQ=WEEKLY;BYDAY=MO'));assert.match(calendar,/DTSTART:\d{8}T090000/);
let normalSeconds;
if(process.argv.includes('--normal')){
 const normal=(await request('/api/meetings',null,{autoplay:true})).body;
 const n=await until(normal,s=>s.phase==='complete'&&s.endingReady,200000);
 normalSeconds=Math.round((n.finishedAt-n.createdAt)/1000);
 assert.ok(normalSeconds>=105&&normalSeconds<145,'Normal run duration '+normalSeconds);
}
const summary={ok:true,primitives:used,copyCheckpoints:11,maxSpeaking:finished.maxSpeaking,priorityOvertake:true,realCancellation:true,retryRecovered:true,noWaveEnding:true,normalSeconds};
await mkdir('test-results',{recursive:true});await writeFile('test-results/api-check.json',JSON.stringify(summary,null,2));
await writeFile('test-results/workflow-state.json',JSON.stringify(await get(a),null,2));
console.log(JSON.stringify(summary));
