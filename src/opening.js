const icon=(name)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+({camera:'M16 8l6-4v16l-6-4 M2 5h14v14H2z',mic:'M9 4a3 3 0 0 1 6 0v8a3 3 0 0 1-6 0V4 M5 10v2a7 7 0 0 0 14 0v-2 M12 19v4 M8 23h8',phone:'M5 14c4-5 10-5 14 0 M3 14l2 5 4-2-1-5 M21 14l-2 5-4-2 1-5',arrow:'M4 12h16 M14 6l6 6-6 6'})[name]+'"/></svg>';

// Decorative artwork and CSS motion only. This module never sends events or
// advances a meeting; its buttons call the existing scene handlers.
const illustration=`<svg class="exit-illustration" viewBox="0 0 540 520" fill="none" aria-hidden="true">
 <g class="art-spark" stroke="#22241f" stroke-width="3" stroke-linecap="round"><path d="M455 33v26m-13-13h26m-23-10 20 20m0-20-20 20"/><path d="m49 310 5 12 13 4-13 4-5 13-4-13-13-4 13-4 4-12Z" fill="#ed765f"/></g>
 <path d="M112 463c63 15 276 14 341-6" stroke="#22241f" stroke-width="3" stroke-linecap="round"/>
 <path d="M208 451V102h207v349" fill="#22241f" stroke="#22241f" stroke-width="4"/>
 <path d="M221 449V115h180v334" fill="#c9ed9c"/>
 <g class="art-door"><path d="m243 125 134 18v308l-134-13V125Z" fill="#ec745d" stroke="#22241f" stroke-width="4" stroke-linejoin="round"/><path d="m259 147 102 14v105l-102-8V147Z" fill="#f8efcf" stroke="#22241f" stroke-width="3"/><path d="m270 287 79 7v116l-79-7V287Z" stroke="#22241f" stroke-width="3"/><circle cx="353" cy="277" r="7" fill="#22241f"/><path d="m276 193 62 7m-19-23 22 23-22 17" stroke="#22241f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>
 <g transform="rotate(-5 314 79)"><rect x="244" y="47" width="142" height="47" rx="5" fill="#22241f"/><rect x="238" y="41" width="142" height="47" rx="5" fill="#d4f054" stroke="#22241f" stroke-width="3"/><text x="309" y="73" fill="#22241f" text-anchor="middle" font-family="Arial,sans-serif" font-size="28" font-weight="900" letter-spacing="4">EXIT</text></g>
 <path d="M192 373c-18 22-28 47-23 67m12-5-12 7-15-3" stroke="#22241f" stroke-width="10" stroke-linecap="round"/><path d="M239 374c25 24 28 47 28 66m-1 0 19 4" stroke="#22241f" stroke-width="10" stroke-linecap="round"/>
 <g class="art-phone"><path d="M136 204c-19 29-21 92 10 135 24 35 69 55 104 35l17-29-39-28-17 18c-20-7-39-29-44-48l18-15-21-46-28-22Z" fill="#f8efcf" stroke="#22241f" stroke-width="4" stroke-linejoin="round"/><path d="m139 205 28 21 18 46-17 15m43 48 17-18 39 28" stroke="#22241f" stroke-width="3"/><ellipse cx="181" cy="292" rx="15" ry="21" transform="rotate(-25 181 292)" fill="white" stroke="#22241f" stroke-width="3"/><ellipse cx="211" cy="287" rx="15" ry="21" transform="rotate(-25 211 287)" fill="white" stroke="#22241f" stroke-width="3"/><ellipse class="art-pupil" cx="185" cy="293" rx="5" ry="8" fill="#22241f"/><ellipse class="art-pupil" cx="215" cy="289" rx="5" ry="8" fill="#22241f"/><path d="M193 322c9 4 17 2 20-4" stroke="#22241f" stroke-width="3" stroke-linecap="round"/><path d="M238 345c22-9 33-28 46-39" stroke="#22241f" stroke-width="9" stroke-linecap="round"/></g>
 <g class="art-hand"><path d="M284 306c-12-8-18-21-18-35v-29c0-8 11-8 11 0v13-40c0-9 12-9 12 0v35-49c0-8 12-8 12 0v50-39c0-8 12-8 12 0v46l8-14c5-8 16-2 11 7l-14 35c-7 17-22 29-34 20Z" fill="#f8efcf" stroke="#22241f" stroke-width="3.5" stroke-linejoin="round"/><path d="m262 205-11-8m48-16 1-11m31 28 10-8" stroke="#22241f" stroke-width="3" stroke-linecap="round"/></g>
 <g class="art-bubble"><path d="M71 73h118c16 0 25 9 25 24v38c0 14-9 24-25 24h-24l-23 25 2-25H71c-15 0-24-10-24-24V97c0-15 9-24 24-24Z" fill="#22241f"/><path d="M65 67h118c16 0 25 9 25 24v38c0 14-9 24-25 24h-24l-23 25 2-25H65c-15 0-24-10-24-24V91c0-15 9-24 24-24Z" fill="#d4f054" stroke="#22241f" stroke-width="3"/><text x="124" y="103" text-anchor="middle" fill="#22241f" font-family="Arial,sans-serif" font-weight="800" font-size="19">one quick</text><text x="124" y="129" text-anchor="middle" fill="#22241f" font-family="Arial,sans-serif" font-weight="800" font-size="19">thing…</text></g>
 <path d="M76 198c-37 14-42 58-17 80m-18-5 20 8 3-22" stroke="#22241f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="m445 350 12 4 9-9 1 13 12 5-12 4-2 13-8-10-13 2 7-11-6-11Z" fill="#d4f054" stroke="#22241f" stroke-width="3"/>
</svg>`;

