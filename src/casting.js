import { icon } from './icons.js';
import { sunburst,television } from './avatar.js';

// "Cameras on, please." Asked after Leave, before anybody has to draw, because
// the show is best with your own face on twelve televisions. There is no clock,
// and drawing is always one click away.
const SAYS={
 question:['Cameras on, please','Twelve televisions want your face.','Use my camera'],
 asking:['Press Allow','Your browser needs a yes from you.','Waiting for your browser'],
 warming:['One moment','Your camera is warming up.','Warming up'],
 live:['There you are','Eleven more of you are on the way.','You are on']
};
const W=1280,H=800,HELLO=1700; // the picture, and how long you see yourself before the show goes on
const still=matchMedia('(prefers-reduced-motion: reduce)');

// Answers 'on' when you are on camera, 'draw', 'declined' or 'dead' when you are
// going to draw, 'back' when you would rather stay a little longer, and 'late'
// when the goodbye began without waiting for you.
export function askForCamera(camera,onLive){
 return new Promise(resolve=>{
  const d=document.createElement('dialog');d.className='portrait-dialog casting';d.setAttribute('aria-labelledby','casting-title');
  d.innerHTML='<h2 id="casting-title"></h2><p id="casting-lead" class="dialog-lead" role="status"></p>'
   +'<div class="canvas-frame"><canvas width="'+W+'" height="'+H+'" aria-hidden="true"></canvas></div>'
   +'<div class="dialog-actions is-three"><button class="key is-quiet face-back"><span aria-hidden="true">←</span> Back</button><button id="casting-draw" class="key">Draw my face instead</button>'
   +'<button id="casting-camera" class="key is-hot">'+icon('camera')+'<span></span></button></div>'
   +'<p class="dialog-note">'+icon('lock')+'<span>Your video never leaves this device.</span></p>';
  document.body.append(d);
  const $=s=>d.querySelector(s),yes=$('#casting-camera'),no=$('#casting-draw');
  let finished=false,frame=0;
  const say=scene=>{d.dataset.scene=scene;[$('#casting-title').textContent,$('#casting-lead').textContent,yes.querySelector('span').textContent]=SAYS[scene];};
  const answer=how=>{
   if(finished)return;finished=true;camera.answerNow=null;
   cancelAnimationFrame(frame);d.close();d.remove();resolve(how);
  };
  yes.onclick=async()=>{
   yes.disabled=true;say(camera.allowed?'warming':'asking');
   const on=await camera.start();if(finished)return;
   if(!on){answer(camera.problem||'draw');return;}
   say('live');onLive?.();setTimeout(answer,HELLO,'on');
  };
  const off=how=>{camera.stop();camera.onChange('');answer(how);};
  no.onclick=()=>off('draw');$('.face-back').onclick=()=>off('back');
  d.oncancel=e=>{e.preventDefault();$('.face-back').click();};
  camera.answerNow=()=>answer(camera.active?'on':'late');
  say('question');d.showModal();yes.focus();
  const paint=picture($('canvas'),camera),loop=()=>{paint(d.dataset.scene);if(!finished)frame=requestAnimationFrame(loop);};loop();
 });
}

// The television you are going to appear on: the same one as on stage, with its
// arm. Browsers without 3D get the picture without the television around it.
function picture(canvas,camera){
 const ctx=canvas.getContext('2d'),set=television(W,H),[x,y,w,h]=set?.hole||[0,0,W,H];
 const mirror=Object.assign(document.createElement('canvas'),{width:640,height:400});
 return scene=>{
  const t=still.matches?0:performance.now()/1000;
  ctx.drawImage(sunburst(W,H),0,0,W,H);
  if(camera.active){
   camera.draw(mirror,0,true);
   const wide=Math.min(640,400*w/h),high=Math.min(400,640*h/w);ctx.drawImage(mirror,(640-wide)/2,(400-high)/2,wide,high,x,y,w,h);
  }else nobody(ctx,x,y,w,h,scene==='question'?0:t);
  if(!set)return;
  ctx.drawImage(set.front,0,0);
  ctx.save();ctx.translate(...set.elbow);ctx.rotate(Math.sin(t*(scene==='live'?11:5.5))*.26);ctx.drawImage(set.arm,-set.elbow[0],-set.elbow[1]);ctx.restore();
 };
}
// Who could it be? Head and shoulders of nobody yet. While the camera starts,
// the television looks for its channel.
function nobody(ctx,x,y,w,h,searching){
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.translate(x+w/2,y+h/2);const k=h/200;ctx.scale(k,k);
 const glow=ctx.createRadialGradient(0,-10,10,0,0,150);glow.addColorStop(0,'#3fb6a4');glow.addColorStop(1,'#0c4f49');ctx.fillStyle=glow;ctx.fillRect(-w,-h,w*2,h*2);
 ctx.fillStyle='#08332f';ctx.beginPath();ctx.ellipse(0,118,92,76,0,0,7);ctx.fill();ctx.beginPath();ctx.ellipse(0,-6,44,54,0,0,7);ctx.fill();
 ctx.fillStyle='#ffc53a';ctx.font='76px Shrikhand, Kanit, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('?',0,0);
 if(searching)for(let i=0;i<9;i++){const at=((i*47+searching*190)%260)-130;ctx.fillStyle=i%3?'#fff4d61f':'#fff4d64a';ctx.fillRect(-w,at,w*2,3+(i*7)%11);}
 ctx.restore();
}
