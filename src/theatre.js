import { PARTICIPANTS,samBeat } from '/shared.js';
import { show } from './avatar.js';

// Joins the meeting to the 3D stage. It reads the state Inngest published and
// tells the stage who is where and what they are doing. It never decides
// anything itself, and the page keeps working as plain HTML without it.
const SCENE={lobby:'lobby',reveal:'reveal',boot:'host',host:'host',wave:'wave',goodbyes:'wall','mic-hunt':'hunt',wrap:'wall',countdown:'countdown',spotlight:'spotlight',leaving:'leaving',complete:'complete',alone:'alone',expired:'expired'};
const ORDER=['you',...PARTICIPANTS.map(p=>p.id)];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const mirror=document.createElement('canvas');mirror.width=640;mirror.height=400;

export class Theatre{
 constructor({camera,sam}){Object.assign(this,{camera,sam});this.canvas=document.querySelector('#show');this.view=document.querySelector('#view');this.stage=document.querySelector('#stage');this.screens={};this.pointer={x:-1e4,y:-1e4};this.touch=matchMedia('(hover: none)').matches;this.phase='lobby';this.awake=null;this.last=performance.now();}
 // Building the set keeps the page busy for a moment, so the visitor's seat goes
 // `first`, and everything that can wait comes `after`.
 async open(first,after){
  const module=await show;
  try{
   if(!module)throw Error('No 3D bundle.');
   await Promise.race([Promise.all([document.fonts.ready,first]),new Promise(r=>setTimeout(r,1500))]);
   // Software-only graphics would crawl, so those browsers get the flat set.
   const probe=document.createElement('canvas').getContext('webgl2',{failIfMajorPerformanceCaveat:!new URLSearchParams(location.search).has('stage')});if(!probe)throw Error('No graphics hardware.');probe.getExtension('WEBGL_lose_context')?.loseContext();
   this.reaction=document.createElement('canvas');this.reaction.width=640;this.reaction.height=480;
   // Behind the curtain the page stays awake: between two pieces of work it can
   // hear a click or find your seat.
   const breathe=()=>new Promise(r=>setTimeout(r));this.preparing=true;
   const stage=this.show=new module.Show(this.canvas,{reduced:reduced.matches});
   this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.flat();});
   await breathe();stage.host(this.reaction);this.apply(true);
   await breathe();const set=stage.ready();setTimeout(()=>after(module));
   await Promise.race([set,new Promise(r=>setTimeout(r,8000))]);this.preparing=false;if(this.show!==stage)return;
   document.body.classList.add('has-3d');this.apply(true);
   requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.add('is-ready')));
  }catch{this.flat();after(module);}
 }
 flat(){this.show=null;document.body.classList.remove('has-3d');document.body.classList.add('no-3d','is-ready');}
 // {phase, tiles, replies, crashed, deadline, samFrame, people, floor, recap, dark}
 // recap: the ending shows all twelve features. dark: boxes whose feature never ran.
 // awake: the televisions that are on, during the opening. Otherwise all are.
 // people: real visitors by box, public lobby only. floor: whoever holds it.
 update(next){Object.assign(this,next);this.apply();}
 local(){return this.camera.onAir||Boolean(this.camera.portrait.value?.strokes?.length);}
 apply(cut=false){
  const s=this.show;if(!s)return;const portrait=this.camera.portrait.value;
  s.go(this.recap&&this.phase==='complete'?'recap':SCENE[this.phase]||'lobby',{cut});s.reduced=reduced.matches;
  // Centre stage: your 3D self, your webcam on a television, or whoever has the floor.
  const other=this.floor;s.label(other?'Guest':'You');
  if(other?.strokes?.length)s.you(null,this.guest??=Object.assign(document.createElement('canvas'),{width:640,height:400}));
  else if(other)s.you(other.avatar||{});
  else s.you(portrait.avatar,this.local()?mirror:null);
  const copy=id=>({id,role:id,...(this.local()?{canvas:this.screen(id)}:{avatar:portrait.avatar||{}})});
  if(this.people&&this.phase==='lobby'){
   s.cast(ORDER.map((role,i)=>{const p=this.people[i];return p?{id:p.id,role,person:true,...(p.portrait?.strokes?.length?{canvas:this.screen(p.id)}:{avatar:p.portrait?.avatar||{}})}:i?copy(role):null;}));
  }else s.cast(ORDER.map(copy));
 }
 screen(id){return this.screens[id]??=Object.assign(document.createElement('canvas'),{width:320,height:200});}
 wave(){if(this.show)this.show.waving=1.3;}
 point(x,y){this.pointer={x,y};this.show?.setPointer(x/innerWidth*2-1,y/innerHeight*2-1);}
 // How close the cursor is to a box, 0 to 1: the flashlight in the mic hunt.
 near(r){if(this.touch&&this.pointer.x<-1e3)return .5;const d=Math.hypot(this.pointer.x-r.x-r.w/2,this.pointer.y-r.y-r.h/2);return Math.max(this.touch?.42:.16,Math.min(1,1.35-d/(r.w*1.15)));}
 frame(paintPerson){
  const s=this.show;if(!s||this.preparing)return;
  // Behind an open dialog a few pictures a second are plenty.
  this.beat=(this.beat||0)+1;const calm=document.querySelector('dialog[open]')?6:1;if(this.beat%(s.every*calm))return;
  const now=performance.now(),ms=now-this.last;this.last=now;
  const v=this.view.getBoundingClientRect(),strip=Math.max(document.querySelector('.strip').offsetHeight,document.querySelector('#bulbs').getBoundingClientRect().bottom);s.safe={x:v.x,y:v.y,width:v.width,height:v.height};s.top=strip;
  const t=this.tiles||{};
  if(this.phase==='host'||this.phase==='boot'){if(this.sam.draw(this.reaction,this.samFrame||0))s.tvFresh=true;s.reaction=this.samFrame||0;s.items=samBeat(this.samFrame).of||0;}
  if(this.mirrorNeeded())this.camera.draw(mirror,0,true);
  if(this.floor?.strokes?.length&&this.guest)paintPerson?.(this.guest,this.floor);
  // Local video and drawings: refresh a few boxes per frame, never all twelve.
  const seated=this.people&&this.phase==='lobby';
  // A drawn ghost keeps waving the way its owner did.
  if(seated)for(const p of this.people.slice(0,12))if(p?.portrait?.strokes?.length&&this.turn%(p.ghost&&p.wave?.length?4:30)===0){const c=this.screen(p.id);paintPerson?.(c,p.portrait,p.ghost?p.wave:null);c.fresh=true;}
  if(this.local())for(let k=0;k<3;k++){const i=(this.turn*3+k)%12,id=ORDER[i];if(seated&&this.people[i])continue;const c=this.screen(id);this.camera.draw(c,Math.max(0,i-1),id==='you',t[id],id);if(this.recap)this.lift(c);c.fresh=true;}
  this.turn=(this.turn||0)+1;
  if(this.deadline){s.count=Math.max(0,(this.deadline-Date.now())/1000);this.total=Math.max(this.total||0,s.count);s.left=s.count/this.total;}else this.total=0;
  const hunt=this.phase==='mic-hunt',off=id=>Boolean(this.awake)&&!this.awake.has(id);
  if(seated)ORDER.forEach((id,i)=>{const p=this.people[i];s.pose(p?p.id:id,{present:Boolean(p),action:'waiting',off:!p&&off(id)});});
  else ORDER.forEach((id,i)=>{
   const tile=t[id]||{},state={...tile,done:id!=='you'&&(tile.action==='leave'||Boolean(this.replies?.includes(id))),crashed:Boolean(this.crashed?.[id]),dark:Boolean(this.dark?.has(id)),off:off(id),voice:this.voice?.(id)};
   if(hunt){const r=s.rect(i);if(r)state.near=this.near(r);state.focus=Boolean(document.activeElement?.closest?.('.tile')?.dataset.box===String(i));}
   s.pose(id,state);
  });
  s.frame(ms/1000);if(calm===1)s.tune(ms);this.place();
 }
 // The ending has tall name plates. Move the faces up, so nobody loses a mouth.
 lift(c){c.getContext('2d').drawImage(c,c.width/12,c.height/6,c.width*5/6,c.height*5/6,0,0,c.width,c.height);}
 mirrorNeeded(){return this.local()&&!this.floor&&this.show.centre.visible;}
 // Pin each HTML name plate onto its 3D box, corner by corner.
 place(){
  // A television that leans in may cover a neighbour's name. Then the name steps back.
  const ahead=this.show.ahead(),safe=this.show.safe,tiles=[...this.stage.querySelectorAll('.tile[data-box]')];
  // Names stand in front of everything, so they wait until the curtain is open.
  this.stage.classList.toggle('is-veiled',this.show.p.curtain<.8);
  if(ahead.length&&!this.leaning)for(const el of tiles){const name=el.querySelector('.tile-plate'),all=el.offsetWidth||1;el.half=(name?.offsetWidth||0)/all/2;el.mid=(name?.offsetLeft||0)/all+el.half;}
  this.leaning=ahead.length>0;
  for(const el of tiles){
   const box=Number(el.dataset.box),c=this.show.corners(box);
   if(ahead.length||el.behind){const y=c&&c[3][1]-(c[3][1]-c[0][1])*.1,word=c&&(c[1][0]-c[0][0])*(el.half||0)+3,at=c&&c[0][0]+(c[1][0]-c[0][0])*(el.mid??.5),hide=Boolean(c)&&ahead.some(a=>a.box!==box&&a.z>this.show.depth(box)&&at+word>a.x&&at-word<a.x+a.w&&y>a.y&&y<a.y+a.h);if(hide!==Boolean(el.behind)){el.behind=hide;el.classList.toggle('is-behind',hide);}}
   if(!c){if(el.style.visibility!=='hidden')el.style.visibility='hidden';continue;}
   const x=c[0][0],y=c[0][1],w=Math.round((c[1][0]-c[0][0]+c[2][0]-c[3][0])/2),h=Math.round((c[3][1]-c[0][1]+c[2][1]-c[1][1])/2),key=c.flat().map(n=>n.toFixed(1)).join();
   if(el.pinned===key)continue;el.pinned=key;el.style.visibility='';
   el.style.width=w+'px';el.style.height=h+'px';el.style.setProperty('--w',w+'px');
   // Wide bubbles on small screens grow away from the nearest edge.
   const mid=x+w/2;el.dataset.side=mid-w<safe.x?'left':mid+w>safe.x+safe.width?'right':'mid';el.classList.toggle('is-small',w<140);el.classList.toggle('is-short',w<174);el.classList.toggle('is-tiny',w<72);
   const flat=Math.abs(c[1][1]-c[0][1])<1.2&&Math.abs(c[3][0]-c[0][0])<1.6;
   el.style.transform=flat?'translate('+Math.round(x)+'px,'+Math.round(y)+'px)':quad(w,h,c);
  }
 }
}
// CSS matrix that maps a w by h rectangle onto four screen corners.
function quad(w,h,[a,b,c,d]){
 const dx1=b[0]-c[0],dx2=d[0]-c[0],dx3=a[0]-b[0]+c[0]-d[0],dy1=b[1]-c[1],dy2=d[1]-c[1],dy3=a[1]-b[1]+c[1]-d[1],det=dx1*dy2-dx2*dy1,g=(dx3*dy2-dx2*dy3)/det,k=(dx1*dy3-dx3*dy1)/det;
 const m=[(b[0]-a[0]+g*b[0])/w,(b[1]-a[1]+g*b[1])/w,0,g/w,(d[0]-a[0]+k*d[0])/h,(d[1]-a[1]+k*d[1])/h,0,k/h,0,0,1,0,a[0],a[1],0,1];
 return'matrix3d('+m.map(n=>n.toFixed(6)).join()+')';
}
