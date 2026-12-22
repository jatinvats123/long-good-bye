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
