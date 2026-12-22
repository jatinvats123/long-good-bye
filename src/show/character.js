import * as THREE from 'three';
import { bell,smooth,clamp,mix,merge,ball,tube,lock,grid,patch,canvasTexture,normalTexture,damp } from './geo.js';

// Every character is sculpted in code: no downloaded models, no network.
// Geometry is cached per avatar choice and shared by all eleven copies.
export const HAIR=['#4a2c1c','#2a2630','#8a5430'];
const SKIN='#c98d66';
const PI=Math.PI;

const SHAPES=[{x:1,y:1,p:1},{x:.92,y:1.1,p:1},{x:1.03,y:.97,p:.84}];
const fold=(v,p)=>Math.sign(v)*Math.abs(v)**p;
const headWidth=dy=>.95+.075*bell(dy,-.34,.36)-.17*smooth(-.5,-1,dy)-.05*smooth(.35,1,dy);
const headHeight=dy=>dy>0?1.06:.985;
function featureZ(x,y){
 return .055*(bell(x,-.46,.26)+bell(x,.46,.26))*bell(y,-.27,.27)+.05*bell(x,0,.40)*bell(y,-.45,.24)
  -.085*(bell(x,-.34,.23)+bell(x,.34,.23))*bell(y,.07,.22)+.05*bell(x,0,.16)*bell(y,.0,.3)+.04*bell(x,0,.26)*bell(y,-.86,.18);
}
function headPoint(dx,dy,dz,s){
 const a=fold(dx,s.p),b=fold(dy,s.p),x=a*headWidth(b)*s.x,y=b*headHeight(b)*s.y;
 return [x,y,dz>=0?dz**.94*.93+featureZ(x,y/s.y)*Math.min(1,dz*2.2):dz*.96];
}
function faceZ(x,y,s){
 const b=clamp(y/s.y/headHeight(y),-1,1),a=x/s.x/headWidth(b),dx=fold(a,1/s.p),dy=fold(b,1/s.p),dz=Math.sqrt(Math.max(0,1-dx*dx-dy*dy));
 return dz**.94*.93+featureZ(x,y/s.y)*Math.min(1,dz*2.2);
}

function headGeometry(s,detail){
 const g=new THREE.SphereGeometry(1,Math.round(72*detail),Math.round(56*detail)),p=g.attributes.position,colors=[],skin=new THREE.Color('#ffffff'),blush=new THREE.Color('#ff9d86'),shade=new THREE.Color('#d9a592');
 for(let i=0;i<p.count;i++){
  const q=headPoint(p.getX(i),p.getY(i),p.getZ(i),s);p.setXYZ(i,...q);
  const front=smooth(0,.4,q[2]),c=skin.clone().lerp(blush,.5*front*(bell(q[0],-.52,.2)+bell(q[0],.52,.2))*bell(q[1],-.24,.17)).lerp(shade,.55*smooth(-.55,-1,q[1]));colors.push(c.r,c.g,c.b);
 }
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 const parts=[g];
 for(const q of [-1,1]){parts.push(ball([q*.985*s.x,-.03,-.06],[.13,.235,.165],20,[0,q*.35,q*-.14]));}
 // Nose: one soft button, slightly warmer than the face.
 const nose=ball([0,-.165*s.y,faceZ(0,-.165*s.y,s)+.035],[.158,.135,.135],24),n=nose.attributes.position.count,warm=[];for(let i=0;i<n;i++)warm.push(1,.90,.86);nose.setAttribute('color',new THREE.Float32BufferAttribute(warm,3));parts.push(nose);
 // Neck disappears into the collar.
 const neck=new THREE.CylinderGeometry(.34,.40,.62,24,1,true);neck.translate(0,-1.08,-.06);const nc=[];for(let i=0;i<neck.attributes.position.count;i++)nc.push(.80,.70,.66);neck.setAttribute('color',new THREE.Float32BufferAttribute(nc,3));parts.push(neck);
 return merge(parts);
}

