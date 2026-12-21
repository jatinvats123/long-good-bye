import {test}from'node:test';
import assert from'node:assert/strict';
import{calendarFor}from'../server/artifacts.js';
import{writeMinutes}from'../server/notetaker.js';
test('calendar is a floating Monday 9 AM weekly event and escapes title text',()=>{
 const s={id:'test-meeting',createdAt:0,finishedAt:120000};
 const ics=calendarFor(s,new Date('2026-12-21T14:00:00Z'));
 assert.match(ics,/DTSTART:20261228T090000\r\n/);
 assert.match(ics,/DTEND:20261228T091500\r\n/);
 assert.match(ics,/RRULE:FREQ=WEEKLY;BYDAY=MO/);
 assert.match(ics,/SUMMARY:Retro: why leaving took 120 seconds/);
 assert.ok(!ics.includes('METHOD:REQUEST'),'Downloading must not send calendar invitations');
});
test('Gemini receives only gameplay facts and its text is parsed',async()=>{
 const original=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test-key';
 try{
  let payload;
  const n=await writeMinutes('Corporate',{seconds:120,copies:11},async(url,options)=>{
   assert.ok(url.includes(':generateContent'));
   payload=JSON.parse(options.body);return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Everyone aligned on leaving.'}]}}]})};
  });
  assert.equal(n.source,'ai');assert.equal(n.provider,'Gemini');assert.equal(n.text,'Everyone aligned on leaving.');
  assert.ok(payload.systemInstruction);assert.ok(!JSON.stringify(payload).includes('image'));
 }finally{if(original===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=original;}
});
test('provider failures use an explicitly labeled fallback',async()=>{
 const original=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test-key';
 try{const n=await writeMinutes('Brutally Honest',{seconds:120},async()=>({ok:false,status:429}));assert.equal(n.source,'scripted-fallback');assert.equal(n.reason,'provider-http-429');}
 finally{if(original===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=original;}
});
