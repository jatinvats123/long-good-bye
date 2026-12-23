import * as THREE from 'three';
import { Character,SWEATERS } from './character.js';
import { studioEnvironment } from './light.js';
import { damp,clamp,mix,smooth,rounded,merge,ball,tube } from './geo.js';
import { clock,pixel } from './bulbs.js';
import { sunburst,floor,arches,platform,Booth,BOX,cover,curtain,pelmet,sign,digits,ring,podium,television,televisionArm,paperPile,sandwich,handset,wifi,chair,ice,calendar,exitSign,beam,confetti,lacquer,brass } from './props.js';

// The whole show happens on one real 3D stage. Scenes only describe where the
// camera stands, what is lit and which scenery is on. Nothing here decides
// when a scene changes: that always comes from the Inngest workflow.
const base={floor:1,curtain:1,back:0,pelmet:1,sun:1,key:2.45,env:.68,spot:0,house:.5,sign:0,finale:0,ring:0,sam:0,you:1,prize:0,audience:0,exit:0,boxes:1,layout:'wings',tilt:.045};
export const SHOTS={
 lobby:{...base,at:[0,8.7,0],size:[31.4,16.5],tall:[12.6,16.8],sign:1},
 host:{...base,curtain:0,at:[-3.3,5.9,10],tallAt:[-3.7,6.2,10],size:[18.6,12.4],tall:[15.4,12.2],sam:1,you:0,sun:.6,key:1.95,env:.45,spot:.34,house:.0},
 wave:{...base,at:[0,6.9,1],size:[21.5,12.8],tall:[20.6,11.4],sun:.92,spot:.10,house:.3},
 wall:{...base,at:[0,7.5,0],tallAt:[0,9.7,0],size:[20.7,13.0],tall:[15.5,17.2],layout:'wall',pelmet:0,you:0,sun:.34,key:2.4,env:.62,house:.12,floor:.42},
 // The opening: the wall fills the window, and the studio wakes up with it.
 reveal:{...base,at:[0,7.5,0],tallAt:[0,9.7,0],size:[20.3,12.5],tall:[15.2,16.7],layout:'wall',pelmet:0,you:0,sun:.03,rise:.72,key:2.4,env:.62,house:.35,floor:.42},
 hunt:{...base,at:[0,7.5,0],tallAt:[0,9.7,0],size:[20.7,13.0],tall:[15.5,17.2],layout:'wall',pelmet:0,you:0,sun:.04,key:2.1,env:.45,house:0,floor:.18},
 countdown:{...base,at:[0,8.15,0],tallAt:[0,7.7,0],size:[31.6,14.6],tall:[11.6,16.6],pelmet:0,sun:.85,ring:1,house:1},
 spotlight:{...base,back:1,pelmet:1,at:[0,6.3,2],size:[16.5,12.2],tall:[10.4,12.4],sun:.1,key:.28,env:.14,spot:1.05,house:0,audience:1,boxes:0},
 leaving:{...base,back:1,pelmet:1,at:[0,7.0,2],size:[16.5,13.2],tall:[10,14],sun:.1,key:.4,env:.18,spot:.85,house:0,exit:1,boxes:0},
 complete:{...base,at:[0,8.2,0],size:[17.2,17.6],tall:[13.2,16.8],finale:1,prize:1,house:.8,read:{unit:18,width:15.4,top:15.9}},
 recap:{...base,at:[0,7.5,0],tallAt:[0,9.7,0],size:[20.7,13.0],tall:[15.5,17.2],layout:'wall',pelmet:0,you:0,sun:.8,key:2.5,env:.7,house:.6,floor:.7},
 alone:{...base,at:[0,7.6,0],size:[26,13],tall:[12,13.5],sun:0,key:.55,env:.2,spot:.8,house:0,floor:.5},
 expired:{...base,at:[0,7.6,0],size:[26,13],tall:[12,13.5],sun:.05,key:.7,env:.24,spot:.7,house:0,floor:.6}
};
const NUMERIC=Object.keys(base).filter(k=>typeof base[k]==='number');
export const BOX_COLOR={you:'#2f7fd6',muted:'#7f58c9',phone:'#169385',wifi:'#b8641c',polite:'#de6f98',lunch:'#5f9d3d',overachiever:'#dba91b',echo:'#2c93bf',boss:'#56627d',frozen:'#8c98b5',enthusiast:'#d23c2c',last:'#8f6242'};
export const ORDER=['you','muted','phone','wifi','polite','lunch','overachiever','echo','boss','frozen','enthusiast','last'];

