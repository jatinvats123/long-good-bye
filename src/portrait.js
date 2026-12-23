import { AVATAR_DEFAULT, DRAW_COLORS, COPY_MEDIA } from '/shared.js';
import { avatarArt } from './avatar.js';
import { chooseFace } from './face.js';
import { shape } from './icons.js';

const HAND=new Path2D(shape('palm'));

export function drawPortrait(ctx,portrait,w,h,variation='',wave=null,elapsed=0){
 const drawn=Boolean(portrait?.strokes?.length),art=drawn?null:avatarArt(portrait?.avatar||AVATAR_DEFAULT);
 ctx.save();if(art)ctx.drawImage(art.backdrop,0,0,w,h);else{ctx.fillStyle='#1f5fa8';ctx.fillRect(0,0,w,h);}
 ctx.translate(w/2,h/2);ctx.scale(w/320,h/200);
 if(variation==='sideways')ctx.rotate(-Math.PI/2);
 if(variation==='tiny')ctx.scale(.48,.48);
 if(variation==='boss')ctx.scale(1.2,1.2);
 if(variation==='lunch')ctx.translate(0,15);
 const paint=()=>{
  ctx.save();ctx.translate(-160,-100);
  if(portrait?.strokes?.length){
   for(const s of portrait.strokes){ctx.strokeStyle=DRAW_COLORS[s.color]||DRAW_COLORS[0];ctx.lineWidth=6;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();s.points.forEach((p,i)=>i?ctx.lineTo(p[0]*320,p[1]*200):ctx.moveTo(p[0]*320,p[1]*200));ctx.stroke();}
  }else{
   ctx.drawImage(art.head,0,0,320,200);
  }ctx.restore();
 };
 paint();if(variation==='duplicated'){ctx.globalAlpha=.32;ctx.translate(24,0);paint();ctx.translate(-48,0);paint();ctx.globalAlpha=1;}
 if(wave?.length){const duration=Math.max(1,wave.at(-1)[2]),p=wave[Math.floor((Math.max(0,elapsed)%duration)/duration*wave.length)]||wave[0];ctx.save();ctx.translate(p[0]*230-128,p[1]*110-70);ctx.scale(.17,.17);ctx.fillStyle='#8f1712';ctx.translate(0,16);ctx.fill(HAND);ctx.translate(0,-16);ctx.fillStyle='#ffc53a';ctx.fill(HAND);ctx.restore();}ctx.restore();
}

export class Portrait{
 constructor(){try{this.value=JSON.parse(localStorage.getItem('goodbye-portrait'))||{avatar:{...AVATAR_DEFAULT}};}catch{this.value={avatar:{...AVATAR_DEFAULT}};}this.wave=[];this.samples=[];}
 save(){localStorage.setItem('goodbye-portrait',JSON.stringify(this.value));}
 // On camera nobody draws, and the others in the room would all see the same
 // stranger. So whoever has no face of their own yet draws lots for one.
 lots(){
  try{if(localStorage.getItem('goodbye-portrait'))return false;}catch{}
  const any=()=>Math.floor(Math.random()*3);this.value={avatar:{shape:any(),hair:any(),accessory:any()}};this.save();return true;
 }
 point(x,y,t=performance.now()){this.samples.push([Math.round(x*1000)/1000,Math.round(y*1000)/1000,t]);this.samples=this.samples.filter(p=>p[2]>t-2000).slice(-48);}
 captureWave(){if(this.samples.length>1){const start=this.samples[0][2];this.wave=this.samples.map(p=>[p[0],p[1],Math.round(p[2]-start)]);}return this.wave;}
 draw(canvas,id='you',tile={},peer=null){
  const cfg=COPY_MEDIA[id]||{},ctx=canvas.getContext('2d'),path=peer?.wave||this.wave,start=cfg.debounced?tile.echoAt:tile.waveAt||(tile.action==='wave'?tile.actionAt:0),elapsed=Date.now()-(start||Date.now())-(cfg.delayMs||0),duration=Math.max(1000,path?.at(-1)?.[2]||0)*(cfg.debounced?3:1)/(cfg.rate||1),wave=start&&elapsed>=0&&(cfg.tokenOnly||cfg.still||elapsed<duration)?path:null;
  if(cfg.tokenOnly){this.pixel??=document.createElement('canvas');this.pixel.width=64;this.pixel.height=40;drawPortrait(this.pixel.getContext('2d'),peer?.portrait||this.value,64,40,cfg.variation,wave,(tile.frameToken||0)*125);ctx.imageSmoothingEnabled=false;ctx.drawImage(this.pixel,0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=true;}
  else drawPortrait(ctx,peer?.portrait||this.value,canvas.width,canvas.height,cfg.variation,wave,cfg.still?0:elapsed*(cfg.rate||1));
 }
 // Draw or pick a new face. False for whoever went back and keeps the old one.
 edit({lead='You have ten seconds. Nobody expects a likeness.',back='Cancel'}={}){
  return this.editing??=chooseFace({lead,back,hurry:end=>this.doneNow=end}).then(face=>{
   this.editing=this.doneNow=null;if(face){this.value=face;this.save();}return Boolean(face);
  });
 }
}