// ---- mouth: one topology, several expressions as morph targets ----
const MOUTHS={
 rest:{w:.285,smile:.075,open:.008,y:-.475},
 talk:{w:.25,smile:.04,open:.21,y:-.44},
 laugh:{w:.35,smile:.105,open:.33,y:-.44},
 o:{w:.125,smile:0,open:.24,y:-.41},
 flat:{w:.20,smile:-.02,open:.008,y:-.475},
 chew:{w:.17,smile:.02,open:.09,y:-.47}
};
export const MOUTH_NAMES=Object.keys(MOUTHS).slice(1);
function mouthPart(kind,s){
 const build=e=>{
  const upper=u=>{const c=1-(2*u-1)**2;return e.y*s.y+e.smile*(1-c)-e.smile*.25*c;},lower=u=>upper(u)-e.open*Math.max(0,1-(2*u-1)**2)**.6,X=u=>(2*u-1)*e.w,at=(x,y,o)=>[x,y,faceZ(x,y,s)+o];
  if(kind==='cavity')return grid(6,20,(v,u)=>{const y=mix(upper(u),lower(u),v);return at(X(u),y,.014);});
  if(kind==='teeth')return grid(3,16,(v,u0)=>{const u=.1+.8*u0,h=Math.min(.10,e.open*.42)*Math.max(0,1-(2*u-1)**2)**.35,y=upper(u)-.004-h*v;return at(X(u),y,.026+.012*Math.sin(v*PI));});
  if(kind==='tongue')return grid(4,14,(v,u0)=>{const u=.24+.52*u0,c=Math.sin(u0*PI),lo=lower(u),y=lo+.012+e.open*.30*c*(1-v);return at(X(u),y,.022+.018*Math.sin(v*PI)*c);});
  const line=[];for(let i=0;i<=16;i++){const u=i/16;line.push(at(X(u),upper(u),.02));}for(let i=15;i>0;i--){const u=i/16;line.push(at(X(u),lower(u),.02));}
  return tube(line,.021,{closed:true,segments:56,sides:7,tension:.4});
 };
 const base=build(MOUTHS.rest);base.morphAttributes.position=[];base.morphAttributes.normal=[];
 for(const name of MOUTH_NAMES){const g=build(MOUTHS[name]);base.morphAttributes.position.push(g.attributes.position);base.morphAttributes.normal.push(g.attributes.normal);}
 return base;
}

