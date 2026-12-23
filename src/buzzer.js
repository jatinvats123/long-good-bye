// The one big button. Its picture is a real 3D render at four press depths;
// the element itself stays an ordinary HTML button with an ordinary label.
const slot=document.querySelector('#buzzer');
let scene=null,current=null,frames=null,depth=0,target=0,raf=0;
const draw=()=>{
 const canvas=slot.querySelector('canvas');if(!canvas||!frames)return;
 const f=frames[Math.round(depth)]||frames[0],ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(f,0,0);
};
const move=()=>{raf=0;const still=matchMedia('(prefers-reduced-motion: reduce)').matches;depth=still?target:depth+Math.sign(target-depth);draw();if(depth!==target)raf=requestAnimationFrame(move);};
const press=n=>{target=n;if(!raf)raf=requestAnimationFrame(move);};
function paint(){
 if(!current)return;frames=null;
 if(scene)try{frames=scene.renderBuzzer(current.lines,{locked:Boolean(current.locked)});}catch{scene=null;}
 slot.classList.toggle('is-flat',!frames);draw();
}
export const Buzzer={
 // {id, lines:['Leave','meeting'], label, locked, call, press}
 set(next){
  const key=JSON.stringify([next.id,next.lines,next.label,next.locked,next.call]);
  if(current?.key===key){current.press=next.press;return;}
  const focused=slot.contains(document.activeElement);
  current={...next,key};depth=target=0;
  slot.innerHTML='<button class="buzzer" id="'+next.id+'"'+(next.locked?' disabled':'')+'><canvas width="560" height="430" aria-hidden="true"></canvas><span class="buzzer-word"></span></button>';
  const b=slot.firstChild;b.querySelector('.buzzer-word').textContent=next.label||next.lines.join(' ');b.classList.toggle('is-calling',Boolean(next.call)&&!next.locked);
  b.onpointerdown=()=>press(3);b.onpointerup=b.onpointerleave=b.onpointercancel=()=>press(0);
  b.onclick=()=>{press(3);setTimeout(()=>press(0),130);this.sound?.play('press');current?.press?.();};
  paint();if(focused&&!next.locked)b.focus({preventScroll:true});
 },
 clear(){current=null;frames=null;slot.innerHTML='';},
 hit(){if(!slot.querySelector('button:not(:disabled)'))return;press(3);setTimeout(()=>press(0),140);this.sound?.play('press');},
 // Until its 3D picture is ready the button is a flat one, and works all the same.
 async load(module){if(!module)return;try{await Promise.all([document.fonts.load('40px Shrikhand'),document.fonts.load('700 40px Kanit'),module.warm()]);}catch{}scene=module;paint();}
};
