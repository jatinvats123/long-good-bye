import { avatarArt as illustratedAvatar } from './avatar-fallback.js';

// Still pictures of an avatar for the picker, the visitors' list and photos.
// They are rendered once per choice by the same 3D characters as the stage.
export const show=import('/vendor/show.js').catch(()=>null);
let scene=null;show.then(module=>{scene=module;});
const portraits=new Map(),backdrops=new Map();
const choice=n=>Number.isInteger(n)&&n>=0&&n<3?n:0;
let gpuUnavailable=false;

// A painted studio sunburst, so every portrait belongs to the same show.
export function sunburst(w,h,[light,dark]=['#ffc44a','#ee8a22'],y=.62){
 const key=[w,h,light,dark,y].join();if(backdrops.has(key))return backdrops.get(key);
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d'),r=Math.hypot(w,h);
 ctx.fillStyle=light;ctx.fillRect(0,0,w,h);ctx.fillStyle=dark;for(let i=0;i<14;i++){const a=i/14*Math.PI*2+.11;ctx.beginPath();ctx.moveTo(w/2,h*y);ctx.arc(w/2,h*y,r,a,a+Math.PI/14);ctx.fill();}
 const glow=ctx.createRadialGradient(w/2,h*y,0,w/2,h*y,r*.45);glow.addColorStop(0,'#fff3c4b0');glow.addColorStop(1,'#fff3c400');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 backdrops.set(key,canvas);return canvas;
}
export function avatarArt(avatar={}){
 const a={shape:choice(avatar.shape),hair:choice(avatar.hair),accessory:choice(avatar.accessory)},key=[a.shape,a.hair,a.accessory].join(':');
 if(portraits.has(key))return portraits.get(key);
 if(scene&&!gpuUnavailable){
  try{const art={head:scene.renderAvatar3D(a),backdrop:sunburst(640,400)};portraits.set(key,art);return art;}
  catch{gpuUnavailable=true;}
 }
 const art={...illustratedAvatar(a),backdrop:sunburst(640,400)};if(gpuUnavailable)portraits.set(key,art);return art;
}
// A posed picture for the photo strip. Null when there is no 3D here.
export function posed(avatar,state,w,h){if(!scene||gpuUnavailable)return null;try{return scene.renderAvatar3D(avatar,{state,w,h});}catch{return null;}}
// The empty television of the camera question. Null when there is no 3D here.
export function television(w,h){if(!scene||gpuUnavailable)return null;try{return scene.renderTelevision(w,h);}catch{return null;}}
