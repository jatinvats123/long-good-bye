import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRIMITIVES,PARTICIPANTS } from '../shared.js';
import { FEATURES,Card,collect,lit,recap } from '../src/lights.js';
import { shape } from '../src/icons.js';
const order=PARTICIPANTS.map(p=>p.id).includes('you')?PARTICIPANTS.map(p=>p.id):['you',...PARTICIPANTS.map(p=>p.id)];
const line=(at,primitives,message,runId='r'+at)=>({at,primitives,message,runId});
test('twelve features match the project list, one per television, each with a real icon',()=>{
 assert.deepEqual(FEATURES.map(f=>f.name.toLowerCase().replace('&','and')),PRIMITIVES.map(p=>p[0].toLowerCase().replace('&','and')));
 assert.equal(new Set(FEATURES.map(f=>f.tile)).size,12);assert.deepEqual([...order].sort(),FEATURES.map(f=>f.tile).sort());
 for(const f of FEATURES){assert.ok(shape(f.icon),f.icon);assert.doesNotMatch(f.say+f.hint,/[\u2013\u2014]/);}
});
test('a round only lights what ran in that round, and survives the 40 line limit',()=>{
 const old={at:5,primitive:12,message:'last round',runId:'a'},a={at:10,primitive:9,message:'x',runId:'b'},b={at:12,primitive:4,message:'y',runId:'c'};
 let log=collect([],[old,a],10);log=collect(log,[a,b],10);assert.equal(log.length,2);assert.deepEqual(lit(log),[9,4]);assert.equal(collect(log,[b],10),log);
});
test('the card explains one feature at a time and a raised hand interrupts',()=>{
 const c=new Card(4500);assert.equal(c.at(0),null);c.add([9,7,2]);c.add([7]);assert.equal(c.at(0),9);assert.equal(c.at(4000),9);assert.equal(c.at(4500),7);
 assert.equal(c.jump(5,5000),5);assert.equal(c.at(9000),5);assert.equal(c.at(9500),2);assert.equal(c.at(99999),2);
 assert.equal(c.at(9500+6999,11),2);assert.equal(c.at(9500+7000,11),11,'with nothing left to explain it follows the newest run');
 const busy=new Card();busy.add([1,2,3,4,5,6]);assert.equal(busy.at(0),1);assert.equal(busy.at(3200),2,'a long queue moves faster');assert.equal(busy.at(6400),3);assert.equal(busy.at(9600),3);assert.equal(busy.at(10900),4);
});
test('the ending counts this game and tells you how to light the rest',()=>{
 const log=[line(1,[1],'Leave checkpoint saved.'),line(2,[1,3],'Found the unmute button. Unmute checkpoint saved for Boss.'),line(3,[11],'4 acknowledgements batched. Attendance 4/11.'),line(4,[11],'Public presence counters updated in an event batch.'),line(5,[11],'5 acknowledgements batched. Attendance 9/11.'),line(6,[5],'Exit attempt 1 armed with a real durable wait.')];
 const by=Object.fromEntries(recap({state:{phase:'complete',cancelled:true,maxSpeaking:3},log,order}).map(p=>[p.n,p]));
 assert.equal(by[1].fact,'2 steps saved');assert.equal(by[3].fact,'1 unmute button found');assert.equal(by[11].fact,'9 replies in 2 batches');assert.equal(by[5].fact,'1 exit cancelled');
 assert.equal(by[2].lit,false);assert.equal(by[2].fact,'Open this page in a second tab.');
});
test('a shared room reads its own numbers',()=>{
 const log=collect([],[{at:1,primitive:9,message:'Goodbye fanned out to 2 real visitors.',runId:'a'},{at:2,primitive:11,message:'2 real bye messages written in one batch.',runId:'b'},{at:3,primitive:5,message:'Everyone’s exit countdown armed.',runId:'c'},{at:4,primitive:8,message:'Kind Fox settled into one goodbye.',runId:'d'}]);
 const by=Object.fromEntries(recap({state:{round:{people:['a','b'],timeouts:[]},stats:{cancelled:7}},log,order,room:true}).map(p=>[p.n,p]));
 assert.equal(by[2].lit,false);assert.equal(by[9].fact,'1 click sent 2 goodbyes');assert.equal(by[11].fact,'2 replies in 1 batch');assert.equal(by[5].fact,'Slept, then let you leave');assert.equal(by[8].fact,'Many waves became 1 goodbye');
});
test('every duplicate that was really turned away is counted',()=>{
 const log=collect([],[{at:1,primitive:2,message:'Kind Fox’s frozen laptop tried to join as well.',runId:'a'},{at:2,primitive:2,message:'A second tab was rejected permanently. One you per room.',runId:'b'}]);
 const by=n=>recap({state:{round:{people:['a'],timeouts:[]}},log:log.slice(0,n),order,room:true}).find(p=>p.n===2);
 assert.equal(by(1).lit,true);assert.equal(by(1).fact,'1 duplicate turned away');assert.equal(by(2).fact,'2 duplicates turned away');
});
