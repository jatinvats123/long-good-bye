import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
process.env.DATA_DIR='./data/test-'+randomUUID();
const {create,read,change,log,authorized,transition,counterBatch,counters,stillHere,silent}=await import('../server/store.js');
test('a retried durable write applies once',()=>{
 const {id}=create();change(id,'exit',s=>{s.exitCount++;s.phase='complete';});
 change(id,'exit',s=>{s.exitCount++;});
 assert.equal(read(id).exitCount,1);
});
test('failed writes roll back their idempotency marker',()=>{
 const {id}=create();
 assert.throws(()=>change(id,'retry',s=>{s.caption='broken';throw Error('interrupted');}));
 assert.equal(read(id).caption,'Thanks. Bye. Bye.');
 change(id,'retry',s=>{s.caption='recovered'});
 assert.equal(read(id).caption,'recovered');
});
test('meeting tokens cannot read another meeting',()=>{
 const a=create(),b=create();
 assert.ok(authorized(a.id,a.token));assert.equal(authorized(a.id,b.token),undefined);
 assert.equal(authorized(a.id,undefined),false);
});
test('a cancelled or completed meeting cannot return to the game',()=>{
 const {id}=create();change(id,'finish',s=>{s.phase='complete';});
 change(id,'late-reply',s=>{assert.equal(transition(s,'goodbyes'),false);});
 assert.equal(read(id).phase,'complete');
});
test('batched counters deduplicate escapes and never reopen a closed visit',()=>{
 const {id}=create(),before=counters();
 const joined={id:'joined-'+id,data:{meetingId:id,kind:'joined'}};
 const escaped={id:'escaped-'+id,data:{meetingId:id,kind:'escaped'}};
 counterBatch([joined],'join-batch-'+id);
 assert.equal(counters().stuck,before.stuck+1);
 counterBatch([escaped,escaped],'escape-batch-'+id);
 counterBatch([escaped],'retried-batch-'+id);
 stillHere(id);
 assert.equal(counters().escaped,before.escaped+1);
 assert.equal(counters().stuck,before.stuck);
});
test('a meeting that lost its workflow is noticed, a slow one is not',t=>{
 const {id}=create();change(id,'host',s=>{transition(s,'host');});
 t.mock.timers.enable({apis:['Date'],now:Date.now()+140000});assert.equal(silent(read(id)),false);
 t.mock.timers.tick(11000);assert.equal(silent(read(id)),true);
 change(id,'news',s=>log(s,[4],'Still waiting for you.','run'));assert.equal(silent(read(id)),false);
 change(id,'end',s=>{s.phase='complete';});t.mock.timers.tick(200000);assert.equal(silent(read(id)),false);
});