export class Show{
 constructor(canvas,{reduced=false}={}){
  this.canvas=canvas;this.reduced=reduced;
  const r=this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance',stencil:false});
  r.shadowMap.enabled=true;r.shadowMap.autoUpdate=false;r.shadowMap.type=THREE.PCFShadowMap;r.toneMapping=THREE.NeutralToneMapping;r.toneMappingExposure=1.02;r.setClearColor('#240903');
  this.scene=new THREE.Scene();this.scene.environment=studioEnvironment(r);this.camera=new THREE.PerspectiveCamera(26,1.6,1,320);
  this.scale=Math.min(devicePixelRatio||1,1.75);this.quality=1;this.times=[];this.shadowEvery=2;this.every=1;
  this.name='lobby';this.p={...SHOTS.lobby};this.eye=null;this.time=0;this.parallax=[0,0];this.pointer=[0,0];this.safe=null;this.slots=[];this.states={};this.lightAt=null;this.hand=null;
  this.build();
 }
 build(){
  const s=this.scene,set=this.set=new THREE.Group();s.add(set);
  this.key=new THREE.DirectionalLight('#fff0dc',2.5);this.key.position.set(-9,18,27);this.key.target.position.set(0,6,0);this.key.castShadow=true;this.key.shadow.mapSize.set(2048,2048);Object.assign(this.key.shadow.camera,{left:-18,right:18,top:12,bottom:-11,near:4,far:62});this.key.shadow.normalBias=.04;this.key.shadow.bias=-.0004;this.key.shadow.radius=3;s.add(this.key,this.key.target);
  this.rim=new THREE.DirectionalLight('#ffbf8a',1.1);this.rim.position.set(12,11,-9);s.add(this.rim);
  this.spot=new THREE.SpotLight('#fff0d0',0,60,.24,.55,0);this.spot.position.set(3,30,20);this.spot.target.position.set(0,5.5,2);s.add(this.spot,this.spot.target);
  this.sun=sunburst();s.add(this.sun.mesh);this.ground=floor();s.add(this.ground.group);
  this.arch=arches();set.add(this.arch.group);this.platform=platform();s.add(this.platform.group);
  this.booths=ORDER.map((id,i)=>{const b=new Booth(BOX_COLOR[id],i);b.id=id;b.group.position.set((i%4<2?-1:1)*30,7.5,0);s.add(b.group);return b;});
  this.sign=sign([{text:'the long',size:1.05,y:.98},{text:'Goodbye',size:2.25,y:-1.18}],{w:11.4,h:4.5,crown:.5});this.sign.group.position.set(0,12.7,1.6);s.add(this.sign.group);
  this.finale=sign([{text:'This meeting could have been',size:.76,y:.92},{text:'an event.',size:1.95,y:-1.25}],{w:14.4,h:4.6});this.finale.group.position.set(0,13,1.6);s.add(this.finale.group);
  this.ring=ring();this.digits=digits();this.digits.group.position.z=.15;this.ring.group.add(this.digits.group);this.ring.group.position.set(0,11.1,-1.6);s.add(this.ring.group);
  this.exit=exitSign();this.exit.group.position.set(0,12.2,.2);s.add(this.exit.group);
  this.front=curtain();this.front.group.position.z=6.6;s.add(this.front.group);this.back=curtain();this.back.group.position.z=-2.2;s.add(this.back.group);
  this.pelmet=pelmet();s.add(this.pelmet);
  // Centre stage
  this.centre=new THREE.Group();this.centre.position.set(0,.68,0);s.add(this.centre);this.desks={};this.label('You');this.youSpot=new THREE.Group();this.youSpot.position.set(0,5.35,1.5);this.youSpot.scale.setScalar(1.42);this.centre.add(this.youSpot);
  this.prize=new THREE.Group();const plinth=new THREE.Mesh(new THREE.CylinderGeometry(1.7,1.9,1.9,40),lacquer('plinth','#8f1712'));plinth.castShadow=plinth.receiveShadow=true;plinth.position.y=.95;const lip=new THREE.Mesh(new THREE.TorusGeometry(1.74,.07,8,60),brass());lip.rotation.x=Math.PI/2;lip.position.y=1.9;this.gift=calendar();this.gift.position.y=4.05;this.prize.add(plinth,lip,this.gift);this.prize.position.set(-5.6,.2,4.2);s.add(this.prize);
  this.lunchbox=sandwich();this.lunchbox.scale.setScalar(1.5);this.lunchbox.rotation.set(-.5,.5,0);this.lunchbox.position.set(0,4.1,3.2);s.add(this.lunchbox);
  // Sam's desk rolls in front of the curtain.
  this.samDesk=new THREE.Group();this.samDesk.position.set(30,.0,10.6);s.add(this.samDesk);const d=podium('Sam',{h:2.3});d.position.z=1.1;this.samDesk.add(d);
  this.beams=[beam(26,.5,4.6,'#ffe2a8',.30),beam(24,.35,3.0,'#ffd08a',.16),beam(24,.35,3.0,'#ffd08a',.16)];this.beams[0].mesh.position.set(1.4,28,5);this.beams[0].mesh.rotation.z=.045;this.beams[1].mesh.position.set(-15,26,3);this.beams[1].mesh.rotation.z=-.42;this.beams[2].mesh.position.set(15,26,3);this.beams[2].mesh.rotation.z=.42;for(const b of this.beams)s.add(b.mesh);
  this.confetti=confetti();s.add(this.confetti.mesh);this.burst=confetti(150);this.burst.uniforms.uBurst.value=1;s.add(this.burst.mesh);
  this.audience=new THREE.Group();s.add(this.audience);
  this.pix={scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(30,BOX.iw/BOX.ih,.1,40),target:new THREE.WebGLRenderTarget(72,58,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:true})};this.pix.scene.environment=s.environment;this.pix.scene.environmentIntensity=.8;this.pix.scene.background=new THREE.Color('#c57a34');const l=new THREE.DirectionalLight('#fff0dc',2.4);l.position.set(-3,5,7);this.pix.scene.add(l);this.pix.camera.position.set(0,-.35,7.4);
 }
 label(text){if(this.labelled===text)return;this.labelled=text;for(const d of Object.values(this.desks))d.visible=false;const d=this.desks[text]??=podium(text);d.position.z=2.3;d.visible=true;this.centre.add(d);}
 character(slot,options={}){return new Character(slot.avatar||{},{sweater:SWEATERS[slot.role]||SWEATERS.you,role:slot.role==='boss'?'boss':'',...options});}
 host(samCanvas){
  if(this.sam)return;this.sam=new Character({hair:0},{role:'sam'});this.sam.group.scale.setScalar(1.42);this.sam.group.position.set(0,5.75,.1);this.samDesk.add(this.sam.group);
  const cards=new THREE.Group();for(let i=0;i<3;i++){const c=new THREE.Mesh(new THREE.BoxGeometry(1.25,.85,.02),new THREE.MeshStandardMaterial({color:i?'#ffe7b0':'#fffaf0',roughness:.8}));c.position.set(i*.03,i*-.025,-i*.03);c.castShadow=true;cards.add(c);}cards.position.set(.0,-2.0,1.30);cards.rotation.set(-.30,.08,.05);this.sam.body.add(cards);this.cards=cards;
  if(samCanvas){this.tv=television(samCanvas,{leg:.95});this.tv.group.scale.setScalar(1.72);this.tv.group.position.set(-7.0,6.7,-.7);this.tv.group.rotation.y=.24;this.samDesk.add(this.tv.group);}
  this.pile=paperPile(47);this.pile.position.set(1.98,2.50,1.95);this.pile.rotation.y=-.12;this.samDesk.add(this.pile);
 }
 // Who you are: a 3D avatar, or a television showing your webcam or drawing.
 you(avatar,canvas){
  const key=canvas?canvas:JSON.stringify(avatar);
  if(this.youKey!==key){this.youKey=key;this.youSpot.clear();this.me=null;this.meTv=null;
   if(canvas){this.meTv=television(canvas);this.meTv.group.scale.setScalar(.92);this.meTv.group.position.set(.05,-.22,.62);this.meTv.group.children.slice(-2).forEach(c=>c.visible=false);this.youSpot.add(this.meTv.group);
    const{upper,arm}=televisionArm();this.meTv.arm=arm;this.youSpot.add(upper,arm);}
   else{this.me=this.character({avatar,role:'you'});this.me.reach=1;this.youSpot.add(this.me.group);}
   this.compile();}
 }
 // Fill the twelve boxes. A slot has {id, role, avatar} or {id, role, canvas}.
 cast(slots){
  this.slots=slots;
  this.booths.forEach((b,i)=>{
   const slot=slots[i],key=slot?(slot.canvas?'screen:':'avatar:')+slot.id+':'+slot.role+JSON.stringify(slot.avatar||0):'';if(b.key===key){if(slot)b.slot=slot;return;}
   b.key=key;b.slot=slot;b.id=slot?.id;b.content.clear();b.actor=null;b.echoes=null;b.token=null;b.pixels=false;b.wifi=b.bread=null;b.screen(slot?.canvas||null);if(!slot)return;
   const extra=o=>{b.content.add(o);return o;};
   if(!slot.canvas){
    b.actor=this.character(slot,{bust:true,detail:.62});const g=b.actor.group,role=slot.role;g.scale.setScalar(.86);g.position.set(0,.36,-.98);
    if(role==='wifi'){b.pixels=true;}else extra(g);
    if(role==='phone'){const turn=new THREE.Group();turn.rotation.z=Math.PI/2;b.content.remove(g);g.scale.setScalar(.80);g.position.set(-.02,-.12,-.98);turn.add(g);extra(turn);b.turned=turn;}
    if(role==='boss'){g.scale.setScalar(.92);g.position.set(0,.22,-.9);const c=extra(chair());c.scale.setScalar(.95);c.position.set(0,-.05,-1.62);}
    if(role==='overachiever'){g.scale.setScalar(.84);g.position.set(-.45,.12,-.75);}
    if(role==='enthusiast'){g.scale.setScalar(.80);g.position.set(0,.18,-.9);}
    if(role==='polite')g.position.x=-.05;
    if(role==='last'){g.scale.setScalar(.60);g.position.set(0,-.06,-1.2);const f=new THREE.Group(),beige=new THREE.MeshStandardMaterial({color:'#dfcfae',roughness:.6}),m=new THREE.Mesh(frameGeometry(3.35,2.72,2.72,2.1),beige);m.castShadow=true;m.position.set(0,.16,-.52);f.add(m);const keys=new THREE.Mesh(new THREE.BoxGeometry(3.35,.14,.7),beige);keys.position.set(0,-1.12,-.18);keys.rotation.x=.22;f.add(keys);extra(f);}
    if(role==='echo'){b.echoes=[-1,1].map(q=>{const e=this.character(slot,{bust:true,detail:.45,shadows:false});e.group.scale.setScalar(.62);e.group.position.set(q*1.46,.50,-1.45);extra(e.group);return e;});}
    if(role==='muted')b.actor.head.add(headset());
    if(role==='lunch'){b.bread=sandwich();b.bread.scale.setScalar(1.05);b.actor.body.add(b.bread);}
   }
   if(slot.role==='phone'){const h=extra(handset());h.scale.set(1.02,1.18,1);h.position.set(0,.18,.0);}
   if(slot.role==='frozen')extra(ice());
   if(slot.role==='wifi'){b.wifi=extra(wifi());b.wifi.position.set(1.45,.92,.14);b.wifi.scale.setScalar(.86);}
  });
  this.guest();this.seat();this.compile();
 }
 guest(){
  const b=this.booths[0];if(this.samGuest)return;const c=this.samGuest=new Character({hair:0},{role:'sam',bust:true,detail:.62});c.group.scale.setScalar(.86);c.group.position.set(0,.30,-.98);b.group.add(c.group);
 }
 seat(){
  // Spotlight audience: the backs of your own heads.
  const faces=this.slots.filter(s=>s&&!s.canvas&&s.role!=='you').slice(0,7),key=JSON.stringify(faces.map(f=>f.avatar))+faces.length;if(this.audienceKey===key)return;this.audienceKey=key;this.audience.clear();this.crowd=[];
  const list=faces.length?faces:['polite','lunch','echo','last','enthusiast','muted','boss'].map(role=>({role,avatar:{shape:0,hair:0,accessory:0}}));
  list.forEach((f,i)=>{const c=this.character(f,{bust:false,detail:.5,shadows:false}),x=(i-(list.length-1)/2);c.group.rotation.y=Math.PI-x*.10;c.group.scale.setScalar(1.02);c.group.position.set(x*2.75,2.35-Math.abs(x)*.05+(i%2)*.22,12.6+(i%2)*.7);this.audience.add(c.group);this.crowd.push(c);});
 }
 // The graphics chip needs a second or two to prepare the set. Resolves once it
 // can be drawn, without holding up the page.
 ready(){
  clearTimeout(this.compiler);const r=this.renderer,x=this.pix,wifi=this.booths.find(b=>b.pixels),jobs=[];
  // Hotel Wi-Fi is drawn into a tiny picture first, which needs materials of its own.
  if(wifi){x.scene.add(wifi.actor.group);r.setRenderTarget(x.target);jobs.push(r.compileAsync(x.scene,x.camera));r.setRenderTarget(null);}
  jobs.push(r.compileAsync(this.scene,this.camera));return Promise.all(jobs);
 }
 compile(){clearTimeout(this.compiler);this.compiler=setTimeout(()=>{try{this.renderer.compile(this.scene,this.camera);}catch{}},0);}
 scene_(name){return SHOTS[name]||SHOTS.lobby;}
 go(name,{cut=false}={}){if(this.name===name&&!cut)return;this.previous=this.name;this.name=name;this.since=0;if(cut||this.reduced){const s=this.scene_(name);for(const k of NUMERIC)this.p[k]=s[k];this.cut=true;}}
 pop(){if(this.reduced)return;this.burst.uniforms.uAge.value=0;this.burst.mesh.visible=true;}
 setPointer(x,y){this.pointer=[x,y];}
 resize(){
  const w=this.canvas.clientWidth||innerWidth,h=this.canvas.clientHeight||innerHeight,k=this.scale*this.quality;if(w===this.w&&h===this.h&&k===this.k)return;this.w=w;this.h=h;this.k=k;this.renderer.setPixelRatio(k);this.renderer.setSize(w,h,false);pixel.value=h*k;this.camera.aspect=w/h;
 }
 // Keep the show smooth on modest graphics chips. `ms` is the time between
 // two drawn frames. Calmer shadows first, then a steady 30 pictures a second,
 // and only then a slightly softer picture.
 tune(ms){
  if(this.locked||document.hidden||this.since<1.2)return;this.times.push(ms);if(this.times.length<36)return;const t=this.times.sort((a,b)=>a-b)[20];this.times=[];
  if(this.every===1){if(t>20){if(this.shadowEvery<4)this.shadowEvery=4;else this.every=2;}}
  else if(t>39&&this.quality>.72)this.quality=Math.max(.72,this.quality-.09);
 }
 layout(){
  const aspect=this.safe?this.safe.width/Math.max(1,this.safe.height):this.camera.aspect,tall=aspect<1.12,kind=this.scene_(this.name).layout,cols=kind==='wall'&&tall?3:4,rows=12/cols;
  this.tall=tall;return i=>{const c=i%cols,r=Math.floor(i/cols),y=(kind==='wall'&&tall?9.7:7.5)+((rows-1)/2-r)*BOX.h;if(kind==='wall')return{x:(c-(cols-1)/2)*BOX.w,y,z:0,turn:0};const q=c<2?-1:1,outer=c===0||c===3;return{x:q*(outer?13.15:8.35),y,z:outer?1.2:0,turn:q*(outer?-.24:-.10)};};
 }
 pose(id,state){this.states[id]=state;}
 frame(dt){
  dt=Math.min(.06,dt);this.time+=dt;this.since=(this.since||0)+dt;clock.value=this.reduced?0:this.time;this.sun.uniforms.uSpin.value=this.reduced?0:1;this.resize();
  const s=this.scene_(this.name),p=this.p,rate=this.cut?1e6:3.1,wait=this.reduced?0:1;
  const awake=s.rise?this.booths.reduce((n,b)=>n+b.on,0)/12:0;
  for(const k of NUMERIC){const to=k==='sun'?mix(s.sun,s.rise||s.sun,awake):s[k];let speed=rate;if(k==='curtain'||k==='back')speed=this.cut?1e6:2.6;p[k]=damp(p[k],to,speed,dt);if(Math.abs(p[k]-to)<.002)p[k]=to;}
  this.move(s,dt);
  const covered=p.curtain<.056;
  this.key.intensity=p.key;this.rim.intensity=p.key*.45;this.scene.environmentIntensity=p.env;this.spot.intensity=p.spot*3.6;this.ground.dim(p.floor);this.sun.uniforms.uDim.value=p.sun;
  const samScene=p.sam>.5;this.spot.target.position.set(0,samScene?5.5:5.2,samScene?11:2);this.beams[0].mesh.position.z=samScene?12:4;this.beams[0].uniforms.uPower.value=(samScene?.20:.32)*clamp(p.spot*1.2);this.beams[1].uniforms.uPower.value=this.beams[2].uniforms.uPower.value=.13*p.house;for(const b of this.beams)b.mesh.visible=b.uniforms.uPower.value>.01;
  if(!this.reduced){this.beams[1].mesh.rotation.z=-.42+.10*Math.sin(this.time*.5);this.beams[2].mesh.rotation.z=.42-.10*Math.sin(this.time*.5+.8);}
  // Scenery flies in and out
  this.front.open(clamp(p.curtain*1.06-.06));this.back.open(clamp((1-p.back)*1.06-.06));this.front.group.visible=p.curtain<.995;this.back.group.visible=p.back>.005&&!covered;
  this.arch.group.visible=!covered&&p.back<.98&&s.layout!=='wall'||!covered&&p.back<.98&&this.since<1.4;this.arch.bulbs.set({power:clamp(p.sun*1.1-.1)});this.platform.bulbs.set({power:clamp(.25+p.sun-p.spot*.2)});
  this.fly(this.sign.group,p.sign,12.7,covered);this.fly(this.finale.group,p.finale,12.9,covered);this.fly(this.ring.group,p.ring,11.1,covered);this.fly(this.exit.group,p.exit,10.9,covered);
  this.prize.visible=p.prize>.01&&!covered;this.prize.scale.setScalar(Math.max(.001,p.prize));this.gift.rotation.y=.28+(this.reduced?0:Math.sin(this.time*.9)*.22);this.gift.position.y=4.05+(this.reduced?0:Math.sin(this.time*1.7)*.08);
  this.samDesk.visible=p.sam>.01;this.samDesk.position.x=mix(27,0,p.sam);this.centre.visible=!covered&&p.you>.02;this.centre.position.y=mix(-9,.68,p.you);this.platform.group.visible=!covered;this.platform.group.position.y=(this.platformY??=this.platform.group.position.y)-3*smooth(0,.8,p.sam);
  this.lunchbox.visible=this.name==='expired';this.audience.visible=p.audience>.02;this.audience.position.y=mix(-5.8,-.8,p.audience);
  this.confetti.mesh.visible=this.name==='complete'&&!this.reduced;if(this.confetti.mesh.visible)this.confetti.uniforms.uAge.value+=dt;else this.confetti.uniforms.uAge.value=0;
  if(this.burst.mesh.visible){this.burst.uniforms.uAge.value+=dt;if(this.burst.uniforms.uAge.value>4)this.burst.mesh.visible=false;}
  this.boxes(s,dt,covered);this.people(dt);this.cut=false;
  this.tick=(this.tick||0)+1;if(this.tick%this.shadowEvery===0||this.since<.1)this.renderer.shadowMap.needsUpdate=true;
  this.renderer.render(this.scene,this.camera);
 }
 fly(g,v,y,covered){g.visible=v>.01&&!covered;const e=1-(1-v)**3;g.position.y=mix(y+15,y,e);if(!this.reduced)g.rotation.z=Math.sin(this.time*1.1)*.006+(1-e)*.05;}
 move(s,dt){
  const safe=this.safe||{x:0,y:0,width:this.w,height:this.h},aspect=safe.width/Math.max(1,safe.height),tall=aspect<1.12,tan=Math.tan(this.camera.fov*Math.PI/360);let size=tall?s.tall:s.size,at=tall&&s.tallAt||s.at;
  // The joke on the sign has to be readable. In the small picture above a phone's
  // controls the camera comes closer, with the sign at the top.
  const unit=s.read&&Math.min(s.read.unit,safe.width/s.read.width),close=Boolean(unit)&&Math.min(safe.width/size[0],safe.height/size[1])<unit;
  if(close){size=[safe.width/unit,safe.height/unit];at=[at[0],s.read.top-size[1]/2,at[2]];}
  this.near=this.cut?Number(close):damp(this.near||0,Number(close),3.1,dt);
  const d=Math.max(size[1]/2/tan*(this.h/safe.height),size[0]/2/(tan*this.camera.aspect)*(this.w/safe.width));
  if(!this.reduced){this.parallax=[damp(this.parallax[0],this.pointer[0],3,dt),damp(this.parallax[1],this.pointer[1],3,dt)];}
  const wall=s.layout==='wall',px=this.parallax[0]*(wall?.9:1.5),py=this.parallax[1]*(wall?.35:.6),eye=new THREE.Vector3(at[0]+px,at[1]+d*s.tilt+py,at[2]+d*Math.cos(s.tilt)),look=new THREE.Vector3(at[0]+px*.10,at[1],at[2]);
  const off=[this.w/2-(safe.x+safe.width/2),this.h/2-(safe.y+safe.height/2)];
  if(!this.eye||this.cut){this.eye=eye.clone();this.look=look.clone();this.off=[...off];if(!this.reduced&&!this.started){this.eye.z+=16;this.eye.y+=5;}this.started=true;}
  const r=2.7;for(const k of['x','y','z']){this.eye[k]=damp(this.eye[k],eye[k],r,dt);this.look[k]=damp(this.look[k],look[k],r,dt);}this.off=this.off.map((v,i)=>damp(v,off[i],r,dt));
  this.camera.position.copy(this.eye);this.camera.lookAt(this.look);this.camera.setViewOffset(this.w,this.h,this.off[0],this.off[1],this.w,this.h);this.camera.updateMatrixWorld();
  // The swagged pelmet frames the top of the picture in every wide shot.
  const zp=8.6,dist=this.eye.z-zp,half=dist*tan,top=this.eye.y+(this.look.y-this.eye.y)*(dist/Math.max(1,this.eye.z-this.look.z)),scale=half*2/45,shift=(this.h/2-this.off[1]-(this.top||0))/(this.h/2),y=top+half*(((this.h/2-(this.top||0))+this.off[1]*-1)/(this.h/2));
  const shown=clamp(this.p.pelmet)*(1-this.near);this.pelmet.position.set(this.eye.x-(this.off[0])/(this.w/2)*half*this.camera.aspect*-1,y+(1-shown)*4*scale,zp);this.pelmet.scale.setScalar(scale);this.pelmet.visible=shown>.02;
 }
 // Beside the podium, whoever talks comes forward until the whole television
 // is in the picture.
 lean(to){
  const safe=this.safe;to.z+=2.6;to.turn*=.35;if(!safe)return;
  // Close enough to be read, even in the small picture above a phone's controls.
  const width=Math.min(clamp(safe.width*.3,122,190),safe.height*.66);to.z=Math.max(to.z,this.camera.position.z-BOX.w*this.h/(2*Math.tan(this.camera.fov*Math.PI/360)*width));
  const v=this.v??=new THREE.Vector3(),at=(x,y)=>{v.set(x,y,to.z+.6).project(this.camera);return[(v.x*.5+.5)*this.w,(-v.y*.5+.5)*this.h];};
  const zero=at(0,to.y)[0],unit=at(1,to.y)[0]-zero,side=Math.sign(to.x),edge=side>0?safe.x+safe.width-8:safe.x+8,limit=(edge-zero)/unit-side*(BOX.w/2+.12);
  to.x=side>0?Math.min(to.x,limit):Math.max(to.x,limit);
  const low=at(to.x,to.y-BOX.h/2-.1)[1]-(safe.y+safe.height-8),high=safe.y+8-at(to.x,to.y+BOX.h/2+.1)[1];to.y+=low>0?low/unit:high>0?-high/unit:0;
 }
 depth(i){return this.booths[i].group.position.z;}
 // Televisions standing clearly in front of their usual place.
 ahead(){return this.scene_(this.name).layout==='wall'?[]:this.booths.flatMap((b,i)=>{const z=b.group.position.z,r=z-b.home>.25&&this.rect(i);if(!r)return[];const m=r.w*.08;return[{box:i,z,x:r.x-m,y:r.y-m,w:r.w+2*m,h:r.h+2*m}];});}
 boxes(s,dt,covered){
  const at=this.layout(),wall=s.layout==='wall',show=!covered&&this.p.boxes>.02;
  this.booths.forEach((b,i)=>{
   const g=b.group,to=at(i),heard=!wall&&Boolean(this.states[b.id]?.voice);b.home=to.z;if(heard)this.lean(to);
   // On a phone they have to pass each other on the way to the wall.
   if(this.name==='reveal'&&this.tall&&this.since<.55)to.z+=(i%4*3+Math.floor(i/4))*.6;
   const fast=this.cut||this.reduced?1e6:heard?7:3.4;g.visible=show;g.position.set(damp(g.position.x,to.x,fast,dt),damp(g.position.y,to.y,fast,dt),damp(g.position.z,to.z,fast,dt));g.rotation.y=damp(g.rotation.y,to.turn,fast,dt);if(!show)return;
   const st=this.states[b.id]||{},a=st.action||'waiting',visitor=i===0&&!wall&&!b.slot?.person,empty=visitor||!b.slot||this.name==='alone'||this.name==='expired';b.content.visible=!empty&&b.on>.5;if(i===0){const on=visitor&&!['alone','expired'].includes(this.name);this.samGuest.group.visible=on;if(on){const party=['countdown','complete'].includes(this.name);this.samGuest.set({mouth:party?'laugh':'speak',raise:[0,party?1:0],wave:.5,brow:.2,look:[.4,-.05]});this.samGuest.pose(this.time,this.reduced?.2:dt);}}if(b.monitor)b.monitor.visible=!empty&&Boolean(b.slot?.canvas);if(b.pixelScreen)b.pixelScreen.visible=!empty&&b.pixels;
   let light=.10,mode=0,power=0;
   if(this.name==='lobby'){light=st.present?1:.86;power=st.present?1:.75;mode=2;}
   else if(this.name==='wave'){light=.8;power=.55;mode=2;}
   else if(this.name==='countdown'||this.name==='complete'){light=1;power=1;mode=1;}
   else if(this.name==='hunt'){light=Math.max(.16,st.near??.16);power=(st.near??0)>.75?.9:.05;mode=(st.near??0)>.75?2:0;if(st.focus){light=1;power=1;}}
   else if(this.name==='reveal'){light=1;power=st.off?0:1;mode=2;}
   else if(this.name==='recap'){light=st.dark?.2:1;power=st.dark?0:1;mode=2;}
   else if(wall){light={waiting:.40,unmute:.78,wave:1,queued:.72,bye:1,leave:.56}[a]??.4;if(b.id==='you')light=.92;power={bye:1,wave:.35,unmute:.15,leave:.28,queued:.12}[a]??0;if(b.id==='you')power=.35;mode=a==='bye'?1:0;if(a==='bye'&&st.voice===null){light=.8;power=.3;mode=0;}if(st.crashed){light=.3+.6*(Math.sin(this.time*31)>.2?1:0);power=light>.5?1:0;}}
   // Whoever is heard gets the bright television.
   if(st.voice){light=1;power=1;mode=1;}
   if(empty&&!visitor)light=this.name==='expired'?.25:.14;if(visitor&&this.name==='lobby'){light=1;power=1;}
   b.off=Boolean(st.off);if(b.off&&this.reduced)b.on=0;b.want=light;b.done=Boolean(st.done)&&wall&&this.name!=='recap';b.bulbs.set({mode,power:damp(b.bulbs.uniforms.uPower.value,power,9,dt)});b.update(dt);
   if(!empty&&b.slot)this.act(b,st,a,dt);
  });
 }
 act(b,st,a,dt){
  // Only pictures that have changed go to the graphics chip.
  if(b.slot.canvas?.fresh){b.screen(b.slot.canvas);b.slot.canvas.fresh=false;}
  if(b.wifi)b.wifi.arcs.forEach((x,i)=>x.material.emissiveIntensity=(Math.floor(this.time*1.6)%4)>i?.9:.02);
  const c=b.actor;if(!c)return;const role=b.slot.role,party=this.name==='countdown'||this.name==='complete',greet=this.name==='lobby'&&st.present||this.name==='recap'&&!st.dark||this.name==='reveal'&&!st.off;
  const n={mouth:'rest',raise:[0,0],wave:.35,look:[0,0],tilt:0,brow:0,lid:0,frozen:false,blink:0,nod:0};
  if(a==='unmute'){n.look=[.45,-.55];n.brow=-.5;}
  if(a==='wave'){n.raise=[0,1];n.mouth='laugh';}
  if(a==='queued'){n.look=[Math.sin(this.time*.7+b.index)*.5,.1];}
  if(a==='bye'){n.mouth=role==='muted'?'speak':'speak';n.raise=[0,1];n.wave=.45;}
  if(a==='leave'){n.look=[0,-.05];}
  if(greet&&(st.waving??Math.sin(this.time*.55+b.index*2)>.55)){n.raise=[0,1];n.mouth='laugh';}
  if(party){n.mouth='laugh';n.raise=[b.index%3===0?1:0,1];n.wave=.7;}
  if(role==='enthusiast'){if(['wave','bye'].includes(a)||party||this.name==='reveal'){n.raise=[1,1];n.wave=1.4;n.mouth=a==='bye'?'speak':'laugh';}else n.brow=.8;c.group.position.y=.18+(this.reduced?0:Math.abs(Math.sin(this.time*(a==='bye'?7:3)))*.07);}
  if(role==='overachiever'){n.raise=[0,1];n.wave=a==='bye'?.4:.05;n.brow=.7;}
  if(role==='boss'){n.brow=-.6;if(n.mouth==='rest')n.mouth='flat';if(a==='wave'||party)n.mouth='rest';n.wave=.1;}
  if(role==='polite'){n.tilt=.12;n.brow=.5;}
  if(role==='last'){n.lid=.34;}
  if(role==='lunch'){n.mouth=a==='bye'?'speak':'chew';n.raise=[0,0];if(['wave'].includes(a))n.raise=[0,1];b.bread.position.set(-.62,-1.12+(this.reduced?0:Math.sin(this.time*4.5)*.03),1.22);b.bread.rotation.set(-.25,.35,.3);if(this.name==='hunt'){b.bread.position.set(-.40,-.86+Math.sin(this.time*9)*.03,1.24);n.brow=.4;}}
  if(role==='frozen'){Object.assign(n,{frozen:true,mouth:'o',lid:.46,raise:[0,a==='waiting'?0:1],wave:0,puppet:.25});if(!b.settled){for(let k=0;k<30;k++)c.pose(1,.05);b.settled=true;}}
  if(this.name==='hunt'&&role!=='lunch'&&role!=='frozen'){n.raise=[0,0];n.mouth='rest';n.look=[Math.sin(this.time*.5+b.index*2)*.6,0];n.brow=.3;if(role==='enthusiast')n.brow=.8;}
  // Mouths follow the recorded line. Copies still waiting to be heard just wave,
  // and hotel Wi-Fi freezes with its mouth open whenever a new picture arrives.
  const v=st.voice,said=v?role==='echo'&&v.t>1.3?0:role==='wifi'?.85:v.level:null;
  if(v){n.mouth='speak';if(role==='frozen'&&v.t<1.45)Object.assign(n,{frozen:false,puppet:null,lid:.1,raise:[0,0]});if(role==='last'){n.raise=[0,1];n.wave=.7;n.lid=.12;}}
  else if(v===null&&n.mouth==='speak'&&role!=='muted')n.mouth=role==='lunch'?'chew':'rest';
  c.set({puppet:null,...n,level:said});
  if(st.crashed)c.group.rotation.z=damp(c.group.rotation.z,-.5,8,dt);else c.group.rotation.z=damp(c.group.rotation.z,0,8,dt);
  if(b.pixels){
   // Hotel Wi-Fi: a new picture only when Inngest's throttle releases one.
   const token=st.frameToken??Math.floor(this.time*.8);if(token!==b.token||!b.pixelScreen){b.token=token;for(let k=0;k<4;k++)c.pose(token*1.3+k*.05,.09);const x=this.pix;x.scene.add(c.group);c.group.scale.setScalar(.95);c.group.position.set(0,.35,0);x.camera.lookAt(0,-.35,0);x.scene.background=b.wallpaper;const r=this.renderer,was=r.shadowMap.enabled;r.setRenderTarget(x.target);r.render(x.scene,x.camera);r.setRenderTarget(null);
    if(!b.pixelScreen){const g=new THREE.ShapeGeometry(rounded(BOX.iw-.02,BOX.ih-.02,.33,0,.02),8);cover(g,BOX.iw,BOX.ih,BOX.iw/BOX.ih,.02);b.pixelScreen=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:x.target.texture}));b.pixelScreen.position.z=.02;b.group.add(b.pixelScreen);}b.pixelScreen.visible=true;}
   return;
  }
  const slow=role==='last'?.55:role==='enthusiast'?1.35:1;c.pose(this.time*slow,this.reduced?.2:dt);
  if(b.echoes)b.echoes.forEach((e,i)=>{const since=v?v.t-1.18*(i+1):v===undefined&&st.echoAt?(Date.now()-st.echoAt)/1000-i-.6:-1,on=since>0&&since<1.3||party&&!v;e.set({...n,raise:on?[0,1]:[0,0],mouth:on?'speak':'rest',level:v&&on?Math.min(1,v.level*(i?4:2)):null});e.pose(this.time-i*.4,this.reduced?.2:dt);});
 }
 people(dt){
  const t=this.time,still=this.reduced?.2:dt;
  if(this.me&&this.centre.visible){
   const m={mouth:'rest',raise:[0,0],wave:.35,look:[this.pointer[0]*.55,-this.pointer[1]*.3],brow:0,tilt:0,lid:0,puppet:null},w=(t%7);
   if(this.name==='lobby'){m.raise=[0,1];m.wave=.42;m.mouth=w<4.4?'laugh':'rest';}
   if(this.name==='wave'){m.raise=[0,1];m.puppet=this.waving>0?null:clamp(this.pointer[0]*1.8,-1,1);m.mouth=this.waving>0?'laugh':'rest';m.wave=.9;m.brow=.3;}
   if(this.name==='countdown'){m.brow=.7;m.mouth=this.count<=1?'laugh':'rest';m.tilt=.04;m.look=[0,.35];}
   if(this.name==='spotlight'){m.raise=[0,1];m.wave=.0;m.puppet=.05;m.mouth='flat';m.brow=1;m.look=[Math.sin(t*1.7)*.75,-.15];}
   if(this.name==='leaving'){m.raise=[0,1];m.wave=.5;m.mouth='speak';m.look=[0,.4];}
   if(this.name==='complete'){m.raise=[1,1];m.wave=.55;m.mouth='laugh';m.brow=.5;}
   if(this.name==='alone'||this.name==='expired'){m.brow=-1;m.mouth='flat';m.lid=.25;m.look=[Math.sin(t*.4)*.6,-.35];}
   this.waving=Math.max(0,(this.waving||0)-dt);this.me.set(m);this.me.pose(t,still);
  }
  if(this.meTv&&this.centre.visible){this.meTv.texture.needsUpdate=true;const up=['lobby','wave','spotlight','leaving','complete'].includes(this.name)?1:0;this.meTv.lift=damp(this.meTv.lift||0,up,6,dt);const swing=this.name==='wave'&&!(this.waving>0)?-clamp(this.pointer[0]*1.8,-1,1)*.55:this.reduced||this.name==='spotlight'?-.05:Math.sin(t*(this.waving>0?11:5.5))*.30;this.meTv.arm.rotation.z=mix(-2.7,swing-.08,this.meTv.lift);this.meTv.group.rotation.z=this.reduced?0:Math.sin(t*(this.waving>0?9:1.4))*(this.waving>0?.05:.012);this.waving=Math.max(0,(this.waving||0)-dt);}
  if(this.sam&&this.samDesk.visible){
   // Four beats, one per durable step: the sponsor, then 3, 12 and 47 items.
   const beat=this.reaction??0,m={mouth:'speak',hold:true,raise:[0,0],look:[-.12,-.02],brow:.2,wave:.15,tilt:0};
   if(beat===0){m.look=[-.7,.05];m.mouth='laugh';m.tilt=.05;}if(beat===1)m.brow=.4;if(beat===2){m.look=[.1,-.75];m.mouth='flat';m.brow=-.4;}if(beat===3){m.raise=[0,1];m.wave=.12;m.mouth='laugh';m.brow=.8;}
   this.sam.set(m);this.sam.pose(t,still);if(this.tv&&this.tvFresh){this.tv.texture.needsUpdate=true;this.tvFresh=false;}
   // He keeps shuffling his cards while the paper piles up beside him.
   if(this.beatWas!==beat){this.beatWas=beat;this.beatAt=t;}const since=t-this.beatAt,busy=still||beat===0||since>.9?0:Math.sin(since/.9*Math.PI);
   this.cards.children.forEach((c,i)=>{c.position.x=i*.03+Math.sin(since*17+i*2.1)*.13*busy;c.rotation.z=Math.sin(since*15+i*1.7)*.10*busy;});
   const sheets=this.items||0;this.sheets=still||sheets<(this.sheets||0)?sheets:damp(this.sheets||0,sheets,5,dt);this.pile.count=Math.round(this.sheets);this.pile.visible=this.pile.count>0;
  }
  if(this.audience.visible)this.crowd.forEach((c,i)=>{c.set({look:[0,.1],tilt:Math.sin(t*.4+i)*.07});c.pose(t+i,still);});
  if(this.ring.group.visible){this.digits.show(clamp(Math.ceil(this.count??3),1,12));this.ring.bulbs.timer(clamp(this.left??1));const k=1+.09*(1-smooth(0,.35,(Math.ceil(this.count??1)-(this.count??1))));this.digits.group.scale.setScalar(this.reduced?1:k);}
 }
 // Where the four corners of a box window land on screen, for the HTML on it.
 corners(i){
  const b=this.booths[i];if(!b||!b.group.visible)return null;const v=this.v??=new THREE.Vector3(),o=[];b.group.updateMatrixWorld();
  for(const[x,y]of[[-1,1],[1,1],[1,-1],[-1,-1]]){v.set(x*BOX.iw/2,y*BOX.ih/2+.02,.5).applyMatrix4(b.group.matrixWorld).project(this.camera);if(v.z>1)return null;o.push([(v.x*.5+.5)*this.w,(-v.y*.5+.5)*this.h]);}
  return o;
 }
 rect(i){const c=this.corners(i);return c&&{x:c[0][0],y:c[0][1],w:c[1][0]-c[0][0],h:c[3][1]-c[0][1]};}
 dispose(){this.renderer.dispose();}
}
function frameGeometry(w,h,iw,ih){const s=rounded(w,h,.22);s.holes.push(rounded(iw,ih,.16));return new THREE.ExtrudeGeometry(s,{depth:.16,bevelEnabled:true,bevelSize:.04,bevelThickness:.04,bevelSegments:2});}
function headset(){
 const g=new THREE.Group(),dark=lacquer('headset','#2b2140'),arc=[];for(let i=0;i<=14;i++){const a=Math.PI*(i/14);arc.push([Math.cos(a)*1.17,Math.sin(a)*1.30-.04,-.05]);}const add=(x,m)=>{const q=new THREE.Mesh(x,m);q.castShadow=true;g.add(q);};
 add(merge([tube(arc,.075,{segments:40}),ball([1.12,-.06,-.02],[.15,.30,.28]),ball([-1.12,-.06,-.02],[.15,.30,.28]),tube([[-1.12,-.22,.10],[-.98,-.62,.62],[-.52,-.72,.98]],.035,{segments:14}),ball([-.48,-.72,1.0],[.13,.09,.09])]),dark);return g;
}
