import { AVATAR_DEFAULT, DRAW_COLORS, COPY_MEDIA } from '/shared.js';
import { avatarArt } from './avatar.js';

export function drawPortrait(ctx,portrait,w,h,variation='',wave=null,elapsed=0){
 const drawn=Boolean(portrait?.strokes?.length),art=drawn?null:avatarArt(portrait?.avatar||AVATAR_DEFAULT);
 ctx.save();if(art)ctx.drawImage(art.backdrop,0,0,w,h);else{ctx.fillStyle='#35463b';ctx.fillRect(0,0,w,h);}
 ctx.translate(w/2,h/2);ctx.scale(w/320,h/200);
 if(variation==='sideways')ctx.rotate(-Math.PI/2);
 if(variation==='tiny')ctx.scale(.48,.48);
 if(variation==='boss')ctx.scale(1.2,1.2);
 if(variation==='lunch')ctx.translate(0,15);
 const paint=()=>{
  ctx.save();ctx.translate(-160,-100);
  if(portrait?.strokes?.length){
   for(const s of portrait.strokes){ctx.strokeStyle=DRAW_COLORS[s.color]||DRAW_COLORS[0];ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();s.points.forEach((p,i)=>i?ctx.lineTo(p[0]*320,p[1]*200):ctx.moveTo(p[0]*320,p[1]*200));ctx.stroke();}
  }else{
   ctx.drawImage(art.head,0,0,320,200);
  }ctx.restore();
 };
 paint();if(variation==='duplicated'){ctx.globalAlpha=.32;ctx.translate(24,0);paint();ctx.translate(-48,0);paint();ctx.globalAlpha=1;}
 if(wave?.length){const duration=Math.max(1,wave.at(-1)[2]),p=wave[Math.floor((Math.max(0,elapsed)%duration)/duration*wave.length)]||wave[0];ctx.fillStyle='#d0eea5';ctx.font='25px sans-serif';ctx.fillText('✋',p[0]*260-130,p[1]*150-75);}ctx.restore();
}

