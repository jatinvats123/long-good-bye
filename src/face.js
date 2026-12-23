import { AVATAR_DEFAULT, DRAW_COLORS } from '/shared.js';
import { drawPortrait } from './portrait.js';
import { shape } from './icons.js';

// A face without a camera: draw it, or pick a cartoon in three clicks. Every
// step has a way back, because a wrong click must never cost you your face.
const SECONDS=10; // to draw. The clock waits for your first line.
const POINTS=48,LINES=24,STEP=.012; // what a room accepts, and how far apart points are
const PARTS=[
 {key:'shape',say:'Pick a face shape',names:['Round','Long','Soft square']},
 {key:'hair',say:'Now some hair',names:['Short','Fluffy','Long']},
 {key:'accessory',say:'Last one. Anything on your face?',names:['Just me','Glasses','Hat']}
];
// The pointer over the canvas is a pencil that draws with its tip.
const PENCIL='url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="0 0 256 256"><path d="'+shape('pencil')+'" fill="#ffc53a" stroke="#3a1206" stroke-width="14" paint-order="stroke"/></svg>')+'") 4 30, crosshair';
const EXAMPLE='<svg class="draw-example" viewBox="0 0 320 200" aria-hidden="true"><path pathLength="1" d="M160 38C196 38 212 66 211 98C210 132 190 160 160 160C130 160 110 132 109 98C108 66 124 38 160 38"/><g><path d="'+shape('pencil')+'" transform="translate(-3 -29) scale(.125)"/></g></svg>';