// ---- hair ----
function scalp(edge,thickness,{rows=26,cols=88,groove=.02,grooves=22,twist=0}={}){
 return grid(rows,cols,(r,c)=>{
  const phi=c*PI*2,front=(1+Math.cos(phi))/2,theta=.02+r*edge(phi,front),dx=Math.sin(theta)*Math.sin(phi),dy=Math.cos(theta),dz=Math.sin(theta)*Math.cos(phi);
  const t=thickness(phi,theta,r,front)+groove*Math.abs(Math.sin(phi*grooves/2+twist*theta))*smooth(.1,.5,theta)*(1-smooth(.92,1,r));
  const k=(r>.93?mix(1,.86,(r-.93)/.07):1);return [dx*(1.0+t)*k,dy*(1.075+t),dz*(.98+t)*k];
 },{closed:true});
}
function hairUnderHat(){
 const parts=[scalp((phi,f)=>1.92-.86*f**1.6,(phi,theta)=>.05+.03*Math.sin(theta),{grooves:30})];
 for(const q of [-1,1]){parts.push(tube([[q*.90,.50,.30],[q*.99,.22,.14],[q*.985,-.10,.10]],.09,{taper:t=>1-.7*t,sides:9}));for(let i=0;i<4;i++)parts.push(tube([[q*(.52+i*.12),.72-i*.05,.74-i*.12],[q*(.68+i*.10),.60-i*.06,.72-i*.16],[q*(.84+i*.05),.40-i*.06,.52-i*.16]],.10,{taper:lock,sides:9}));}
 return merge(parts);
}
function hairShort(){
 // Swept quiff: one solid mass plus layered locks from a side parting.
 const parts=[scalp((phi,f)=>1.78-.82*f**1.6+.10*Math.abs(Math.sin(phi)),(phi,theta)=>.075+.05*Math.cos(theta),{grooves:26,twist:1.4})];
 for(let i=0;i<9;i++){
  const t=i/8,lift=.30-.12*t;
  parts.push(tube([[.60-t*.10,.70+t*.10,.62-t*.52],[.42-t*.18,1.08+lift*.55,.70-t*.62],[-.10-t*.10,1.20+lift*.55,.74-t*.66],[-.62-t*.06,1.00+.05*t,.62-t*.58],[-.92,.62-t*.10,.34-t*.50]],.215,{taper:lock,segments:26,sides:12}));
 }
 parts.push(tube([[.55,.66,.70],[.30,.98,.90],[-.12,1.10,.94],[-.52,.94,.84],[-.74,.66,.66]],.20,{taper:lock,segments:26,sides:12}));
 parts.push(tube([[.60,.72,.58],[.76,.64,.48],[.90,.42,.24],[.97,.10,.02]],.13,{taper:lock,sides:10}));
 for(const q of [-1,1]){parts.push(tube([[q*.90,.50,.26],[q*.985,.22,.12],[q*.985,-.10,.08]],.085,{taper:t=>1-.75*t,sides:9}));}
 return merge(parts);
}
function hairFluffy(detail){
 // Big soft curls. A ring of them follows the hairline so no cap shows.
 const line=phi=>1.98-1.02*((1+Math.cos(phi))/2)**1.5,parts=[scalp(phi=>line(phi)-.16,()=>.04,{groove:0,cols:48,rows:16})],spots=[];
 for(let i=0;i<26;i++){const phi=(i+.5)/26*PI*2;spots.push([line(phi)-.10,phi,i%2?.86:.98]);}
 const golden=PI*(3-Math.sqrt(5));for(let i=0;i<74;i++){const theta=Math.acos(1-(i+.5)/74*1.42),phi=(i*golden)%(PI*2);if(theta<line(phi)-.30)spots.push([theta,phi,1.06]);}
 spots.forEach(([theta,phi,size],n)=>{
  const c=new THREE.Vector3(1.07*Math.sin(theta)*Math.sin(phi),.07+1.13*Math.cos(theta),1.04*Math.sin(theta)*Math.cos(phi)-.02),normal=c.clone().sub(new THREE.Vector3(0,.05,-.03)).normalize(),u=new THREE.Vector3().crossVectors(normal,new THREE.Vector3(.13,1,.07)).normalize(),v=new THREE.Vector3().crossVectors(normal,u),r=.172*size*(1+.12*Math.sin(n*2.7)),phase=n*1.9,pts=[];
  parts.push(ball(c.toArray(),.205*size,Math.max(8,Math.round(12*detail))));
  for(let j=0;j<=12;j++){const t=j/12,a=phase+t*PI*2.6,q=r*(1.05-.72*t);pts.push(c.clone().addScaledVector(u,Math.cos(a)*q).addScaledVector(v,Math.sin(a)*q).addScaledVector(normal,.08+.12*t));}
  parts.push(tube(pts,.088*size,{taper:t=>.62+.38*Math.sin(PI*Math.min(1,t*1.05+.05)),segments:Math.round(18*detail),sides:Math.max(5,Math.round(8*detail))}));
 });
 return merge(parts);
}
function hairLong(hat){
 const parts=[grid(38,96,(r,c)=>{
  // Curtain bob: follows the skull, then falls straight to the shoulders.
  const phi=c*PI*2,f=(1+Math.cos(phi))/2,open=smooth(.80,.94,f),total=2.65-1.95*open,s=r*total,theta=Math.min(1.5,s)+.02,fall=Math.max(0,s-1.48),t=.10+.045*Math.cos(theta)+.03*Math.abs(Math.sin(phi*12))*smooth(.2,.7,theta),flare=1+.05*Math.sin(fall*2.2)-.09*smooth(.9,1.2,fall),k=r>.95?mix(1,.84,(r-.95)/.05):1;
  return [Math.sin(theta)*Math.sin(phi)*(1.03+t)*flare*k,Math.cos(theta)*(1.08+t)-fall,(Math.sin(theta)*Math.cos(phi)*(1.0+t)-.03)*k];
 },{closed:true})];
 for(const q of [-1,1])for(let i=0;i<5;i++){const a=i*.075;if(hat)parts.push(tube([[q*(.62+a*.3),.60-a*.4,.72-a*.5],[q*(.93+a*.1),.25-a,.52-a*.8],[q*1.05,-.42-a,.24-a],[q*(.95-a*.3),-1.10+a*.5,.18-a]],.15,{taper:lock,segments:24,sides:10}));else parts.push(tube([[q*.03,1.20-a*.2,.12+a*2.2],[q*(.36+a*.4),1.10-a*.2,.62+a*1.0],[q*(.78+a*.3),.62-a,.72-a*.6],[q*(1.03+a*.1),.02-a,.42-a*1.1],[q*1.05,-.62-a,.20-a],[q*(.94-a*.3),-1.10+a*.5,.18-a]],.165,{taper:lock,segments:34,sides:11}));}
 return merge(parts);
}
function hairSilver(){
 // Sam: a proud, swept-back television quiff with full sides.
 const parts=[hairShort()];
 for(const q of [-1,1])for(let i=0;i<3;i++)parts.push(tube([[q*(.80+i*.02),.74-i*.12,.50-i*.10],[q*(1.02+i*.01),.52-i*.16,.18-i*.10],[q*1.05,.24-i*.16,-.22],[q*.92,.04-i*.12,-.58]],.13,{taper:lock,sides:10}));
 return merge(parts);
}

