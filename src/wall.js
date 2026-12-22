import { PARTICIPANTS,CONTEST } from '/shared.js';

// The twelve name plates. On the 3D stage each one is pinned to its box; in
// browsers without 3D the same elements form an ordinary grid.
const SHORT={you:'You',muted:'On mute',phone:'From phone',wifi:'Hotel Wi-Fi',polite:'Polite',lunch:'Lunch',overachiever:'One thing',echo:'Echo room',boss:'Manager',frozen:'Frozen',enthusiast:'Waving',last:'Old laptop'};
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const COPIES=[{id:'you',name:'You',color:'#2f7fd6'},...PARTICIPANTS];
export const mediaFrame=(label='Your camera or drawing')=>'<div class="media-frame"><canvas width="320" height="200" aria-label="'+esc(label)+'"></canvas></div>';
const plate=(name,short)=>'<div class="tile-plate"><span class="tile-name">'+esc(name)+'</span><span class="tile-short" aria-hidden="true">'+esc(short)+'</span></div>';
export function wall({attr='data-id',joined=false}={}){
 return '<div class="wall">'+COPIES.map((t,i)=>'<article class="tile kind-'+t.id+(joined||i===0?' joined':'')+'" '+attr+'="'+t.id+'" data-box="'+i+'" style="--tile:'+t.color+'">'+mediaFrame(t.name)+'<div class="tile-tech"></div><div class="tile-bubble"></div>'+plate(t.name,SHORT[t.id])+'</article>').join('')+'</div>';
}
// Beside the podium the boxes only need short plates. Box one is Sam's seat.
// In a public room real visitors sit down first, on gold plates, and copies of
// you keep the remaining seats warm.
export function wings(names=null){
 return '<div class="wall is-wings" aria-hidden="true">'+COPIES.map((t,i)=>{const real=names?.[i],name=i===0?'Sam':real||SHORT[t.id];return '<div class="tile joined'+(real?' is-person':'')+'" data-box="'+i+'" style="--tile:'+t.color+'">'+plate(name,name)+'</div>';}).join('')+'</div>';
}
export const madeFor=()=>'<p class="fine made-for">Made for <a href="'+CONTEST.url+'" target="_blank" rel="noopener">'+CONTEST.name+'</a></p>';
export const alone=(name='You')=>'<div class="flat-you">'+mediaFrame(name)+'<span>'+esc(name)+'</span></div>';
