import { SAM_TV } from '/shared.js';
import { sunburst } from './avatar.js';

// Sam's television: a word from the sponsor, then an agenda that only grows.
// The beat comes from the workflow, one durable step each. This only paints it.
const still=matchMedia('(prefers-reduced-motion: reduce)');
const W=640,H=480,ease=t=>1-(1-t)**3;

export class Sam{
 constructor(){this.painted=new WeakMap();this.beat=-1;this.before=0;this.since=0;}
 // Returns true when the picture changed.
 draw(canvas,beat=0){
  beat=Math.max(0,Math.min(SAM_TV.length-1,beat||0));const now=performance.now();
  if(beat!==this.beat){this.before=SAM_TV[this.beat]?.of||0;this.beat=beat;this.since=now;}
  const t=still.matches?1:Math.min(1,(now-this.since)/700),key=beat+':'+t;
  if(this.painted.get(canvas)===key)return false;this.painted.set(canvas,key);
  const x=canvas.getContext('2d');x.save();x.scale(canvas.width/W,canvas.height/H);x.textAlign='center';x.textBaseline='alphabetic';
  if(SAM_TV[beat].of)this.agenda(x,SAM_TV[beat],t);else this.sponsor(x,t);
  x.restore();return true;
 }
 sponsor(x,t){
  this.rays??=sunburst(W,H,['#ffd25e','#ffc23a'],.5);x.drawImage(this.rays,0,0,W,H);
  x.fillStyle='#5f0f0b';fit(x,'This meeting is',66,560,'600',46,'Kanit');fit(x,'brought to you by',116,560,'600',46,'Kanit');
  const [first,second,third]=['12 Days','of Weird','Workflows'];
  [first,second,third].forEach((line,i)=>{const k=ease(Math.max(0,Math.min(1,t*1.9-i*.3)));x.save();x.translate(W/2,214+i*104);x.scale(.86+.14*k,.86+.14*k);x.globalAlpha=k;title(x,line,112,560);x.restore();});
 }
 agenda(x,{of,item},t){
  x.fillStyle='#fff1cf';x.fillRect(0,0,W,H);
  x.fillStyle='#b5231d';x.fillRect(0,0,W,104);x.fillStyle='#ffc53a';x.fillRect(0,104,W,8);
  x.fillStyle='#fff4d6';fit(x,'Sam’s agenda',73,500,'400',58,'Shrikhand');
  x.fillStyle='#5f0f0b';fit(x,'Item 1 of',174,500,'600',52,'Kanit');
  // The total rolls up to its new size and lands with a small bump.
  const k=ease(Math.min(1,t*1.5)),n=Math.round(this.before+(of-this.before)*k),bump=1+.14*Math.sin(Math.PI*Math.min(1,t*1.2));
  x.save();x.translate(W/2,302);x.scale(bump,bump);x.translate(0,58);title(x,String(n),196,520);x.restore();
  x.fillStyle='#ffc53a';x.fillRect(0,392,W,88);x.fillStyle='#4a0d08';fit(x,(this.before?'New: ':'First: ')+item.toLowerCase(),452,570,'700',56,'Kanit');
 }
}
function fit(x,text,y,width,weight,size,family){x.font=weight+' '+size+'px '+family;const w=x.measureText(text).width;if(w>width)x.font=weight+' '+Math.floor(size*width/w)+'px '+family;x.fillText(text,W/2,y);}
function title(x,text,size,width){
 x.font='400 '+size+'px Shrikhand';const w=x.measureText(text).width;if(w>width){size=Math.floor(size*width/w);x.font='400 '+size+'px Shrikhand';}
 x.fillStyle='#5f0f0b';x.fillText(text,size*.03,size*.06);x.fillStyle='#c4241a';x.fillText(text,0,0);
}