export class Portrait{
 constructor(){try{this.value=JSON.parse(localStorage.getItem('goodbye-portrait'))||{avatar:{...AVATAR_DEFAULT}};}catch{this.value={avatar:{...AVATAR_DEFAULT}};}this.wave=[];this.samples=[];}
 save(){localStorage.setItem('goodbye-portrait',JSON.stringify(this.value));}
 point(x,y,t=performance.now()){this.samples.push([Math.round(x*1000)/1000,Math.round(y*1000)/1000,t]);this.samples=this.samples.filter(p=>p[2]>t-2000).slice(-48);}
 captureWave(){if(this.samples.length>1){const start=this.samples[0][2];this.wave=this.samples.map(p=>[p[0],p[1],Math.round(p[2]-start)]);}return this.wave;}
 draw(canvas,id='you',tile={},peer=null){
  const cfg=COPY_MEDIA[id]||{},ctx=canvas.getContext('2d'),path=peer?.wave||this.wave,start=cfg.debounced?tile.echoAt:tile.waveAt||(tile.action==='wave'?tile.actionAt:0),elapsed=Date.now()-(start||Date.now())-(cfg.delayMs||0),duration=Math.max(1000,path?.at(-1)?.[2]||0)*(cfg.debounced?3:1)/(cfg.rate||1),wave=start&&elapsed>=0&&(cfg.tokenOnly||cfg.still||elapsed<duration)?path:null;
  if(cfg.tokenOnly){this.pixel??=document.createElement('canvas');this.pixel.width=64;this.pixel.height=40;drawPortrait(this.pixel.getContext('2d'),peer?.portrait||this.value,64,40,cfg.variation,wave,(tile.frameToken||0)*125);ctx.imageSmoothingEnabled=false;ctx.drawImage(this.pixel,0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=true;}
  else drawPortrait(ctx,peer?.portrait||this.value,canvas.width,canvas.height,cfg.variation,wave,cfg.still?0:elapsed*(cfg.rate||1));
 }
 async edit(){
  if(this.editing)return this.editing;
  this.editing=new Promise(resolve=>{
   const d=document.createElement('dialog');d.className='portrait-dialog';d.innerHTML='<h2>Draw your face.</h2><p>Five seconds. No artistic qualifications needed.</p><canvas width="640" height="400" aria-label="Draw your face with mouse or touch"></canvas><p id="draw-time" role="status">5 seconds</p><div class="draw-colors">'+DRAW_COLORS.map((c,i)=>'<button data-color="'+i+'" style="background:'+c+'" aria-label="Drawing colour '+(i+1)+'"></button>').join('')+'</div><button id="draw-skip">Skip · make my avatar</button><button id="draw-done">That’s me</button>';
   document.body.append(d);d.showModal();const c=d.querySelector('canvas'),ctx=c.getContext('2d');let strokes=[],stroke=null,color=0,remaining=5,finished=false,timer;
   const redraw=()=>drawPortrait(ctx,{strokes,avatar:this.value.avatar},640,400);redraw();
   const point=e=>{const r=c.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.x)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.y)/r.height))].map(n=>Math.round(n*1000)/1000);};
   c.onpointerdown=e=>{if(strokes.length>=24)return;c.setPointerCapture(e.pointerId);stroke={color,points:[point(e)]};strokes.push(stroke);redraw();};c.onpointermove=e=>{if(stroke&&stroke.points.length<48){stroke.points.push(point(e));redraw();}};c.onpointerup=c.onpointercancel=()=>{stroke=null;};d.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>color=Number(b.dataset.color));
   const done=()=>{if(finished)return;finished=true;clearInterval(timer);this.save();d.close();d.remove();this.editing=null;resolve(this.value);};
   const avatar=()=>{
    clearInterval(timer);let step=0,a={...AVATAR_DEFAULT};
    d.classList.add('avatar-picker');
    d.innerHTML='<h2>Your three-click avatar.</h2><p id="avatar-label" aria-live="polite">1 / 3 · Pick a face shape</p><canvas class="avatar-preview" width="640" height="400" aria-label="Your avatar preview"></canvas><div id="avatar-choices"></div>';
    const choices=[['Round','Long','Soft square'],['Short','Fluffy','Long'],['Just me','Glasses','Hat']],keys=['shape','hair','accessory'];
    const show=()=>{
     drawPortrait(d.querySelector('.avatar-preview').getContext('2d'),{avatar:a},640,400);
     d.querySelector('#avatar-choices').innerHTML=choices[step].map((label,i)=>'<button class="avatar-choice" data-choice="'+i+'"><canvas width="240" height="150" aria-hidden="true"></canvas><span>'+label+'</span></button>').join('');
     d.querySelectorAll('[data-choice]').forEach(b=>{
      drawPortrait(b.querySelector('canvas').getContext('2d'),{avatar:{...a,[keys[step]]:Number(b.dataset.choice)}},240,150);
      b.onclick=()=>{a[keys[step]]=Number(b.dataset.choice);step++;if(step===3){this.value={avatar:a};done();}else{d.querySelector('#avatar-label').textContent=(step+1)+' / 3 · Pick '+(step===1?'hair':'an accessory');show();}};
     });
     d.querySelector('[data-choice]').focus({preventScroll:true});
    };show();
   };
   const finish=()=>{if(strokes.some(s=>s.points.length>1)){this.value={strokes};done();}else avatar();};
   timer=setInterval(()=>{remaining--;d.querySelector('#draw-time').textContent=remaining+' seconds';if(!remaining)finish();},1000);d.querySelector('#draw-done').onclick=finish;d.querySelector('#draw-skip').onclick=avatar;d.oncancel=e=>{e.preventDefault();avatar();};
  });return this.editing;
 }
}