// ---- body, sleeves and hands ----
const TORSO=[[-.98,.36,.35],[-1.07,.50,.42],[-1.18,.76,.48],[-1.32,.98,.54],[-1.52,1.09,.60],[-1.86,1.07,.64],[-2.4,1.02,.65],[-3.3,1.03,.66]];
const torsoCurve=new THREE.CatmullRomCurve3(TORSO.map(p=>new THREE.Vector3(...p)),false,'catmullrom',.4);
const torsoTable=torsoCurve.getPoints(80);
function torsoAt(y){for(let i=1;i<torsoTable.length;i++)if(torsoTable[i].x<=y){const a=torsoTable[i-1],b=torsoTable[i],t=(a.x-y)/Math.max(1e-5,a.x-b.x);return [mix(a.y,b.y,t),mix(a.z,b.z,t)];}return [1.18,.66];}
const torsoZ=(x,y)=>{const [w,d]=torsoAt(y);return d*Math.max(0,1-Math.abs(x/w)**2.5)**(1/2.3)-.04;};
function torsoGeometry(bust){
 const end=bust?.80:1;return merge([grid(bust?32:44,56,(r,c)=>{const q=torsoCurve.getPoint(r*end),a=c*PI*2,sx=Math.sin(a),cz=Math.cos(a);return [Math.sign(sx)*Math.abs(sx)**.84*q.y,q.x,Math.sign(cz)*Math.abs(cz)**.9*q.z-.04];},{closed:true})]);
}
function collarGeometry(){const g=new THREE.TorusGeometry(.415,.105,14,44);g.rotateX(PI/2);g.scale(1,1.15,.98);g.translate(0,-1.03,-.05);return g;}
const UPPER=.80,FORE=.72;
function limb(length,a,b){const g=grid(14,24,(r,c)=>{const y=-r*length,q=mix(a,b,r),t=c*PI*2;return [Math.sin(t)*q,y,Math.cos(t)*q];},{closed:true});return merge([g,ball([0,0,0],a,20),ball([0,-length,0],b,20)]);}
function handGeometry(){
 const fat=t=>.92+.10*Math.sin(t*PI);
 const finger=(p,r)=>{const g=tube(p,r,{segments:10,sides:12,taper:fat});return merge([g,ball(p[0],r*.92,12),ball(p.at(-1),r*.92,12)]);};
 return merge([ball([0,-.27,0],[.245,.265,.145],24),finger([[-.165,-.40,.0],[-.205,-.60,.03],[-.225,-.76,.05]],.076),finger([[-.055,-.44,.0],[-.066,-.68,.02],[-.070,-.87,.045]],.081),finger([[.060,-.44,.0],[.072,-.67,.02],[.080,-.85,.045]],.080),finger([[.165,-.39,.0],[.205,-.57,.03],[.232,-.72,.05]],.072),finger([[-.14,-.16,.03],[-.30,-.26,.08],[-.385,-.40,.12]],.085),tube([[0,.06,0],[0,-.12,0]],.155,{sides:16,segments:4})]);
}

// ---- shared textures and materials ----
let textures=null;
function shared(){
 if(textures)return textures;
 const eye=(iris1,iris2)=>canvasTexture(1024,512,(g,w,h)=>{
  const base=g.createRadialGradient(w/2,h/2,40,w/2,h/2,250);base.addColorStop(0,'#fffdf8');base.addColorStop(.7,'#fff9f0');base.addColorStop(1,'#e8cfc4');g.fillStyle=base;g.fillRect(0,0,w,h);
  const x=w/2,y=h/2,R=100;let q=g.createRadialGradient(x,y,R*.2,x,y,R);q.addColorStop(0,iris2);q.addColorStop(.62,iris1);q.addColorStop(.86,'#3a1d10');q.addColorStop(1,'#1d0e0a');g.fillStyle=q;g.beginPath();g.arc(x,y,R,0,PI*2);g.fill();
  g.globalCompositeOperation='lighter';for(let i=0;i<90;i++){const a=i/90*PI*2;g.strokeStyle='rgba(255,190,110,'+(.04+.12*((i*37)%7)/7)+')';g.lineWidth=2.4;g.beginPath();g.moveTo(x+Math.cos(a)*46,y+Math.sin(a)*46);g.lineTo(x+Math.cos(a)*84,y+Math.sin(a)*84);g.stroke();}
  q=g.createRadialGradient(x,y+62,5,x,y+46,62);q.addColorStop(0,'rgba(255,170,90,.55)');q.addColorStop(1,'rgba(255,170,90,0)');g.fillStyle=q;g.beginPath();g.arc(x,y,R*.86,0,PI*2);g.fill();g.globalCompositeOperation='source-over';
  g.fillStyle='#0d0808';g.beginPath();g.arc(x,y,49,0,PI*2);g.fill();
 });
 const knit=normalTexture(128,(x,y)=>{const u=(x*4)%1,v=(y*4)%1,side=u<.5?u*2:(1-u)*2,w=((v+side*.55)%1);return (Math.sin(w*PI)**.7)*(.35+.65*Math.sin(side*PI*.92+.1));},2.4,[15,13]);
 const knitSleeve=knit.clone();knitSleeve.repeat.set(5,4);knitSleeve.needsUpdate=true;
 const rib=normalTexture(64,x=>Math.abs(Math.sin(x*PI*2)),2.2,[26,1]);
 textures={eye:eye('#7a431f','#b8763c'),knit,knitSleeve,rib};return textures;
}
const mats=new Map();
export function mat(key,make){if(!mats.has(key))mats.set(key,make());return mats.get(key);}
// Characters inside the boxes are small on screen, so they use plain standard
// materials; the ones at centre stage get skin sheen and clear-coated eyes.
let small=false;
const physical=(key,options)=>small?mat('small'+key,()=>{const{sheen,sheenColor,sheenRoughness,clearcoat,clearcoatRoughness,...plain}=options;return new THREE.MeshStandardMaterial(plain);}):mat(key,()=>new THREE.MeshPhysicalMaterial(options));
const standard=(key,options)=>mat(key,()=>new THREE.MeshStandardMaterial(options));

