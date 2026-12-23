import { wall } from './wall.js';

// The opening. As soon as you have a face, the televisions go dark, roll
// together and switch on one after another, and every one of them shows you.
// It is only a picture: the workflow starts on time, while the last ones warm up.
const still=matchMedia('(prefers-reduced-motion: reduce)');
const $=s=>document.querySelector(s);
// You first, then all over the wall, a little faster every time.
const CUES=[['you',600],['phone',960],['boss',1240],['wifi',1460],['lunch',1640],['last',1800],['muted',1940],['overachiever',2060],['frozen',2170],['echo',2270],['enthusiast',2360],['polite',2450]];
const LENGTH=3700,SOON=1000; // how long it lasts, and how early the goodbye is asked for
const PATIENCE=20000; // the wall stays on for a slow connection, but not for ever
const LINE='Twelve people in this meeting. All of them are you.',LATE='Sam is still looking for the agenda.';
// Seconds each copy is behind you. Hotel Wi-Fi only gets a picture now and then.
const BEHIND={polite:.35,muted:.6,overachiever:.15,phone:.25,echo:.5,lunch:.8,boss:1,enthusiast:.45,last:1.4};

export class Opening{
 constructor({theatre,camera,sound,scene,say}){Object.assign(this,{theatre,camera,sound,scene,say});this.on=false;this.tiles=null;}
 // Behind the question for your camera the other televisions go out.
 dim(){this.theatre.awake=new Set();}
 // `begin` asks for the goodbye and answers false when that failed. `begun`
 // tells when it has really started.
 async play({attr,begin,begun}){
  const start=performance.now(),until=ms=>this.until(start+ms),length=still.matches?1900:LENGTH;
  this.on=true;this.cut=false;this.theatre.awake=new Set(still.matches?CUES.map(c=>c[0]):[]);this.tiles=this.lineUp();
  this.scene('reveal',{tiles:this.tiles,replies:null,crashed:null});
  $('#stage').innerHTML=wall({attr,joined:still.matches});if(!still.matches)$('#stage .joined').classList.remove('joined');
  for(const id of['#panel','#controls','#human-counter'])$(id).innerHTML='';
  this.say(LINE);const late=setTimeout(()=>this.say(LATE),length+2000);
  const goodbye=async()=>{
   await until(length-SOON);if(!this.cut&&await begin()===false)return;
   while(this.on&&!this.cut&&!begun())await this.until(performance.now()+50);
   await until(length);
  };
  try{this.lightUp(attr,until);await Promise.race([goodbye(),until(length+PATIENCE)]);}
  finally{clearTimeout(late);this.on=false;this.tiles=null;this.theatre.awake=null;}
 }
 async lightUp(attr,until){
  if(still.matches)return;
  for(const[n,[id,at]]of CUES.entries()){
   await until(at);if(!this.on||this.cut)return;
   // Whoever froze did so in the worst possible moment.
   if(id==='frozen')this.tiles.frozen={seen:this.camera.worst()};
   this.theatre.awake.add(id);$('#stage ['+attr+'='+id+']')?.classList.add('joined');this.sound.play('switch',n);
  }
  await until(CUES.at(-1)[1]+300);if(!this.cut)this.sound.play('bell');
 }
 // Which moment of you each copy shows, on the page's own clock.
 lineUp(){
  const tiles={wifi:{get seen(){return Math.floor(performance.now()/650)*650;}},frozen:{seen:this.camera.worst()}};
  for(const[id,s]of Object.entries(BEHIND))tiles[id]={get seen(){return performance.now()-s*1000;}};
  return tiles;
 }
 // The show has gone on without you, for example in a very fast meeting.
 skip(){this.cut=true;}
 async until(at){for(let ms;!this.cut&&(ms=at-performance.now())>0;)await new Promise(r=>setTimeout(r,Math.min(50,ms)));}
}
