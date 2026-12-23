import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir,writeFile } from 'node:fs/promises';
import { subscribe } from 'inngest/realtime';
const base=process.env.TEST_BASE||'http://127.0.0.1:3001',count=Number(process.env.CLIENTS||100),code='load-'+randomUUID(),started=Date.now();
const pause=ms=>new Promise(r=>setTimeout(r,ms));let requests=0;
async function request(path,s,body){requests++;const r=await fetch(base+'/api/rooms'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(s?{'X-Person-Id':s.person,'X-Room-Token':s.token,'X-Join-Request':s.requestId}:{})},...(body?{body:JSON.stringify(body)}:{})});const value=await r.json();assert.ok(r.ok,'HTTP '+r.status+' '+JSON.stringify(value));return value;}
const join=()=>request('/join',null,{code,tab:randomUUID()});const clients=[await join()];
let pushed=0;const stream=await subscribe({...clients[0].subscription,onMessage:m=>{if(m.kind==='data')pushed++;}});let heartbeat,heartbeatErrors=[];
const snapshot=async()=>request('/'+code,clients[0]);
async function until(test,timeout=180000){const at=Date.now();let result;while(Date.now()-at<timeout){result=await snapshot();if(test(result))return result.state;await pause(500);}throw Error('Timed out at '+result?.state?.phase+' with '+result?.state?.round?.done.length+' replies');}
const act=(s,action,data={})=>request('/'+code+'/action',s,{action,requestId:randomUUID(),...data});
try{
 await until(s=>s.status==='admitted');
 // Like a page: whoever has a seat signs in every ten seconds. The first people
 // in the queue are seated long before the last ones.
 let seated=[clients[0]];heartbeat=setInterval(()=>Promise.all(seated.map(s=>act(s,'heartbeat'))).catch(e=>heartbeatErrors.push(e.message)),10000);
 for(let i=1;i<count;i+=10){const batch=await Promise.all(Array.from({length:Math.min(10,count-i)},join));clients.push(...batch);}
 await until(s=>{seated=clients.filter(c=>s.state.members[c.person]);return seated.length===count;});
 console.log(count+' clients admitted by the real room throttle.');
 await Promise.all(clients.map((s,i)=>act(s,'portrait',{portrait:{avatar:{shape:i%3,hair:(i+1)%3,accessory:(i+2)%3}}})));
 await act(clients[0],'leave');const wave=await until(s=>s.state.phase==='wave');const roundId=wave.round.id;
 await Promise.all(clients.map(s=>act(s,'wave',{roundId,wave:[[.2,.5,0],[.8,.5,300],[.2,.5,600]]})));
 const countdown=await until(s=>s.state.phase==='countdown');assert.equal(countdown.round.done.length,count);assert.ok(countdown.maxSpeaking<=3);assert.equal(countdown.round.timeouts.length,0);assert.equal(countdown.round.speechOrder[0],clients[0].person,'The person leaving must get the first real speaking slot');
 await act(clients.at(-1),'raise',{roundId});const cancelled=await until(s=>s.state.phase==='spotlight');assert.equal(cancelled.stats.cancelled,1);
 const second=(await request('/'+code,clients.at(-1))).state;assert.equal(second.spotlight.id,clients.at(-1).person);assert.equal(second.exitAttempt,cancelled.exitAttempt);
 await act(clients.at(-1),'decline',{roundId});const finished=await until(s=>s.state.phase==='complete'&&s.state.notes);
 assert.equal(finished.stats.fannedOut,count);assert.ok(finished.stats.batches>0);assert.ok(pushed>0);assert.equal(finished.round.done.length,count);assert.deepEqual(heartbeatErrors,[]);
 const evidence={ok:true,clients:count,seconds:Math.round((Date.now()-started)/1000),requests,realtimeMessages:pushed,fannedOut:finished.stats.fannedOut,batches:finished.stats.batches,maxSpeaking:finished.maxSpeaking,cancelled:finished.stats.cancelled,missingWaves:finished.round.timeouts.length,code};await mkdir('test-results',{recursive:true});await writeFile('test-results/rooms-load.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence));
}finally{clearInterval(heartbeat);stream.close();}
