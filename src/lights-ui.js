import { FEATURES,Card,collect,feature,lit,recap,title } from './lights.js';
import { icon } from './icons.js';
import { COPIES,esc,mediaFrame } from './wall.js';

// The twelve bulbs in the top bar, the one short explaining card, and the
// ending where each television shows what its feature did. It only reads what
// the workflows published.
const $=s=>document.querySelector(s);
const ORDER=COPIES.map(c=>c.id),SILENT=['lobby','alone','expired'];
// In these scenes your exit timer is the story, whatever else is running.
const EXIT=['countdown','spotlight','leaving'];
const CAUGHT='The exit was asleep on a timer. A raised hand cancelled it, so nobody left.';
const JOKE=6500;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const lamp=(f,on=true)=>'<span class="bulb'+(on?' is-lit':'')+'" aria-hidden="true">'+icon(f.icon)+'</span>';
const put=(el,html)=>{if(el&&el.html!==html){el.html=html;el.innerHTML=html;return true;}};

export class Lights{
 constructor({onRecap}){
  this.onRecap=onRecap;this.card=new Card();this.reset();
  $('#bulbs').innerHTML=FEATURES.map(f=>'<li data-n="'+f.n+'">'+lamp(f,false)+'<span class="bulb-name">'+esc(title(f))+'</span><span class="sr"></span></li>').join('');
  this.items=[...document.querySelectorAll('#bulbs li')];
 }
 reset(){this.game=null;this.log=[];this.on=[];this.state=null;this.now=null;this.endedAt=0;this.recapping=false;this.card.reset();}
 // Rooms keep a short trace shared by every round, so the page remembers its
 // own round, also across a refresh.
 watch({game,trace,since=0,state,room=false}){
  if(this.game!==game){
   this.reset();this.game=game;
   if(room)try{const saved=JSON.parse(sessionStorage.getItem('goodbye-lights')||'null');if(saved?.game===game)this.log=saved.log;}catch{}
  }
  const log=collect(this.log,trace,since);this.state=state;this.room=room;
  if(log!==this.log){this.log=log;if(room)try{sessionStorage.setItem('goodbye-lights',JSON.stringify({game,log}));}catch{}}
  this.on=lit(this.log);this.card.add(this.on);
  if(this.recapping)this.paint();
 }
 get dark(){return new Set(this.recapping?this.plates().filter(p=>!p.lit).map(p=>p.tile):[]);}
 plates(){return recap({state:this.state,log:this.log,order:ORDER,room:this.room});}

 // Called every frame; the work happens a few times a second.
 tick(now=performance.now()){
  if(now-(this.ticked||-1e4)<200)return;this.ticked=now;
  const phase=document.body.dataset.phase,playing=Boolean(this.state)&&!SILENT.includes(phase);
  if(phase==='complete'&&playing){
   this.endedAt||=now;
   if(!this.recapping&&now-this.endedAt>=JOKE){this.recapping=true;this.onRecap();}
  }else if(this.recapping||this.endedAt){this.endedAt=0;this.recapping=false;}
  const box=$('#feature-card'),seen=Boolean(box?.getClientRects().length);
  let n=null;
  if(playing&&phase!=='complete'){
   if(EXIT.includes(phase)){if(this.on.includes(5))n=this.card.jump(5,now);}
   else if(seen)n=this.card.at(now,this.log.at(-1)?.primitives[0]);
  }
  if(box)this.explain(box,n,phase);
  this.bulbs(playing?this.on:[],n);
 }
 explain(box,n,phase){
  box.classList.toggle('is-empty',n===null);if(n===null)return;
  const f=feature(n),say=phase==='spotlight'?CAUGHT:this.room&&f.room||f.say;
  put(box.querySelector('.card-body'),'<div class="card-head">'+lamp(f)+'<h3>'+esc(title(f))+'</h3></div><p>'+esc(say)+'</p>');
 }
 bulbs(on,n){
  const key=on.join()+'|'+n;if(this.drawn===key)return;this.drawn=key;
  // The bulb being explained grows and shows its name; the others slide aside.
  const moved=this.now!==n&&!reduced.matches,before=moved?this.items.map(li=>li.getBoundingClientRect().left):[];this.now=n;
  this.items.forEach((li,i)=>{
   const is=on.includes(i+1),f=FEATURES[i];li.classList.toggle('is-now',n===i+1);li.firstChild.classList.toggle('is-lit',is);
   li.title=title(f)+(is?'':' (not yet)');li.lastChild.textContent=title(f)+(is?', running in this game':', not yet');
  });
  if(moved)this.items.forEach((li,i)=>{const dx=before[i]-li.getBoundingClientRect().left;if(Math.abs(dx)>1)li.animate([{transform:'translateX('+dx+'px)'},{transform:'none'}],{duration:380,easing:'cubic-bezier(.2,.9,.3,1)'});});
 }

 // ---- the ending ----
 // First the joke. A few seconds later the same twelve televisions tell you
 // what their feature did, and a dark one tells you how to light it.
 head(joke){this.headHtml=this.headline(joke);return '<div id="ending-head">'+this.headHtml+'</div>';}
 headline(joke){
  if(!this.recapping)return '<p class="lead">'+esc(joke)+'</p>';
  const plates=this.plates(),n=plates.filter(p=>p.lit).length;
  return '<p class="lead">You lit '+(n===12?'all 12':n+' of 12')+'.</p><p class="lead-note">'+(n===12?'Every goodbye was a real Inngest run. This is what each feature did.':'Every goodbye was a real Inngest run. The dark '+(n===11?'one tells you how to light it.':'ones tell you how to light them.'))+'</p>'+
   '<ul class="recap-list">'+plates.map(p=>'<li class="'+(p.lit?'':'is-dark')+'">'+lamp(p,p.lit)+'<div><strong>'+esc(title(p))+'</strong><span>'+esc(p.fact)+'</span></div></li>').join('')+'</ul>';
 }
 wall(){const plates=this.plates();this.painted=plates.map(p=>this.plate(p));return '<div class="wall is-recap">'+plates.map((p,i)=>'<article class="tile joined" data-tile="'+p.tile+'" data-box="'+i+'" style="--tile:'+COPIES[i].color+';--i:'+i+'">'+mediaFrame(COPIES[i].name)+this.painted[i]+'</article>').join('')+'</div>';}
 plate(p){return '<div class="recap'+(p.lit?'':' is-dark')+'">'+lamp(p,p.lit)+'<div class="recap-plate"><strong>'+esc(title(p))+'</strong><span>'+esc(p.fact)+'</span></div></div>';}
 // The notetaker finishes after you have left, so the last bulb can light
 // while you are already reading.
 paint(){
  this.plates().forEach((p,i)=>{const el=$('.is-recap [data-box="'+i+'"] .recap'),html=this.plate(p);if(el&&this.painted?.[i]!==html){this.painted[i]=html;el.outerHTML=html;}});
  const head=$('#ending-head'),html=this.headline('');if(head&&this.headHtml!==html){this.headHtml=html;head.innerHTML=html;}
 }
}
export const featureCard=(count='')=>'<section id="feature-card" class="card is-empty" aria-label="What Inngest is doing">'+(count?'<b class="card-count" id="'+count+'"></b>':'')+'<div class="card-body"></div></section>';
