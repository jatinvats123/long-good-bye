import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
process.env.DATA_DIR='./data/test-'+randomUUID();
const {create,read,change,authorized,transition}=await import('../server/store.js');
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