// Resolves with the new face, or with null for whoever went back. `back` names
// the button that leads there; without one there is nothing to go back to.
// `hurry` receives a function that ends everything at once.
export function chooseFace({lead,back='',hurry}){
 return new Promise(resolve=>{
  const d=document.createElement('dialog');d.className='portrait-dialog';d.setAttribute('aria-labelledby','portrait-title');
  document.body.append(d);
  const $=s=>d.querySelector(s);
  let leave=()=>{},finished=false;
  const finish=face=>{if(finished)return;finished=true;leave();d.close();d.remove();resolve(face);};
  const backKey=(label,go)=>{const b=$('.face-back');if(!label){b.remove();return;}b.innerHTML='<span aria-hidden="true">←</span> '+label;b.onclick=go;};
  const goBack=back?()=>finish(null):null;

  /* ---------- drawing ---------- */

  const sketch=()=>{
   leave();d.classList.remove('avatar-picker');
   d.innerHTML='<h2 id="portrait-title">Draw your face</h2><p class="dialog-lead">'+lead+'</p>'
    +'<div class="canvas-frame is-paper"><canvas width="640" height="400" aria-label="Draw your face here with mouse or touch"></canvas><div class="draw-hint">'+EXAMPLE+'<strong>Draw here</strong></div></div>'
    +'<div class="draw-tools"><div class="draw-colors" role="group" aria-label="Drawing colours">'+DRAW_COLORS.map((c,i)=>'<button data-color="'+i+'" style="--swatch:'+c+'" aria-label="Drawing colour '+(i+1)+'" aria-pressed="'+(i===0)+'"></button>').join('')+'</div><button id="draw-again" disabled>Start over</button><p id="draw-time" role="status">'+SECONDS+' seconds</p></div>'
    +'<div class="dialog-actions is-three"><button class="key is-quiet face-back"></button><button id="draw-skip" class="key is-quiet">Pick a cartoon instead</button><button id="draw-done" class="key is-hot" disabled>That’s me</button></div>';
   const canvas=$('canvas'),ctx=canvas.getContext('2d');canvas.style.cursor=PENCIL;
   let lines=[],line=null,color=0,left=SECONDS,timer=0;
   const face=()=>({strokes:lines.map(({color,points})=>({color,points}))}),drawn=()=>lines.some(l=>l.points.length>1);
   const paint=()=>{
    if(lines.length)drawPortrait(ctx,face(),640,400);else{ctx.fillStyle='#1f5fa8';ctx.fillRect(0,0,640,400);}
    $('.draw-hint').hidden=lines.length>0;$('#draw-again').disabled=!lines.length;$('#draw-done').disabled=!drawn();
   };
   const at=e=>{const r=canvas.getBoundingClientRect();return[(e.clientX-r.x)/r.width,(e.clientY-r.y)/r.height].map(n=>Math.round(Math.max(0,Math.min(1,n))*1000)/1000);};
   const begin=points=>{line={color,points};lines.push(line);};
   // A line that is full goes on in a new one, so the pencil never stops. When all
   // lines are used up, the drawing keeps every second point and has room again.
   const extend=p=>{
    const last=line.points.at(-1);if(Math.hypot(p[0]-last[0],(p[1]-last[1])*.625)<STEP)return;
    if(line.points.length>=POINTS){if(lines.length>=LINES)thin();if(line.points.length>=POINTS)begin([last]);}
    line.points.push(p);
   };
   const thin=()=>{
    const out=[];
    for(const l of lines){
     const points=l.points.filter((_,i)=>i%2===0||i===l.points.length-1),before=out.at(-1),joined=before&&before.color===l.color&&before.points.length+points.length<=POINTS&&String(before.points.at(-1))===String(points[0]);
     if(joined)before.points.push(...points.slice(1));else out.push({color:l.color,points});
    }
    lines=out;line=lines.at(-1);
   };
   const tick=()=>{left--;$('#draw-time').textContent=left+(left===1?' second':' seconds');if(left<=0)done();};
   const done=()=>{if(drawn())finish(face());};
   canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);if(lines.length>=LINES)thin();if(lines.length>=LINES)return;
    begin([at(e)]);timer||=setInterval(tick,1000);paint();
   };
   canvas.onpointermove=e=>{if(line){extend(at(e));paint();}};
   canvas.onpointerup=canvas.onpointercancel=()=>{line=null;};
   d.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>{color=Number(b.dataset.color);d.querySelectorAll('[data-color]').forEach(o=>o.setAttribute('aria-pressed',String(o===b)));});
   $('#draw-again').onclick=()=>{lines=[];line=null;left=SECONDS;clearInterval(timer);timer=0;$('#draw-time').textContent=SECONDS+' seconds';paint();};
   $('#draw-skip').onclick=()=>pick();$('#draw-done').onclick=done;
   backKey(back,goBack);d.oncancel=e=>{e.preventDefault();goBack?.();};
   leave=()=>clearInterval(timer);hurry(()=>finish(drawn()?face():null));paint();
  };

  /* ---------- three clicks ---------- */

  const pick=(step=0,avatar={...AVATAR_DEFAULT})=>{
   leave();leave=()=>{};d.classList.add('avatar-picker');
   const part=PARTS[step],previous=()=>step?pick(step-1,avatar):sketch();
   d.innerHTML='<h2 id="portrait-title">Three clicks to become you</h2><p id="avatar-label" class="dialog-lead" aria-live="polite">'+part.say+'</p>'
    +'<div class="canvas-frame"><canvas class="avatar-preview" width="640" height="400" aria-label="Your avatar preview"></canvas></div>'
    +'<div id="avatar-choices">'+part.names.map((name,i)=>'<button class="avatar-choice" data-choice="'+i+'"><canvas width="240" height="150" aria-hidden="true"></canvas><span>'+name+'</span></button>').join('')+'</div>'
    +'<div class="avatar-steps"><button class="key is-quiet face-back"></button><span>'+(step+1)+' of 3</span></div>';
   drawPortrait($('.avatar-preview').getContext('2d'),{avatar},640,400);
   d.querySelectorAll('[data-choice]').forEach((b,i)=>{
    const next={...avatar,[part.key]:i};drawPortrait(b.querySelector('canvas').getContext('2d'),{avatar:next},240,150);
    b.onclick=()=>step===2?finish({avatar:next}):pick(step+1,next);
   });
   backKey(step?'Back':'Back to drawing',previous);d.oncancel=e=>{e.preventDefault();previous();};
   hurry(()=>finish({avatar}));$('[data-choice]').focus({preventScroll:true});
  };
  sketch();d.showModal();
 });
}