const geometryCache=new Map();
const geometry=(key,make)=>{if(!geometryCache.has(key))geometryCache.set(key,make());return geometryCache.get(key);};

function glassesGeometry(kind,s){
 const rims=[],lenses=[],rx=kind==='aviator'?.33:.30,ry=kind==='aviator'?.27:.29,x0=.355,y0=.05;
 for(const q of [-1,1]){
  const pts=[];for(let i=0;i<20;i++){const a=i/20*PI*2,c=Math.cos(a),d=Math.sin(a),drop=kind==='aviator'?(d<0?1.12-.14*c*q*-1:.92):1;pts.push([q*x0+c*rx,y0+d*ry*drop,1.13-.16*Math.abs(q*x0+c*rx)**1.6]);}
  rims.push(tube(pts,kind==='aviator'?.021:.034,{closed:true,segments:60,sides:9}));
  const shape=new THREE.Shape(pts.map(p=>new THREE.Vector2(p[0],p[1]))),g=new THREE.ShapeGeometry(shape,20),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,1.125-.16*Math.abs(p.getX(i))**1.6);g.computeVertexNormals();lenses.push(g);
  rims.push(tube([[q*(x0+rx),y0+.06,.955],[q*.95*s.x,y0+.07,.62],[q*1.05*s.x,y0+.03,-.04]],.022,{sides:8}));
 }
 rims.push(tube([[-.075,y0+.07,1.13],[0,y0+.11,1.165],[.075,y0+.07,1.13]],.022,{sides:8}));
 if(kind==='aviator')rims.push(tube([[-.12,y0+.225,1.115],[0,y0+.235,1.14],[.12,y0+.225,1.115]],.017,{sides:8}));
 return [merge(rims),merge(lenses)];
}
function hatGeometry(){
 const profile=[[0,.80],[.62,.79],[.82,.73],[.90,.62],[1.06,.10],[1.13,-.02],[1.36,-.18],[1.48,-.30],[1.49,-.345],[1.45,-.35],[1.10,-.12],[1.02,-.02]],g=new THREE.LatheGeometry(new THREE.CatmullRomCurve3(profile.map(p=>new THREE.Vector3(p[0],p[1],0)),false,'catmullrom',.15).getPoints(70).map(p=>new THREE.Vector2(Math.max(0,p.x),p.y)),72);g.translate(0,.72,-.03);
 const band=new THREE.TorusGeometry(1.085,.05,10,72);band.rotateX(PI/2);band.scale(1,1.9,1);band.translate(0,.84,-.03);return [g,band];
}

export const SWEATERS={you:'#2f74dc',muted:'#8a62d2',phone:'#1c9a8b',wifi:'#c0702a',polite:'#e47fa6',lunch:'#6bab45',overachiever:'#e2b32a',echo:'#3aa0cc',boss:'#2b3246',frozen:'#93a0bf',enthusiast:'#dc4634',last:'#9b6a46'};

