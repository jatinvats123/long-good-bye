// What fills a frame when you left before that photo could be taken.
export function missedShot(x,left,top,w,h){
 x.save();x.beginPath();x.rect(left,top,w,h);x.clip();const cx=left+w/2,cy=top+h/2;x.fillStyle='#c4241a';x.fillRect(left,top,w,h);x.fillStyle='#a81c14';
 for(let i=0;i<12;i++){x.beginPath();x.moveTo(cx,cy);x.arc(cx,cy,w,i*Math.PI/6,(i+.5)*Math.PI/6);x.fill();}
 x.textAlign='center';x.textBaseline='middle';x.font='400 '+Math.round(h*.17)+'px Shrikhand';x.fillStyle='#5f0f0b';x.fillText('Already gone',cx,cy+h*.014);x.fillStyle='#fff4d6';x.fillText('Already gone',cx,cy);x.restore();
}
// Draws the souvenir photo strip. Everything happens on a local canvas.
export async function drawPhotoStrip(shots,note){
 await Promise.all([document.fonts.load('60px Shrikhand'),document.fonts.load('600 24px Kanit')]).catch(()=>{});
 const c=document.createElement('canvas'),W=c.width=1240,H=c.height=1080,x=c.getContext('2d');
 const wood=x.createLinearGradient(0,0,0,H);wood.addColorStop(0,'#a81c14');wood.addColorStop(1,'#6d0f0b');x.fillStyle=wood;x.fillRect(0,0,W,H);
 const bulb=(a,b,on)=>{if(on){const g=x.createRadialGradient(a,b,0,a,b,24);g.addColorStop(0,'#ffcf5aaa');g.addColorStop(1,'#ffcf5a00');x.fillStyle=g;x.fillRect(a-24,b-24,48,48);}x.beginPath();x.arc(a,b,8,0,7);x.fillStyle=on?'#fff0b8':'#7a3a14';x.fill();};
 x.strokeStyle='#5f0f0b';x.lineWidth=52;x.strokeRect(26,26,W-52,H-52);x.strokeStyle='#ffc53a';x.lineWidth=4;x.strokeRect(54,54,W-108,H-108);
 let n=0;for(let i=0;i<=28;i++){const a=26+i*(W-52)/28;bulb(a,26,n++%3);bulb(a,H-26,n%3);}for(let i=1;i<24;i++){const b=26+i*(H-52)/24;bulb(26,b,n++%3);bulb(W-26,b,n%3);}
 x.textAlign='center';x.font='66px Shrikhand';x.fillStyle='#4d0805';x.fillText('The Long Goodbye',W/2,138);x.fillStyle='#fff4d6';x.fillText('The Long Goodbye',W/2,132);
 shots.forEach((s,i)=>{
  const w=520,h=325,px=88+(i%2)*(w+24),py=168+Math.floor(i/2)*(h+84);x.fillStyle='#fff4d6';x.beginPath();x.roundRect(px,py,w,h+68,12);x.fill();
  if(s.image)x.drawImage(s.image,px+12,py+12,w-24,h-12);else missedShot(x,px+12,py+12,w-24,h-12);
  x.fillStyle='#4a1206';x.font='600 27px Kanit';x.fillText(s.caption,px+w/2,py+h+42,w-40);
 });
 x.fillStyle='#ffe3a3';x.font='500 23px Kanit';x.fillText('This meeting could have been an event. '+note+'.',W/2,H-76,W-160);return c;
}
