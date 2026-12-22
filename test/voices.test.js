import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { COPY_MEDIA,PARTICIPANTS } from '../shared.js';
import { CLIPS,MOUTH_RATE } from '../src/voice-clips.js';

// The browser loads its modules from the site root.
registerHooks({resolve:(name,context,next)=>next(name.startsWith('/')&&/^\/(src\/|shared\.js)/.test(name)?new URL('..'+name,import.meta.url).href:name,context)});
const { Voices }=await import('../src/voices.js');
const speakers=PARTICIPANTS.filter(p=>!COPY_MEDIA[p.id]?.silent).map(p=>p.id);

test('every copy that talks has a recording and matching mouth movement',async()=>{
 assert.deepEqual(Object.keys(CLIPS).sort(),[...speakers].sort());
 for(const id of speakers){
  const file=await readFile(new URL('../public/voices/'+id+'.mp3',import.meta.url)),{seconds,mouth}=CLIPS[id];
  assert.ok(Math.abs(file.length*8/96000-seconds)<.2,id+' is not the file that was measured');
  assert.ok(Math.abs(mouth.length/MOUTH_RATE-seconds)<.1,id+' moves its mouth for the wrong time');
  assert.match(mouth,/^\d+$/);assert.ok(mouth.includes('9'),id+' never opens its mouth');
 }
});

// Plays the browser queue on a pretend clock and notes who is heard when.
function show(t){
 t.mock.timers.enable({apis:['setTimeout','Date']});t.mock.method(performance,'now',()=>Date.now());
 const voices=new Voices(),heard=[],states={};let last=null;
 voices.changed=()=>{const id=voices.speaking;if(id&&id!==last)heard.push({id,at:Date.now()});last=id;};
 const goodbye=(id,phase='goodbyes')=>{states[id]={action:'bye'};voices.sync(states,phase);};
 return{voices,heard,states,goodbye,wait:ms=>{for(let i=0;i<ms;i+=20)t.mock.timers.tick(20);}};
}

test('one copy talks at a time and the old laptop is heard after everyone left',t=>{
 const {voices,heard,states,goodbye,wait}=show(t);voices.sync({},'wave');
 for(const p of PARTICIPANTS){goodbye(p.id);wait(1300);}
 voices.sync(states,'countdown');wait(12000);
 assert.ok(!heard.some(h=>h.id==='muted'),'The muted copy stays muted');
 assert.ok(!heard.some(h=>h.id==='last'),'The last joke waits for the end');
 assert.equal(new Set(heard.map(h=>h.id)).size,heard.length,'Nobody repeats a line');
 for(let i=1;i<heard.length;i++){assert.ok(heard[i].at-heard[i-1].at>=CLIPS[heard[i-1].id].next*1000-20,heard[i].id+' talks over '+heard[i-1].id);}
 assert.equal(heard.length,speakers.length-1);assert.deepEqual(heard.slice(0,2).map(h=>h.id),['phone','wifi'],'First come, first heard');
 voices.sync(states,'complete');wait(5000);assert.equal(heard.at(-1).id,'last');
});

test('all ten lines fit into the quickest shared game',t=>{
 const {voices,heard,states,wait}=show(t),turn=1100;voices.sync({},'wave');
 // The same steps as room-local-copy-turns and the six second exit, without any delay in between.
 for(const p of PARTICIPANTS){states[p.id]={action:'wave'};if(p.id==='wifi')states.echo={echoAt:1};voices.sync(states,'goodbyes',true);wait(turn);}
 wait(4000);voices.sync(states,'countdown',true);wait(6000);voices.sync(states,'complete',true);const left=Date.now();wait(6500);
 assert.deepEqual(heard.map(h=>h.id).sort(),[...speakers].sort());assert.deepEqual(heard.slice(-2).map(h=>h.id),['boss','last']);
 assert.ok(heard.at(-1).at+CLIPS.last.seconds*1000-left<6500,'The last joke ends before the twelve features appear');
});

test('a sentence that is nearly due still gets out before the last joke',t=>{
 const {voices,heard,states,goodbye,wait}=show(t);voices.sync({},'wave');goodbye('polite');goodbye('boss');goodbye('phone');
 wait(CLIPS.polite.next*1000-300);voices.sync(states,'complete');wait(6500);
 assert.deepEqual(heard.map(h=>h.id),['polite','boss','last']);assert.ok(heard[2].at-heard[1].at>=CLIPS.boss.next*1000+400);
 assert.ok(heard[2].at+CLIPS.last.seconds*1000-(heard[0].at+CLIPS.polite.next*1000-300)<6500,'It ends before the twelve features appear');
});

test('a raised hand cuts everybody off, and a refresh does not repeat old goodbyes',t=>{
 const {voices,heard,goodbye,states}=show(t);voices.sync({},'wave');goodbye('boss');
 assert.equal(voices.speaking,'boss');assert.equal(voices.bubble('boss','bye'),PARTICIPANTS.find(p=>p.id==='boss').line);assert.ok(voices.mouth('boss'));assert.equal(voices.mouth('polite'),null);
 voices.sync(states,'spotlight');assert.equal(voices.speaking,null);assert.equal(voices.mouth('boss'),null);
 const again=new Voices();again.sync({boss:{action:'bye'}},'goodbyes');assert.equal(again.speaking,null);
 again.sync({boss:{action:'bye'},polite:{action:'bye'}},'goodbyes');assert.equal(again.speaking,'polite');again.reset();assert.equal(heard.length,1);
 const queued=new Voices(),shared=new Voices(),wave={lunch:{action:'wave'}};queued.sync({},'wave');queued.sync(wave,'goodbyes');assert.equal(queued.speaking,null,'A private copy waits for its turn');
 shared.sync({},'wave');shared.sync(wave,'goodbyes',true);assert.equal(shared.speaking,'lunch');
});