export class Character{
 constructor({shape=0,hair=0,accessory=0}={},{sweater='#2f74dc',role='',detail=1,shadows=true,bust=false}={}){
  small=detail<.9;
  this.bust=bust;
  const t=shared(),s=SHAPES[shape]||SHAPES[0],d=detail,tag=shape+':'+d;this.role=role;this.group=new THREE.Group();this.body=new THREE.Group();this.head=new THREE.Group();this.group.add(this.body);this.body.add(this.head);
  const add=(parent,g,m,cast=shadows)=>{const x=new THREE.Mesh(g,m);x.castShadow=cast;x.receiveShadow=shadows;parent.add(x);return x;};
  const sam=role==='sam',suit=sam||role==='boss',tone=sam?'#dda37e':SKIN,hairColor=sam?'#f1ede4':HAIR[hair]||HAIR[0];
  const skin=physical('skin'+tone,{color:tone,vertexColors:true,roughness:.56,sheen:.55,sheenColor:new THREE.Color('#ff7d55'),sheenRoughness:.45}),skinPlain=physical('skinplain'+tone,{color:tone,roughness:.56,sheen:.5,sheenColor:new THREE.Color('#ff7d55'),sheenRoughness:.45}),lid=physical('lid'+tone,{color:new THREE.Color(tone).multiplyScalar(.93),roughness:.55});
  const hairMat=physical('hair'+hairColor,{color:hairColor,roughness:sam?.40:.46,clearcoat:.22,clearcoatRoughness:.42,side:THREE.DoubleSide});
  add(this.head,geometry('head'+tag,()=>headGeometry(s,d)),skin);
  // Eyes: painted eyeballs, separate lids, fixed catchlights.
  this.eyes=[];const eyeball=geometry('eyeball'+d,()=>{const g=new THREE.SphereGeometry(.238,Math.round(28*d),Math.round(20*d));g.rotateY(-PI/2);return g;}),upper=geometry('lidU',()=>new THREE.SphereGeometry(.256,24,12,0,PI*2,0,PI/2)),lower=geometry('lidL',()=>new THREE.SphereGeometry(.250,24,12,0,PI*2,PI/2,PI/2)),lash=geometry('lash',()=>{const g=new THREE.TorusGeometry(.256,.0135,6,32,PI);g.rotateX(PI/2);return g;});
  const eyeMat=physical('eye',{map:t.eye,roughness:.16,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:.9}),spark=mat('spark',()=>new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false})),lashMat=standard('lash',{color:'#2a1611',roughness:.8});
  for(const q of [-1,1]){
   const e=new THREE.Group();e.position.set(q*.335*s.x,.065*s.y,faceZ(q*.335*s.x,.065*s.y,s)-.118);this.head.add(e);
   const eye=add(e,eyeball,eyeMat,false),u=new THREE.Group(),l=add(e,lower,lid,false);add(u,upper,lid,false);add(u,lash,lashMat,false);e.add(u);
   const c=new THREE.Mesh(geometry('spark',()=>ball([0,0,0],[.034,.038,.012],12)),spark);c.position.set(-.062,.078,.222);e.add(c);const c2=new THREE.Mesh(geometry('spark2',()=>ball([0,0,0],[.015,.016,.008],8)),spark);c2.position.set(.066,-.058,.226);e.add(c2);
   this.eyes.push({group:e,eye,upper:u,lower:l,sparks:[c,c2]});
  }
  const browMat=sam?hairMat:standard('brow'+hairColor,{color:new THREE.Color(hairColor).multiplyScalar(.82),roughness:.7});
  this.brows=[-1,1].map(q=>{const b=add(this.head,geometry('brow'+q+tag+(sam?'s':''),()=>{const pts=[];for(let i=0;i<=6;i++){const k=i/6,x=q*(.155+.36*k)*s.x,y=(.395+.065*Math.sin(k*PI*.85))*s.y;pts.push([x,y,faceZ(x,y,s)+.03]);}return tube(pts,sam?.075:.058,{taper:k=>.55+.55*Math.sin(PI*(.18+.72*k)),segments:20,sides:9});}),browMat,false);return b;});
  this.mouth=[['cavity',standard('cavity',{color:'#5a1a1c',roughness:.8,side:THREE.DoubleSide})],['teeth',physical('teeth',{color:'#fffaf0',roughness:.22,clearcoat:.5,side:THREE.DoubleSide})],['tongue',physical('tongue',{color:'#e0706c',roughness:.4,side:THREE.DoubleSide})],['lips',standard('lips'+tone,{color:sam?'#c4695a':'#a85c49',roughness:.5})]].map(([k,m])=>{const x=add(this.head,geometry('mouth'+k+shape,()=>mouthPart(k,s)),m,false);x.morphTargetInfluences=MOUTH_NAMES.map(()=>0);return x;});
  const capped=accessory===2&&hair===0&&!sam,h=add(this.head,geometry('hair'+(sam?'sam':capped?'cap':hair)+(accessory===2)+':'+d,()=>sam?hairSilver():capped?hairUnderHat():hair===1?hairFluffy(d):hair===2?hairLong(accessory===2):hairShort()),hairMat);h.scale.set(s.x*(shape===2?1.01:1),s.y,1);this.hair=h;
  if(accessory===1||role==='boss'){const kind=role==='boss'?'aviator':'round',[rim,lens]=geometry('glasses'+kind+shape,()=>glassesGeometry(kind,s));add(this.head,rim,kind==='aviator'?physical('gold',{color:'#e7b04a',metalness:1,roughness:.2}):physical('frame',{color:'#e8472f',roughness:.22,clearcoat:1}));const m=add(this.head,lens,kind==='aviator'?physical('lensdark',{color:'#e0702c',roughness:.08,transparent:true,opacity:.62,clearcoat:1,depthWrite:false,side:THREE.DoubleSide}):physical('lens',{color:'#dff3ff',roughness:.05,transparent:true,opacity:.16,clearcoat:1,depthWrite:false,side:THREE.DoubleSide}),false);m.receiveShadow=false;}
  if(accessory===2&&!sam){const [hat,band]=geometry('hat',hatGeometry);const k=new THREE.Group();add(k,hat,standard('hat',{color:'#ffd04a',roughness:.85,normalMap:t.knitSleeve,normalScale:new THREE.Vector2(.25,.25),side:THREE.DoubleSide}));add(k,band,standard('hatband',{color:'#d8432e',roughness:.7}));k.position.y=(s.y-1)*.8+.02;k.rotation.set(-.10,0,.05);this.head.add(k);if(hair===1)h.scale.set(.93,.86,.93);else if(hair===0)h.scale.set(1,.98,.99);else h.scale.set(1,.93,.98);}
  // Clothes
  const cloth=suit?physical('suit'+(sam?'sam':'boss'),{color:sam?'#c42a20':'#2b3246',roughness:.62,sheen:1,sheenColor:new THREE.Color(sam?'#ff8a6a':'#6d80b8'),sheenRoughness:.35}):physical('knit'+sweater,{color:sweater,roughness:.82,normalMap:t.knit,normalScale:new THREE.Vector2(.75,.75),sheen:.7,sheenColor:new THREE.Color(sweater).lerp(new THREE.Color('#ffffff'),.45),sheenRoughness:.6});
  const sleeve=suit?cloth:physical('sleeve'+sweater,{color:sweater,roughness:.82,normalMap:t.knitSleeve,normalScale:new THREE.Vector2(.75,.75),sheen:.7,sheenColor:new THREE.Color(sweater).lerp(new THREE.Color('#ffffff'),.45),sheenRoughness:.6});
  const ribbed=suit?standard('shirt',{color:'#fff8ea',roughness:.6}):standard('rib'+sweater,{color:new THREE.Color(sweater).lerp(new THREE.Color('#ffffff'),.16),roughness:.8,normalMap:t.rib});
  this.torso=add(this.body,geometry('torso'+bust,()=>torsoGeometry(bust)),cloth);add(this.body,geometry('collar',collarGeometry),ribbed);
  if(suit){
   const white=standard('shirtfront',{color:'#fff8ea',roughness:.6,side:THREE.DoubleSide}),satin=physical('satin'+role,{color:sam?'#7c100d':'#3d4763',roughness:.3,clearcoat:.4,side:THREE.DoubleSide});
   add(this.body,geometry('vee',()=>patch([[-.36,-1.12],[.36,-1.12],[.30,-1.5],[.03,-2.45],[-.03,-2.45],[-.30,-1.5]],torsoZ,{offset:.012,curve:false})),white,false);
   for(const q of [-1,1])add(this.body,geometry('lapel'+q,()=>patch([[q*.34,-1.11],[q*.60,-1.24],[q*.70,-1.46],[q*.52,-1.50],[q*.56,-1.62],[q*.05,-2.5],[q*.015,-2.42],[q*.22,-1.62]],torsoZ,{offset:.035,curve:false})),satin,false);
   if(sam){const bow=physical('bow',{color:'#ffc53a',roughness:.35,clearcoat:.5});add(this.body,geometry('bowtie',()=>{const parts=[ball([0,-1.27,torsoZ(0,-1.3)+.10],[.075,.095,.07],16)];for(const q of [-1,1])parts.push(ball([q*.20,-1.27,torsoZ(0,-1.3)+.075],[.165,.145,.062],22,[0,0,q*.12]),ball([q*.315,-1.27,torsoZ(0,-1.3)+.06],[.075,.165,.055],18,[0,0,q*.06]));return merge(parts);}),bow);
    add(this.head,geometry('stache',()=>merge([-1,1].map(q=>tube([[q*-.02,-.325,faceZ(0,-.325,s)+.05],[q*.13,-.345,faceZ(.13,-.345,s)+.07],[q*.29,-.395,faceZ(.29,-.395,s)+.06],[q*.40,-.345,faceZ(.4,-.345,s)+.045],[q*.445,-.255,faceZ(.44,-.255,s)+.035]],.078,{taper:k=>1.05-.92*k**1.5,segments:24,sides:11})))),hairMat);}
   else add(this.body,geometry('tie',()=>merge([patch([[-.075,-1.16],[.075,-1.16],[.055,-1.30],[-.055,-1.30]],torsoZ,{offset:.075,curve:false}),patch([[-.055,-1.31],[.055,-1.31],[.125,-2.3],[0,-2.5],[-.125,-2.3]],torsoZ,{offset:.055,curve:false})])),physical('tie',{color:'#e0412f',roughness:.4,side:THREE.DoubleSide}),false);
  }
  this.arms=[-1,1].map(q=>{
   const shoulder=new THREE.Group(),elbow=new THREE.Group(),wrist=new THREE.Group();shoulder.position.set(q*.90,-1.565,-.03);elbow.position.y=-UPPER;wrist.position.y=-FORE-.06;shoulder.add(elbow);elbow.add(wrist);this.body.add(shoulder);
   add(shoulder,geometry('upper',()=>limb(UPPER,.285,.235)),sleeve);add(elbow,geometry('fore',()=>limb(FORE,.235,.195)),sleeve);
   const cuff=add(elbow,geometry('cuff',()=>{const g=new THREE.TorusGeometry(.165,.062,10,32);g.rotateX(PI/2);g.scale(1,1.5,1);g.translate(0,-FORE-.03,0);return g;}),ribbed);cuff.castShadow=false;
   const hand=add(wrist,geometry('hand',handGeometry),skinPlain);hand.scale.set(q,1,1);wrist.scale.setScalar(1.12);
   return {shoulder,elbow,wrist,side:q,up:0};
  });
  this.state={mouth:'rest',mouthAmount:0,raise:[0,0],wave:0,look:[0,0],tilt:0,blink:0,brow:0,lid:0,frozen:false,level:null};this.phase=Math.random()*10;this.nextBlink=1+Math.random()*4;this.blinkT=9;this.lookNow=[0,0];this.browNow=0;this.lidNow=0;this.pose(0);
 }
 set(next){Object.assign(this.state,next);}
 pose(time,dt=0){
  const s=this.state,t=time+this.phase,instant=dt===0;
  const ease=(a,b,r)=>instant?b:damp(a,b,r,dt);
  if(!s.frozen){
   this.nextBlink-=dt;this.blinkT+=dt;if(this.nextBlink<0){this.blinkT=0;this.nextBlink=2+Math.random()*4.5;}
  }
  const blink=s.frozen?0:this.blinkT<.22?Math.sin(this.blinkT/.22*PI):0;
  this.lookNow=[ease(this.lookNow[0],s.look[0],9),ease(this.lookNow[1],s.look[1],9)];this.browNow=ease(this.browNow,s.brow,10);this.lidNow=ease(this.lidNow,s.lid,12);
  const close=clamp(Math.max(blink,this.lidNow,s.blink));
  for(const e of this.eyes){e.eye.rotation.set(-this.lookNow[1]*.42,this.lookNow[0]*.50,0);e.upper.rotation.x=-mix(.74+this.lookNow[1]*.10,-.42,close);e.lower.rotation.x=mix(.78,.42,close);for(const c of e.sparks)c.visible=close<.55;}
  this.brows.forEach((b,i)=>{b.position.y=this.browNow*.11-close*.018;b.rotation.z=(i?1:-1)*this.browNow*-.05;});
  // Mouth: speech is a loose sum of sines so eleven copies never sync up.
  const heard=s.level!=null,talk=s.mouth==='speak'?heard?clamp(s.level*1.08):clamp(.52+.38*Math.sin(t*13)+.24*Math.sin(t*21.7+1)+.12*Math.sin(t*7.1)):0,chew=s.mouth==='chew'?.5+.5*Math.sin(t*9):0;
  const want={talk:s.mouth==='speak'?talk*.95:0,laugh:s.mouth==='laugh'?.86+.10*Math.sin(t*11):0,o:s.mouth==='o'?1:s.mouth==='speak'?heard?(s.level>.25&&s.level<.6?.3:0):clamp(Math.sin(t*5.3))*.35*(1-talk):0,flat:s.mouth==='flat'?1:0,chew:s.mouth==='chew'?chew:0};
  this.mouth.forEach(m=>MOUTH_NAMES.forEach((k,i)=>{m.morphTargetInfluences[i]=ease(m.morphTargetInfluences[i],want[k],k==='talk'||k==='chew'?26:14);}));
  // Arms
  const w=s.wave;
  this.arms.forEach((a,i)=>{
   a.up=ease(a.up,s.raise[i],8);a.hold=ease(a.hold||0,s.hold?1:0,7);const u=a.up,h=a.hold*(1-u),q=a.side,swing=s.puppet==null?Math.sin(t*(6.5+3*w)+(i?0:.7))*.36*w*u:-s.puppet*(s.puppet*a.side>0?.62:.16)*u,pop=this.bust?smooth(0,.45,u):1;
   a.shoulder.rotation.set(mix(mix(.05,-.10,u),-.42,h),0,q*mix(mix(.13,this.reach?2.26:2.50,u),.10,h)+(s.puppet==null?q*swing*.25:swing*.3));
   a.elbow.rotation.set(mix(mix(-.18,0,u),-1.42,h),0,q*mix(mix(0,this.reach?.66:.52,u),-.42,h)+(s.puppet==null?q*swing:swing));
   a.wrist.rotation.set(mix(0,.25,h),mix(mix(q*1.3,0,u),q*1.9,h),(s.puppet==null?swing*q:swing)*.6);
   a.elbow.visible=!this.bust||u>.04;a.elbow.scale.setScalar(Math.max(.01,pop));a.wrist.visible=u>.02||this.role==='sam'||h>.02;
  });
  const still=s.frozen?0:1,breath=Math.sin(t*1.7)*still;
  this.body.position.y=breath*.012;this.torso.scale.set(1+breath*.004,1,1+breath*.012);
  this.head.rotation.set(-this.lookNow[1]*.16+Math.sin(t*.9)*.014*still+(s.mouth==='speak'?Math.sin(t*6.5)*.028:0)+(s.nod||0),this.lookNow[0]*.30+Math.sin(t*.63)*.03*still,s.tilt+Math.sin(t*.8+1)*.016*still);
  this.head.position.y=(s.mouth==='chew'?chew*-.012:0)+(s.mouth==='laugh'?Math.abs(Math.sin(t*8))*.02:0);
 }
}
// A loose hand, for props that need holding.
export function looseHand(){const m=new THREE.Mesh(geometry('hand',handGeometry),mat('skinplain'+SKIN,()=>new THREE.MeshPhysicalMaterial({color:SKIN,roughness:.56})));m.castShadow=true;return m;}
export function disposeAll(){for(const g of geometryCache.values())for(const x of [g].flat())x.dispose();geometryCache.clear();}
