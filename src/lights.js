// The twelve Inngest features as twelve bulbs: which ones ran in this game,
// what to say about each, and what each one did by the end. No drawing here.
// Everything is read from the trace the workflows already write.
export const FEATURES=[
 {n:1,name:'Durable steps',icon:'floppy-disk',tile:'lunch',say:'Every finished step is saved, so a crash never starts over.',hint:'Press Leave to save the first step.'},
 {n:2,name:'Fail fast',icon:'prohibit',tile:'frozen',say:'Someone joined twice. That run failed at once, with no retries.',hint:'Open this page in a second tab.'},
 {n:3,name:'Invoke',icon:'phone-outgoing',tile:'muted',say:'Each goodbye calls another function to find the unmute button.',hint:'Stay until the goodbyes start.'},
 {n:4,name:'Wait for event',icon:'hourglass-medium',tile:'phone',say:'The run waits until something happens, like your wave.',hint:'Wave when the show asks you to.'},
 {n:5,name:'Sleep & cancel',icon:'alarm',tile:'you',say:'Your exit is asleep on a timer. A raised hand can still cancel it.',hint:'Raise your hand during the countdown.'},
 {n:6,name:'Concurrency keys',short:'Concurrency',icon:'users-three',tile:'polite',say:'Only 3 may talk at once. Everyone else waits in line.',hint:'Stay until the goodbyes start.'},
 {n:7,name:'Throttling',icon:'gauge',tile:'wifi',say:'Hotel Wi-Fi gets one new picture at a time, never more.',hint:'Stay until the goodbyes start.'},
 {n:8,name:'Debounce',icon:'hand-waving',tile:'echo',say:'Many frantic waves settle into one goodbye.',hint:'Wave when the show asks you to.'},
 {n:9,name:'Fan-out',icon:'arrows-split',tile:'enthusiast',say:'One event starts a separate goodbye run for everyone.',hint:'Stay until the goodbyes start.'},
 {n:10,name:'Priority',icon:'crown-simple',tile:'boss',say:'Important people skip the line. Nobody is surprised.',room:'Whoever pressed Leave gets to skip the line.',hint:'Stay until everyone has spoken.'},
 {n:11,name:'Batching',icon:'stack',tile:'last',say:'Messages that arrive together are saved together, in one run.',hint:'Stay until everyone has spoken.'},
 {n:12,name:'Agent Evals',icon:'trophy',tile:'overachiever',say:'Two styles of meeting notes compete. Your download scores the winner.',hint:'Stay to the end for the meeting notes.'}
];
export const feature=n=>FEATURES[n-1];
export const title=f=>f.short||f.name;
const of=t=>t.primitives||(t.primitive?[t.primitive]:[]);
const id=t=>[t.runId,t.at,t.message].join('|');
const s=(n,one,many=one+'s')=>n+' '+(n===1?one:many);

// Rooms only keep their last 40 trace lines, and those lines belong to every
// round. The page keeps its own log of the round it is watching.
export function collect(log,trace,since=0){
 const seen=new Set(log.map(id)),fresh=(trace||[]).filter(t=>t.at>=since&&!seen.has(id(t))).map(t=>({primitives:of(t),message:t.message,runId:t.runId,tileId:t.tileId,at:t.at}));
 return fresh.length?[...log,...fresh]:log;
}
// Lit features in the order they first ran.
export const lit=log=>[...new Set([...log].sort((a,b)=>a.at-b.at).flatMap(of))].filter(n=>n>=1&&n<=12);

// Most features first run within two seconds of each other. Bulbs light at
// once; the explaining card shows them one at a time, a little faster while
// many are waiting. After that it follows whatever Inngest is running now.
export class Card{
 constructor(hold=4500,hurry=3200,rest=7000){Object.assign(this,{hold,hurry,rest});this.reset();}
 reset(){this.queue=[];this.shown=new Set();this.current=null;this.since=0;}
 add(list){for(const n of list)if(!this.shown.has(n)){this.shown.add(n);this.queue.push(n);}}
 // Something happened that must be explained now, such as a raised hand.
 jump(n,now){if(this.current===n&&!this.queue.includes(n))return n;this.shown.add(n);this.queue=this.queue.filter(q=>q!==n);this.current=n;this.since=now;return n;}
 at(now,latest=null){
  const age=now-this.since;
  if(this.queue.length){if(this.current===null||age>=(this.queue.length>3?this.hurry:this.hold)){this.current=this.queue.shift();this.since=now;}}
  else if(latest&&latest!==this.current&&age>=this.rest){this.current=latest;this.since=now;}
  return this.current;
 }
}

// What each feature did in this game, from this game's own numbers.
const facts={
 1:({having})=>s(having(1).length,'step')+' saved',
 2:({having})=>s(having(2).length,'duplicate')+' turned away',
 3:({log})=>{const n=log.filter(t=>of(t).includes(3)&&/unmute/i.test(t.message)).length;return n?s(n,'unmute button')+' found':'Called another function';},
 4:({state,room,timedOut})=>timedOut?'Waited, then left without a wave':room||state.waveSettled?'Waited for your wave':'Waited for your next move',
 5:({cancelled})=>cancelled?s(cancelled,'exit')+' cancelled':'Slept, then let you leave',
 6:({state})=>state.maxSpeaking>=3?'3 talked at once, never 4':'Never more than 3 at once',
 7:({having})=>s(having(7).filter(t=>/frame token/i.test(t.message)).length,'frame')+', one at a time',
 8:({having})=>having(8).some(t=>/three echo/i.test(t.message))?'3 echoes became 1':'Many waves became 1 goodbye',
 9:({state,room})=>room?'1 click sent '+s(state.round?.people?.length||1,'goodbye'):'1 wave started 11 runs',
 10:({state,room})=>{const n=(state.priorityHistory||[]).filter(p=>p.queuedOrdinary>0).length;return room?'Whoever left spoke first':n?s(n,'copy','copies')+' skipped the line':'Urgent copies go first';},
 11:({having})=>{const sizes=having(11).map(t=>/^(\d+) (?:acknowledgements|real bye)/.exec(t.message)).filter(Boolean).map(m=>+m[1]);return sizes.length?s(sizes.reduce((a,b)=>a+b,0),'reply','replies')+' in '+s(sizes.length,'batch','batches'):'Saved together, not one by one';},
 12:()=>'2 note styles, 1 picked'
};
// Twelve plates, in television order. An unlit one says how to light it.
export function recap({state,log,order,room=false}){
 const on=new Set(lit(log)),having=n=>log.filter(t=>of(t).includes(n)),round=state.round;
 const cancelled=room?having(5).filter(t=>/raised their hand/i.test(t.message)).length:state.cancelled?1:0;
 const timedOut=room?Boolean(round?.timeouts?.length&&round.timeouts.length===round.people?.length):state.phase==='alone';
 const context={state,log,room,having,cancelled,timedOut};
 return order.map(tile=>{const f=FEATURES.find(x=>x.tile===tile),is=on.has(f.n);return{...f,lit:is,fact:is?facts[f.n](context):f.hint};});
}
