import { renderAvatar3D } from '/vendor/avatar-scene.js';
import { avatarArt as illustratedAvatar } from './avatar-fallback.js';

const portraits=new Map(),backdrops=new Map();
const choice=n=>Number.isInteger(n)&&n>=0&&n<3?n:0;
let gpuUnavailable=false;

function backdrop(hair){
 if(backdrops.has(hair))return backdrops.get(hair);
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=400;
 const ctx=canvas.getContext('2d'),colors=[['#fff2e1','#efd2bc'],['#f0e7ff','#c6bae9'],['#e6f6f6','#b1d8e4']][hair];
 const color=ctx.createLinearGradient(50,20,580,400);color.addColorStop(0,colors[0]);color.addColorStop(1,colors[1]);ctx.fillStyle=color;ctx.fillRect(0,0,640,400);
 const glow=ctx.createRadialGradient(178,116,8,280,180,340);glow.addColorStop(0,'#ffffff70');glow.addColorStop(1,'#ffffff00');ctx.fillStyle=glow;ctx.fillRect(0,0,640,400);
 backdrops.set(hair,canvas);return canvas;
}

// Rendering is independent of all meeting timing. Meshes are rendered once per
// choice, then existing drawing/wave/token code composites the cached canvas.
export function avatarArt(avatar={}){
 const a={shape:choice(avatar.shape),hair:choice(avatar.hair),accessory:choice(avatar.accessory)},key=[a.shape,a.hair,a.accessory].join(':');
 if(portraits.has(key))return portraits.get(key);
 if(!gpuUnavailable){
  try{const art={head:renderAvatar3D(a),backdrop:backdrop(a.hair)};portraits.set(key,art);return art;}
  catch{gpuUnavailable=true;}
 }
 const art=illustratedAvatar(a);portraits.set(key,art);return art;
}
