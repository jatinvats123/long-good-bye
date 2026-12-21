import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
const base='http://127.0.0.1:3001';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function request(path,session,body) {
 const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(session?{'X-Meeting-Token':session.token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {status:r.status,body:await r.json()};
}
async function get(s){return (await request('/api/meetings/'+s.id,s)).body;}
async function until(s,test,timeout=100000){
 const start=Date.now();while(Date.now()-start<timeout){const state=await get(s);if(test(state))return state;await pause(300);}throw Error('Timed out waiting for '+s.id+'; '+JSON.stringify(await get(s)));
}
const a=(await request('/api/meetings',null,{chaos:true})).body;
const b=(await request('/api/meetings',null,{})).body;
assert.ok(a.id&&b.id);
await Promise.all([until(a,s=>s.phase==='wave'),until(b,s=>s.phase==='wave')]);
assert.equal((await request('/api/meetings/'+a.id,b)).status,404);
assert.equal((await request('/api/meetings/'+a.id+'/action',a,{action:'unknown'})).status,400);
for(let i=0;i<3;i++)assert.equal((await request('/api/meetings/'+a.id+'/action',a,{action:'wave'})).status,202);
let finished=await until(a,s=>s.phase==='spotlight');
assert.equal(finished.retryRecovered,true);
assert.equal(finished.trace.filter(t=>t.message.includes('settled into')).length,1);
assert.equal((await get(b)).phase,'wave','Other meeting must stay independent');
await request('/api/meetings/'+a.id+'/action',a,{action:'decline'});
await request('/api/meetings/'+a.id+'/action',a,{action:'decline'});
finished=await until(a,s=>s.phase==='complete');
assert.equal(finished.exitCount,1);assert.equal(finished.replies.length,11);
assert.equal((await request('/api/meetings/'+a.id+'/action',a,{action:'wave'})).status,409);
await request('/api/meetings/'+a.id+'/action',a,{action:'rate',rating:0});
await request('/api/meetings/'+a.id+'/action',a,{action:'rate',rating:0});
await until(a,s=>s.trace.some(t=>t.message.startsWith('Real vote recorded')));
const timer=finished.trace.find(t=>t.message.startsWith('Exit attempt 1')).runId;
let cancellation;
for(let i=0;i<15;i++){
 const r=await fetch('http://127.0.0.1:8288/v1/runs/'+timer);cancellation=(await r.json()).data.status;
 if(cancellation==='Cancelled')break;await pause(300);
}
assert.equal(cancellation,'Cancelled','Verify cancellation from scheduler, not UI');
const oversized=await request('/api/meetings/'+a.id+'/action',a,{action:'wave',junk:'a'.repeat(10000)});
assert.equal(oversized.status,413);
await request('/api/meetings/'+b.id+'/action',b,{action:'escape'});
await pause(1000);
assert.equal((await get(b)).phase,'complete');
assert.equal((await get(b)).forced,true);
await mkdir('test-results',{recursive:true});
const summary={ok:true,retryRecovered:finished.retryRecovered,replyCount:finished.replies.length,exitCount:finished.exitCount,cancellationStatus:cancellation,independentMeetings:true,unauthorizedRead:404,oversizedAction:413};
await writeFile('test-results/api-check.json',JSON.stringify(summary,null,2));
console.log(JSON.stringify(summary));
