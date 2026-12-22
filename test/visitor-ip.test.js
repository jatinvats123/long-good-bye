import test from 'node:test';
import assert from 'node:assert/strict';
import { visitorIp } from '../server/visitor-ip.js';
const req=headers=>({ip:'10.0.0.1',get:n=>headers[n]});
test('proxy addresses are believed on Render only',()=>{
 const was=process.env.RENDER;
 try{
  delete process.env.RENDER;
  assert.equal(visitorIp(req({'cf-connecting-ip':'1.1.1.1','x-forwarded-for':'2.2.2.2'})),'10.0.0.1');
  process.env.RENDER='true';
  assert.equal(visitorIp(req({'cf-connecting-ip':'1.1.1.1','x-forwarded-for':'2.2.2.2'})),'1.1.1.1');
  assert.equal(visitorIp(req({'x-forwarded-for':'2.2.2.2, 3.3.3.3'})),'2.2.2.2');
  assert.equal(visitorIp(req({})),'10.0.0.1');
 }finally{if(was===undefined)delete process.env.RENDER;else process.env.RENDER=was;}
});
