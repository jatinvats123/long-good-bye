import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
process.env.DATA_DIR='./data/rooms-test-'+randomUUID();
const r=await import('../server/rooms-store.js');
test('hourly public rooms and private links have stable identities',()=>{assert.equal(r.publicCode(Date.UTC(2026,11,21,14,10)),r.publicCode(Date.UTC(2026,11,21,14,59)));assert.notEqual(r.publicCode(Date.UTC(2026,11,21,14)),r.publicCode(Date.UTC(2026,11,21,15)));});
test('only bounded numeric drawing and wave data is accepted',()=>{
 assert.equal(r.validPortrait({avatar:{shape:1,hair:2,accessory:0}}),true);assert.equal(r.validPortrait({strokes:[{color:0,points:[[0,0],[1,1]]}]}),true);
 for(const p of[{avatar:{shape:0,hair:0,accessory:0,name:'hello'}},{avatar:{shape:9,hair:0,accessory:0}},{strokes:[{color:0,points:[[0,'hi']]}]},{strokes:Array(25).fill({color:0,points:[[0,0]]})},{image:'data:image/png;base64,private'}])assert.equal(r.validPortrait(p),false);
 assert.equal(r.validWave([[0,1,0],[1,0,1000]]),true);for(const w of[[[0,0,200],[1,1,100]],[[0,0,5000]],[[Infinity,0,0]],Array(49).fill([0,0,0])])assert.equal(r.validWave(w),false);
});
test('room changes roll back, replay exact deltas and commit a single Leave winner',()=>{
 const code='test-'+randomUUID();r.ensureRoom(code);assert.throws(()=>r.roomChange(code,'bad',s=>{s.phase='broken';throw Error('interrupt');}));assert.equal(r.roomRead(code).revision,0);
 const a=r.roomChange(code,'leave',s=>{s.phase='host';s.round={id:'one'};});const b=r.roomChange(code,'leave',s=>{s.phase='complete';});assert.deepEqual(a,b);assert.equal(r.roomRead(code).round.id,'one');assert.equal(r.roomRead(code).revision,1);
});
test('second tab is rejected, reconnect credentials are isolated',()=>{
 const code='device-'+randomUUID(),v=r.visitor(),a=r.reserveJoin(code,v.id,randomUUID()),b=r.reserveJoin(code,v.id,randomUUID());assert.equal(r.claimDevice(a),true);assert.equal(r.claimDevice(b),false);assert.ok(r.memberAuth(code,v.id,a.token));assert.equal(r.memberAuth(code,v.id,b.token),undefined);assert.equal(r.memberAuth('other',v.id,a.token),undefined);
});
test('a closed tab frees its seat, an open one keeps it',()=>{
 const code='seat-'+randomUUID(),v=r.visitor(),first=randomUUID(),second=randomUUID(),join=tab=>r.claimDevice(r.reserveJoin(code,v.id,tab));
 assert.equal(join(first),true);assert.equal(join(first),true,'the same tab may ask again');assert.equal(join(second),false,'a second open tab fails fast');
 r.freeSeat(code,v.id,first);assert.equal(join(second),false,'a tab cannot free its own seat for another');
 r.freeSeat(code,v.id,second);assert.equal(join(second),true,'the first tab was closed, so its seat is free');assert.equal(join(first),false,'and now the new tab holds it');
});
test('on the way to a seat a visitor waits, only a lost seat expires',()=>{
 const code='gap-'+randomUUID(),v=r.visitor(),q=r.reserveJoin(code,v.id,randomUUID());r.claimDevice(q);assert.equal(r.wasSeated(code,q.id),false);
 r.roomChange(code,'admit-'+q.id,s=>{s.members[v.id]={id:v.id,seen:Date.now()};});assert.equal(r.wasSeated(code,q.id),true);assert.equal(r.wasSeated(code,undefined),true);
});
test('room snapshots cap tiles and ghost persistence requires explicit writes',()=>{
 const code='cap-'+randomUUID();r.ensureRoom(code);r.roomChange(code,'members',s=>{for(let i=0;i<220;i++)s.members[i]={id:String(i),seen:Date.now(),ghost:false,portrait:{avatar:{shape:0,hair:0,accessory:0}},wave:[]};});const s=r.roomSnapshot(code);assert.equal(Object.keys(s.members).length,200);assert.equal(s.people,220);assert.equal(s.overflow,32);
 const viewer=r.roomSnapshot(code,'219');assert.equal(Object.keys(viewer.members).length,200);assert.ok(viewer.members['219']);
 const person=randomUUID();assert.equal(r.recentGhosts('someone').some(g=>g.name===person),false);r.saveGhost(person,{avatar:{shape:0,hair:0,accessory:0}},[],person);assert.equal(r.recentGhosts('someone').some(g=>g.name===person),true);
});
const HOUR=Date.UTC(2031,0,1,9),sit=(code,id=randomUUID(),seen=Date.now())=>{r.ensureRoom(code);r.roomChange(code,'sit-'+randomUUID(),s=>{s.members[id]={id,seen,ghost:false};});return id;};
const set=(code,patch)=>r.roomChange(code,randomUUID(),s=>Object.assign(s,patch));
test('the plain link never lands in the middle of a goodbye',()=>{
 const now=HOUR,first=r.publicCode(now),second=first+'-2';
 assert.equal(r.openRoom('',now),first,'an empty hour starts in its first room');
 const a=sit(first);assert.equal(r.openRoom('',now),first,'the next visitor joins the lobby');
 set(first,{phase:'wave'});assert.equal(r.openRoom('',now),second,'a running goodbye is left in peace');
 assert.equal(r.openRoom(first,now),first,'a refresh leads back to your own room');
 assert.equal(r.openRoom('friends-only',now),second,'other rooms are not a way in');
 sit(second);assert.equal(r.openRoom('',now),second);assert.equal(r.ensureRoom(second).title,'Standup 09:00 UTC');
 set(first,{phase:'complete',finishedAt:now});assert.equal(r.openRoom('',now),second);
 set(second,{phase:'host'});assert.equal(r.openRoom('',now),first+'-3','somebody is still reading the first ending');
 r.present(first,a,'close');assert.equal(r.openRoom('',now),first+'-3','its minutes are still being written');
 set(first,{notes:{text:'x'}});assert.equal(r.openRoom('',now),first,'everybody has left, so the room is free again');
});
test('a hidden tab is not waited for, a returning one keeps its seat',()=>{
 const code='away-'+randomUUID(),a=sit(code),b=sit(code),people=()=>r.liveMembers(r.roomRead(code)).map(m=>m.id);
 assert.deepEqual(r.present(code,a,'away'),{presence:{[a]:null},people:1},'the others hear that somebody went');assert.deepEqual(r.present(code,a,'away'),{},'but only once');assert.deepEqual(people(),[b]);assert.equal(r.roomSnapshot(code).people,1);assert.ok(r.roomSnapshot(code,a).members[a],'you always see yourself');
 const back=r.present(code,a);assert.equal(back.people,2);assert.equal(back.presence[a].name,r.roomRead(code).members[a].name);assert.deepEqual(r.present(code,a),{},'staying is not news');assert.equal(people().length,2);assert.equal(r.roomRead(code).revision,2,'presence never uses up a revision');
 const gone=sit(code,randomUUID(),Date.now()-61000);assert.equal(people().length,2);r.roomChange(code,'clear',r.clearAbsent);assert.equal(r.roomRead(code).members[gone],undefined);assert.equal(r.present(code,gone),null,'that seat was given away');
 assert.equal(people().length,2);
});
test('a goodbye that lost its workflow lets its people go',t=>{
 const code='silent-'+randomUUID(),a=sit(code);set(code,{phase:'host',round:{id:'lost',people:[a]}});
 t.mock.timers.enable({apis:['Date'],now:Date.now()+80000});assert.equal(r.silentRound(code),'','a slow goodbye is left alone');
 t.mock.timers.tick(15000);r.present(code,a);assert.equal(r.silentRound(code),'lost','signing in is not progress');
 r.roomChange(code,'failed-old',r.giveUp('an older goodbye'));assert.equal(r.roomRead(code).phase,'host');
 t.mock.timers.tick(95000);const{patch}=r.roomChange(code,'failed-lost',r.giveUp('lost'));assert.equal(patch.phase,'complete');assert.match(patch.failure,/could not finish/);
 t.mock.timers.tick(95000);assert.equal(r.silentRound(code),'','an ending may be read for as long as you like');
});
test('a crowd on the plain link spreads out, twelve to a room',()=>{
 const now=HOUR+3600000,first=r.publicCode(now),took={},ask=()=>{const code=r.openRoom('',now);took[code]=(took[code]||0)+1;return r.reserveJoin(code,r.visitor().id,randomUUID());};
 const crowd=Array.from({length:30},ask);assert.deepEqual(took,{[first]:12,[first+'-2']:12,[first+'-3']:6},'also before anybody has been seated');
 for(const q of crowd){assert.equal(r.claimDevice(q),true);sit(q.room,q.person);}
 assert.equal(r.openRoom('',now),first+'-3');assert.equal(r.liveMembers(r.roomRead(first)).length,12);
});
test('live updates never mention somebody who has already gone',()=>{
 const code='gone-'+randomUUID().slice(0,8),here=r.visitor().id,gone=r.visitor().id;r.ensureRoom(code);sit(code,here);sit(code,gone);r.present(code,gone,'close');
 // A new goodbye resets everybody's action, also for the seat that is empty by now.
 const all=s=>{for(const m of Object.values(s.members))m.action='wave';};
 const delta=r.roomChange(code,'start',s=>{s.round={id:'a',people:[here]};all(s);});assert.deepEqual(Object.keys(delta.members),[here]);assert.equal(delta.people,1);
 // Whoever closes the tab in the middle of a goodbye still belongs to it.
 r.present(code,here,'close');assert.deepEqual(Object.keys(r.roomChange(code,'later',s=>{for(const m of Object.values(s.members))m.action='bye';}).members),[here]);
 assert.deepEqual(r.roomChange(code,'clear',s=>{delete s.members[gone];}).members,{[gone]:null});
});
test('people who arrive together share the room somebody has just left',()=>{
 const now=HOUR+7200000,first=r.publicCode(now),ask=()=>{const code=r.openRoom('',now);r.reserveJoin(code,r.visitor().id,randomUUID());return code;};
 r.ensureRoom(first);r.roomChange(first,'done',s=>{s.phase='complete';s.notes={text:''};s.finishedAt=now-5000;});r.ensureRoom(first+'-2');
 assert.deepEqual([ask(),ask(),ask()],[first,first,first]);
});
