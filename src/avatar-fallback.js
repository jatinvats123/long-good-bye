// Illustrated fallback for browsers without WebGL 2. The normal avatar path
// uses the locally bundled 3D characters, in show/stills.js.
const portraits=new Map(),backdrops=new Map();
const TAU=Math.PI*2;
const number=n=>Number.isInteger(n)&&n>=0&&n<3?n:0;

function surface(){
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=400;
 const ctx=canvas.getContext('2d');ctx.scale(2,2);return {canvas,ctx};
}
function linear(ctx,x1,y1,x2,y2,stops){
 const g=ctx.createLinearGradient(x1,y1,x2,y2);
 stops.forEach(([offset,color])=>g.addColorStop(offset,color));return g;
}
function oval(ctx,x,y,rx,ry,fill,rotation=0){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,rotation,0,TAU);ctx.fillStyle=fill;ctx.fill();
}
function path(ctx,fill,draw){ctx.beginPath();draw();ctx.fillStyle=fill;ctx.fill();}
function stroke(ctx,color,width,draw){ctx.beginPath();draw();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
function bead(ctx,x,y,rx,ry,colors,rotation=0){
 const g=ctx.createRadialGradient(x-rx*.35,y-ry*.4,1,x,y,Math.max(rx,ry));
 g.addColorStop(0,colors[0]);g.addColorStop(.53,colors[1]);g.addColorStop(1,colors[2]);
 oval(ctx,x,y,rx,ry,g,rotation);
}

function drawHead(ctx,{shape,hair,accessory}){
 const skin=['#ffddb1','#e4a77e','#a9614e'];
 const hairColors=hair===1?['#575463','#30313d','#1b1e27']:hair===2?['#a67b72','#684b51','#382e3c']:['#8b6254','#4b342e','#281f24'];
 ctx.save();
 // The only shadow sits beneath a floating head, rather than a cut-out photo.
 const shadow=ctx.createRadialGradient(162,187,2,162,187,45);
 shadow.addColorStop(0,'#55436130');shadow.addColorStop(1,'#55436100');
 ctx.save();ctx.translate(162,187);ctx.scale(1,.2);oval(ctx,0,0,46,46,shadow);ctx.restore();
 ctx.translate(160,103);ctx.scale(shape===1?.89:shape===2?1.04:1,shape===1?1.045:shape===2?.94:1);ctx.translate(-160,-103);

 if(hair===2){
  path(ctx,linear(ctx,111,31,208,155,[[0,hairColors[0]],[.45,hairColors[1]],[1,hairColors[2]]]),()=>{
   ctx.moveTo(112,66);ctx.bezierCurveTo(106,12,211,6,215,68);ctx.bezierCurveTo(212,99,234,138,209,162);ctx.bezierCurveTo(192,177,126,176,110,160);ctx.bezierCurveTo(90,144,111,102,112,66);
  });
  stroke(ctx,'#c5a19740',3,()=>{ctx.moveTo(122,58);ctx.bezierCurveTo(103,105,120,125,113,150);ctx.moveTo(203,60);ctx.bezierCurveTo(211,97,204,122,213,148);});
 }
 // Ears have their own rounded surfaces, recessed centers and edge highlights.
 bead(ctx,108,105,13,22,skin,-.25);bead(ctx,213,104,12,21,skin,.2);
 stroke(ctx,'#b7785e',3,()=>{ctx.moveTo(107,94);ctx.bezierCurveTo(98,91,100,115,111,114);ctx.moveTo(215,94);ctx.bezierCurveTo(223,98,220,113,212,112);});
 bead(ctx,109,105,4,8,['#f9cda5','#d29070','#b4745d']);
 const face=()=>{
  ctx.moveTo(160,38);ctx.bezierCurveTo(195,36,215,56,215,92);
  ctx.bezierCurveTo(216,121,208,149,185,166);
  ctx.bezierCurveTo(170,178,151,179,136,166);
  ctx.bezierCurveTo(116,149,105,119,107,91);
  ctx.bezierCurveTo(108,58,125,40,160,38);
 };
 path(ctx,linear(ctx,117,65,211,142,[[0,'#ffe3bb'],[.32,'#efbd94'],[.7,'#d69a77'],[1,'#ac6952']]),face);
 ctx.save();ctx.beginPath();face();ctx.clip();
 const light=ctx.createRadialGradient(135,87,4,151,110,79);
 light.addColorStop(0,'#fff0cd70');light.addColorStop(1,'#fff0cd00');ctx.fillStyle=light;ctx.fillRect(100,35,121,145);
 const blush=(x,y)=>{const g=ctx.createRadialGradient(x,y,1,x,y,19);g.addColorStop(0,'#d87a6935');g.addColorStop(1,'#d87a6900');oval(ctx,x,y,19,16,g);};blush(126,125);blush(195,124);
 ctx.restore();
 stroke(ctx,'#b5775d55',1.5,()=>{ctx.moveTo(137,164);ctx.bezierCurveTo(152,177,169,177,183,167);});

 // Eye sockets, bright eyes and sculpted brows remain legible in a small tile.
 oval(ctx,137,99,15,11,'#ad735b30',-.08);oval(ctx,184,99,15,11,'#ad735b30',.08);
 for(const [x,turn] of [[137,-.08],[184,.08]]){
  bead(ctx,x,101,12,9,['#fffef5','#fff4dc','#d8bca0'],turn);
  bead(ctx,x+1.5,101,6.6,7.5,['#9c6543','#67402d','#37261f']);
  oval(ctx,x+2.3,102,3.3,5,'#24202a');oval(ctx,x+.1,98.7,1.8,2,'#fffbee');
  stroke(ctx,'#4e352c',1.7,()=>{ctx.moveTo(x-11,99);ctx.quadraticCurveTo(x,90,x+11,99);});
 }
 stroke(ctx,'#bd816850',8,()=>{ctx.moveTo(122,87);ctx.quadraticCurveTo(135,78,149,85);ctx.moveTo(174,84);ctx.quadraticCurveTo(187,78,199,86);});
 stroke(ctx,linear(ctx,124,78,195,87,[[0,hairColors[0]],[.5,hairColors[1]],[1,hairColors[2]]]),6,()=>{ctx.moveTo(122,84);ctx.quadraticCurveTo(135,76,149,83);ctx.moveTo(174,82);ctx.quadraticCurveTo(187,77,199,84);});
 // A lit bridge and a shaded tip give the nose real volume.
 path(ctx,linear(ctx,156,103,178,121,[[0,'#ffddb0'],[.45,'#e8ad83'],[1,'#b57258']]),()=>{ctx.moveTo(158,99);ctx.bezierCurveTo(160,103,162,111,157,116);ctx.bezierCurveTo(154,124,178,126,178,117);ctx.bezierCurveTo(177,111,170,110,170,101);ctx.closePath();});
 oval(ctx,169,117,8,4,'#e9b28a');oval(ctx,163,120,2.7,1.4,'#9c604d66');oval(ctx,174,119,2.4,1.3,'#9c604d66');
 stroke(ctx,'#ffddb68c',1.7,()=>{ctx.moveTo(164,104);ctx.lineTo(167,114);});
 // Friendly, slightly lopsided smile, with teeth tucked below the upper lip.
 path(ctx,'#6b3c36',()=>{ctx.moveTo(140,135);ctx.quadraticCurveTo(159,144,184,132);ctx.bezierCurveTo(177,158,150,162,140,135);});
 path(ctx,linear(ctx,160,137,160,146,[[0,'#fffef2'],[1,'#e9d8bc']]),()=>{ctx.moveTo(143,137);ctx.quadraticCurveTo(161,144,181,135);ctx.lineTo(177,143);ctx.quadraticCurveTo(159,149,147,143);ctx.closePath();});
 path(ctx,'#d98e7a',()=>{ctx.moveTo(155,151);ctx.quadraticCurveTo(167,146,175,149);ctx.quadraticCurveTo(164,156,155,151);});
 stroke(ctx,'#f6c5a5',2,()=>{ctx.moveTo(151,158);ctx.quadraticCurveTo(163,163,174,156);});

 if(hair===0){
  // Side-parted quiff, with separate locks instead of a flat hair silhouette.
  path(ctx,linear(ctx,123,29,204,84,[[0,hairColors[0]],[.47,hairColors[1]],[1,hairColors[2]]]),()=>{ctx.moveTo(107,94);ctx.bezierCurveTo(98,69,106,47,119,41);ctx.bezierCurveTo(136,17,193,18,207,40);ctx.bezierCurveTo(221,46,224,67,213,91);ctx.lineTo(205,68);ctx.bezierCurveTo(191,64,172,65,157,52);ctx.bezierCurveTo(145,67,125,64,118,76);ctx.lineTo(113,98);ctx.closePath();});
  bead(ctx,151,41,34,17,[hairColors[0],hairColors[1],hairColors[2]],-.23);
  bead(ctx,183,43,24,15,[hairColors[0],hairColors[1],hairColors[2]],.35);
  stroke(ctx,'#c99d7d35',2,()=>{ctx.moveTo(121,48);ctx.bezierCurveTo(129,34,154,27,169,35);ctx.moveTo(174,34);ctx.quadraticCurveTo(197,37,205,51);});
 }else if(hair===1){
  const curls=[[121,47,18,20,-.3],[141,33,19,16,-.2],[166,30,19,17,.1],[189,36,20,18,.3],[206,51,17,20,.3],[111,66,13,20,-.2],[133,56,20,18,-.25],[157,49,19,19,.2],[181,53,19,19,.2],[204,72,13,19,.2],[125,74,13,17,.25],[149,65,17,15,-.3],[174,67,16,14,.2],[193,73,12,13,.2]];
  for(const [x,y,rx,ry,rotation]of curls){
   ctx.save();ctx.shadowColor='#12131b35';ctx.shadowBlur=3;ctx.shadowOffsetY=2;
   bead(ctx,x,y,rx,ry,hairColors,rotation);ctx.restore();
  }
 }else{
  path(ctx,linear(ctx,116,33,196,83,[[0,hairColors[0]],[.5,hairColors[1]],[1,hairColors[2]]]),()=>{ctx.moveTo(109,99);ctx.bezierCurveTo(97,45,123,23,158,27);ctx.bezierCurveTo(200,21,222,46,214,99);ctx.lineTo(205,86);ctx.bezierCurveTo(202,63,181,62,164,46);ctx.bezierCurveTo(150,69,125,68,119,94);ctx.lineTo(116,127);ctx.bezierCurveTo(107,118,107,108,109,99);});
  stroke(ctx,'#d1a38d60',2,()=>{ctx.moveTo(153,35);ctx.bezierCurveTo(123,40,122,60,114,74);ctx.moveTo(171,35);ctx.quadraticCurveTo(198,41,208,67);});
 }

 if(accessory===1){
  const lens=(x)=>{
   path(ctx,linear(ctx,x,91,x+27,119,[[0,'#f19f5e9c'],[.6,'#cb57386b'],[1,'#a7513b94']]),()=>{ctx.moveTo(x+4,91);ctx.quadraticCurveTo(x+20,87,x+35,93);ctx.bezierCurveTo(x+37,105,x+34,120,x+21,121);ctx.bezierCurveTo(x+6,120,x+1,107,x+4,91);});
   stroke(ctx,'#523f3c',2.1,()=>{ctx.moveTo(x+4,91);ctx.quadraticCurveTo(x+20,87,x+35,93);ctx.bezierCurveTo(x+37,105,x+34,120,x+21,121);ctx.bezierCurveTo(x+6,120,x+1,107,x+4,91);});
   stroke(ctx,'#ffe3c0ba',1.2,()=>{ctx.moveTo(x+5,92);ctx.quadraticCurveTo(x+20,89,x+33,94);});
   stroke(ctx,'#fff0db77',2,()=>{ctx.moveTo(x+9,94);ctx.lineTo(x+5,104);});
  };lens(112);lens(168);
  stroke(ctx,'#69504a',2.4,()=>{ctx.moveTo(147,95);ctx.quadraticCurveTo(159,91,171,95);ctx.moveTo(116,93);ctx.lineTo(104,85);ctx.moveTo(203,94);ctx.lineTo(214,87);});
  stroke(ctx,'#ffe0b8',1,()=>{ctx.moveTo(148,93);ctx.quadraticCurveTo(159,90,169,93);});
 }else if(accessory===2){
  path(ctx,linear(ctx,130,16,189,57,[[0,'#e9f6bc'],[.45,'#bfdc8b'],[1,'#769865']]),()=>{ctx.moveTo(118,51);ctx.lineTo(129,19);ctx.quadraticCurveTo(158,8,191,20);ctx.lineTo(204,53);ctx.closePath();});
  path(ctx,linear(ctx,160,46,160,63,[[0,'#dbefae'],[.45,'#bdd68d'],[1,'#89a86a']]),()=>{ctx.moveTo(117,45);ctx.bezierCurveTo(106,46,98,53,100,58);ctx.bezierCurveTo(116,70,204,70,221,57);ctx.quadraticCurveTo(222,49,202,45);ctx.quadraticCurveTo(161,56,117,45);});
  stroke(ctx,'#e8f6c470',1.2,()=>{ctx.moveTo(132,22);ctx.quadraticCurveTo(160,14,187,23);ctx.moveTo(106,57);ctx.quadraticCurveTo(160,70,214,57);});
  path(ctx,'#8caa6e',()=>{ctx.moveTo(121,41);ctx.quadraticCurveTo(162,50,200,41);ctx.lineTo(202,48);ctx.quadraticCurveTo(160,58,118,48);ctx.closePath();});
 }
 ctx.restore();
}

export function avatarArt(avatar={}){
 const a={shape:number(avatar.shape),hair:number(avatar.hair),accessory:number(avatar.accessory)},key=[a.shape,a.hair,a.accessory].join(':');
 if(!portraits.has(key)){const s=surface();drawHead(s.ctx,a);portraits.set(key,s.canvas);}
 if(!backdrops.has(a.hair)){
  const s=surface(),colors=[['#fff2e1','#efd2bc'],['#f0e7ff','#c6bae9'],['#e6f6f6','#b1d8e4']][a.hair];
  s.ctx.fillStyle=linear(s.ctx,25,10,290,200,[[0,colors[0]],[1,colors[1]]]);s.ctx.fillRect(0,0,320,200);
  const glow=s.ctx.createRadialGradient(89,58,4,140,90,170);glow.addColorStop(0,'#ffffff70');glow.addColorStop(1,'#ffffff00');s.ctx.fillStyle=glow;s.ctx.fillRect(0,0,320,200);backdrops.set(a.hair,s.canvas);
 }
 return {head:portraits.get(key),backdrop:backdrops.get(a.hair)};
}
