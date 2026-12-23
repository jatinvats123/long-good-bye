import { PARTICIPANTS,CONTEST } from '/shared.js';
import { icon } from './icons.js';

// The twelve names, written on the picture the way every video call does it. On
// the 3D stage each one is pinned to its box; in browsers without 3D the same
// elements form an ordinary grid. Small televisions leave out the "You".
const WHO={muted:'on mute',phone:'on phone',wifi:'hotel Wi-Fi',polite:'too polite',lunch:'at lunch',overachiever:'1 quick thing',echo:'echo room',boss:'manager',frozen:'frozen',enthusiast:'waving',last:'old laptop'};
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const COPIES=[{id:'you',name:'You',color:'#2f7fd6'},...PARTICIPANTS];
export const mediaFrame=(label='Your camera or drawing')=>'<div class="media-frame"><canvas width="320" height="200" aria-label="'+esc(label)+'"></canvas></div>';
const plate=(name,short=name,mark='mic')=>'<div class="tile-plate" data-mark="'+mark+'">'+icon(mark)+'<span class="tile-name">'+esc(name)+'</span><span class="tile-short" aria-hidden="true">'+esc(short)+'</span></div>';
const copyOf=id=>plate('You ('+WHO[id]+')',WHO[id].replace(/^1 /,'').replace(/^./,c=>c.toUpperCase()),id==='muted'?'micOff':'mic');
export function wall({attr='data-id',joined=false}={}){
 return '<div class="wall">'+COPIES.map((t,i)=>'<article class="tile kind-'+t.id+(joined||i===0?' joined':'')+'" '+attr+'="'+t.id+'" data-box="'+i+'" style="--tile:'+t.color+'">'+mediaFrame(t.name)+'<div class="tile-bubble"></div>'+(i?copyOf(t.id):plate('You'))+'</article>').join('')+'</div>';
}
// Beside the podium, box one is Sam's seat. In a public room real visitors sit
// down first, on gold labels, and copies of you keep the remaining seats warm.
const visitor=({name,ghost})=>{const animal=name.split(' ').at(-1);return ghost?plate(animal+' (ghost)',animal,'ghost'):plate(name,animal);};
export function wings(people=[]){
 return '<div class="wall is-wings" aria-hidden="true">'+COPIES.map((t,i)=>{
  const real=people[i],copy=i>0&&!real;
  return '<div class="tile joined'+(real?' is-person':'')+'" data-box="'+i+'"'+(copy?' data-voice="'+t.id+'"':'')+' style="--tile:'+t.color+'">'+(copy?'<div class="tile-bubble"></div>':'')+(real?visitor(real):copy?copyOf(t.id):plate('Sam (host)','Sam'))+'</div>';
 }).join('')+'</div>';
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
// What to do next, written across the stage: there everybody looks first.
const cue=(kind,line,how)=>'<div class="cue '+kind+'" role="status"><strong>'+line+'</strong><span>'+how+'</span></div>';
// Your hand was taken as a question. The room gets less and less patient, and
// tells you how to get out of it.
const TURN=['Yes? Go ahead.','Everybody is listening.','Take your time.','We can do this all day.'];
export const yourTurn=how=>cue('your-turn',TURN[0],esc(how));
// Somebody else did something, and now it concerns you as well.
export const news=(line,how,brief=false)=>cue(brief?'news is-brief':'news',esc(line),esc(how));
export function askAgain(lowered,how){
 const el=document.querySelector('.your-turn strong');if(!el)return;el.since??=performance.now();if(el.nextSibling.textContent!==how)el.nextSibling.textContent=how;
 const n=Math.floor((performance.now()-el.since)/2600),line=lowered?'Okay. Never mind.':TURN[Math.min(n,TURN.length-1)];
 if(el.textContent!==line){el.textContent=line;el.classList.remove('is-new');void el.offsetWidth;el.classList.add('is-new');}
}
// How to wave depends on what you have: a camera, a finger or a mouse.
const MOUSE='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="6" fill="currentColor"/><rect x="11" y="5.6" width="2" height="4.6" rx="1" fill="#ffc53a"/></svg>';
const waveLine=({by,how})=>'<i class="swing">'+(by==='mouse'?MOUSE:icon('palm'))+'</i>'+esc(how);
export const waveCue=wave=>cue('wave-cue','Wave goodbye!',waveLine(wave));
export function changeWave(wave){const el=document.querySelector('.wave-cue span');if(el&&el.by!==wave.by){el.by=wave.by;el.innerHTML=waveLine(wave);}}
// Somebody left the microphone on. Say what to do, and after a while also where.
const HUNT='hunt-cue';
function huntCue(stage,line,next){
 let el=stage.querySelector('.'+HUNT);if(!el){stage.insertAdjacentHTML('beforeend',cue(HUNT,'',''));el=stage.lastElementChild;el.since=performance.now();}
 if(el.said===line+next)return;el.said=line+next;const[big,small]=el.children;big.textContent=line;small.textContent=next;big.classList.remove('is-new');void big.offsetWidth;big.classList.add('is-new');
}
export function whoIsEating(stage,mic,{found,tried}){
 const now=performance.now(),since=now-(stage.querySelector('.'+HUNT)?.since??now),last=Math.max(0,...tried.values()),left=11-tried.size;
 const touch=matchMedia('(hover: none)').matches,how=touch?'Tap the one who is eating.':'Press Mute on the loud one.';
 if(found||mic.muted)return huntCue(stage,found?'Got them!':'Sam found them.',mic.quiet?'Silence. Finally.':'Now nobody make a sound.');
 if(last&&now-last<2200)return huntCue(stage,'Not that one.',left+' left. '+how);
 if(since>8000)return huntCue(stage,'Psst. Look at “At lunch”.',touch?'Tap that one.':'Press Mute on that one.');
 huntCue(stage,'Who is eating?',touch?how:'Move your mouse over the TVs. '+how);
}
// Nothing to do here, so say that as well.
export const almostOut=stage=>huntCue(stage,'Almost out!','Sam is opening the door. You don’t have to do anything.');
export const alone=(name='You')=>'<div class="flat-you">'+mediaFrame(name)+'<span>'+esc(name)+'</span></div>';
