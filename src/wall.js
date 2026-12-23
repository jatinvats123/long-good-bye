import { PARTICIPANTS,CONTEST } from '/shared.js';

// The twelve name plates. On the 3D stage each one is pinned to its box; in
// browsers without 3D the same elements form an ordinary grid.
const SHORT={you:'You',muted:'On mute',phone:'From phone',wifi:'Hotel Wi-Fi',polite:'Polite',lunch:'Lunch',overachiever:'One thing',echo:'Echo room',boss:'Manager',frozen:'Frozen',enthusiast:'Waving',last:'Old laptop'};
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const COPIES=[{id:'you',name:'You',color:'#2f7fd6'},...PARTICIPANTS];
export const mediaFrame=(label='Your camera or drawing')=>'<div class="media-frame"><canvas width="320" height="200" aria-label="'+esc(label)+'"></canvas></div>';
const plate=(name,short)=>'<div class="tile-plate"><span class="tile-name">'+esc(name)+'</span><span class="tile-short" aria-hidden="true">'+esc(short)+'</span></div>';
export function wall({attr='data-id',joined=false}={}){
 return '<div class="wall">'+COPIES.map((t,i)=>'<article class="tile kind-'+t.id+(joined||i===0?' joined':'')+'" '+attr+'="'+t.id+'" data-box="'+i+'" style="--tile:'+t.color+'">'+mediaFrame(t.name)+'<div class="tile-bubble"></div>'+plate(t.name,SHORT[t.id])+'</article>').join('')+'</div>';
}
// Beside the podium the boxes only need short plates. Box one is Sam's seat.
// In a public room real visitors sit down first, on gold plates, and copies of
// you keep the remaining seats warm.
export function wings(names=null){
 return '<div class="wall is-wings" aria-hidden="true">'+COPIES.map((t,i)=>{const real=names?.[i],name=i===0?'Sam':real||SHORT[t.id];const copy=i>0&&!real;return '<div class="tile joined'+(real?' is-person':'')+'" data-box="'+i+'"'+(copy?' data-voice="'+t.id+'"':'')+' style="--tile:'+t.color+'">'+(copy?'<div class="tile-bubble"></div>':'')+plate(name,name)+'</div>';}).join('')+'</div>';
}
// Put words in a bubble. On a small television it may be wider than the screen
// it belongs to, so it is trimmed to its longest line.
export function words(bubble,line){
 if(!bubble||bubble.textContent===line)return;bubble.textContent=line;bubble.style.width='';
 if(!line||!bubble.closest('.is-small.is-heard'))return;
 const range=document.createRange();range.selectNodeContents(bubble);
 bubble.style.width=Math.ceil(Math.max(...[...range.getClientRects()].map(r=>r.width)))+20+'px';
}
// Beside the podium only the copy being heard gets a speech bubble.
export function spoken(lines){
 for(const el of document.querySelectorAll('[data-voice]')){
  const on=el.dataset.voice===lines.speaking;el.classList.toggle('is-heard',on);words(el.firstElementChild,on?lines.line:'');
 }
}
export const madeFor=()=>'<p class="fine made-for">Made for <a href="'+CONTEST.url+'" target="_blank" rel="noopener">'+CONTEST.name+'</a></p>';
// At the ending your face is still on every television, so say why.
export const offAir=camera=>camera.rerun?'<p class="fine off-air">Camera off. These are reruns.</p>':'';
export const alone=(name='You')=>'<div class="flat-you">'+mediaFrame(name)+'<span>'+esc(name)+'</span></div>';