export function openingMarkup({room=false,camera=false,waiting=false,rejected=false}={}){
 const unavailable=waiting||rejected;
 return `<section class="goodbye-opening" aria-labelledby="opening-title">
  <div class="opening-eyebrow"><span class="opening-dot"></span> THE MEETING IS OVER. THE GOODBYES AREN’T.</div>
  <div class="opening-grid"><div class="opening-copy">
   <p class="opening-kicker">THE LONG</p><h1 id="opening-title" aria-label="The Long Goodbye"><span class="opening-good">GOOD</span><span class="opening-bye">BYE<span class="opening-period">.</span><span class="eventually-sticker">eventually.</span></span></h1>
   <p class="opening-description">One meeting. Twelve versions of you.<br>Just try to leave.</p>
   ${rejected?'<h2 class="opening-rejection">One you per meeting.</h2><p class="opening-notice">Your other tab is already here. Please use that tab.</p>':''}
   <div class="opening-cta"><button class="opening-leave" id="opening-leave" ${unavailable?'disabled':''} ${waiting?'aria-busy="true"':''}>${icon('phone')}<span>${rejected?'Your other tab has a seat':waiting?'Finding your seat…':'Leave meeting'}</span>${icon('arrow')}</button><span class="opening-annotation">← famous last words</span></div>
   <div class="opening-options"><button id="opening-camera" class="opening-option" aria-pressed="${camera}" ${unavailable?'disabled':''}>${icon('camera')}<span>${camera?'Camera on':'Use my camera'}</span></button><button id="opening-record" class="opening-option" ${unavailable?'disabled':''}>${icon('mic')}<span>Record my bye</span></button></div>
   <p class="opening-privacy"><span></span> Camera optional. Your footage stays on your device.</p>
  </div><div class="opening-art">${illustration}<div class="opening-self"><div class="opening-self-title"><i></i> YOU, STILL HERE <span>↗</span></div><div class="media-frame"><canvas width="320" height="200" data-opening-self aria-label="Your private camera preview or your own drawing"></canvas></div><span class="opening-self-note">no, you hang up first.</span></div><span class="opening-art-caption">A VERY QUICK SYNC™</span></div></div>
  <div class="opening-bottom"><span class="opening-fineprint">A small exercise in social obligations.</span><div class="opening-links">${room&&!unavailable?'<button id="room-draw">Draw / change my face</button><button id="room-link">Copy join link ↗</button>':''}${room?'<button id="private-room">Private meeting ↗</button>':'<a href="/">Join the public meeting ↗</a>'}</div></div>
 </section>`;
}

export function bindOpening(root,{leave,camera,record,getCamera,error=()=>{}}){
 const button=root.querySelector('#opening-leave');
 if(button&&!button.disabled)button.onclick=async()=>{
  button.disabled=true;button.setAttribute('aria-busy','true');button.querySelector('span').textContent='Attempting to leave…';root.classList.add('departure-requested');
  try{await leave();}catch(e){error(e.message);}finally{if(button.isConnected&&document.body.dataset.phase==='lobby'){button.disabled=false;button.removeAttribute('aria-busy');button.querySelector('span').textContent='Leave meeting';root.classList.remove('departure-requested');}}
 };
 const cameraButton=root.querySelector('#opening-camera');
 if(cameraButton&&!cameraButton.disabled)cameraButton.onclick=async()=>{cameraButton.disabled=true;try{await camera();if(cameraButton.isConnected){const active=getCamera();cameraButton.setAttribute('aria-pressed',String(active));cameraButton.querySelector('span').textContent=active?'Camera on':'Use my camera';}}catch(e){error(e.message);}finally{cameraButton.disabled=false;}};
 const recordButton=root.querySelector('#opening-record');if(recordButton&&!recordButton.disabled)recordButton.onclick=()=>record();
}
