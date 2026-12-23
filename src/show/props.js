import * as THREE from 'three';
import { grid,merge,ball,tube,rounded,roundedBox,canvasTexture,smooth,clamp,mix } from './geo.js';
import { mat,looseHand } from './character.js';
import { Bulbs,around,clock } from './bulbs.js';
import { lettering,outline,textLines } from './letters.js';

const PI=Math.PI;
export const COLOR={red:'#c9211a',deep:'#8f1712',wine:'#5f0f0b',orange:'#ee7d1c',gold:'#ffc53a',cream:'#fff1cf',brown:'#5a200d',ink:'#2c0c05'};
export const lacquer=(key,color,extra={})=>mat('lacquer'+key,()=>new THREE.MeshPhysicalMaterial({color,roughness:.34,clearcoat:.75,clearcoatRoughness:.18,...extra}));
export const brass=()=>mat('brass',()=>new THREE.MeshStandardMaterial({color:'#ffc24a',metalness:.62,roughness:.27,emissive:'#a85a08',emissiveIntensity:.22}));
const plain=(key,options)=>mat('plain'+key,()=>new THREE.MeshStandardMaterial(options));
const add=(parent,geometry,material,{cast=true,receive=true}={})=>{const m=new THREE.Mesh(geometry,material);m.castShadow=cast;m.receiveShadow=receive;parent.add(m);return m;};
const cache=new Map(),geo=(k,f)=>{if(!cache.has(k))cache.set(k,f());return cache.get(k);};

// ---- backdrop, floor and arches ----
export function sunburst(){
 const uniforms={uTime:clock,uDim:{value:1},uSpin:{value:1}};
 const m=new THREE.Mesh(new THREE.PlaneGeometry(110,64),new THREE.ShaderMaterial({uniforms,depthWrite:false,vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 p;uniform float uTime,uDim,uSpin;void main(){vec3 wine=vec3(.075,.010,.005);
  float a=atan(p.y+2.,p.x)/6.2831853*28.+uTime*.10*uSpin,r=length(p+vec2(0.,2.))/34.,w=fwidth(a);float s=abs(fract(a)-.5);float ray=smoothstep(.25-w,.25+w,s);
  vec3 one=mix(vec3(1.,.47,.055),vec3(.83,.15,.035),smoothstep(.05,1.,r)),two=mix(vec3(1.,.66,.13),vec3(.95,.30,.04),smoothstep(.05,1.,r));
  vec3 c=mix(one,two,ray);c+=vec3(.30,.20,.06)*exp(-r*r*14.);c*=1.-.45*smoothstep(.45,1.25,r);float lum=dot(c,vec3(.3,.6,.1));gl_FragColor=vec4(mix(wine*(.35+1.5*lum),c,uDim),1.);
  #include <colorspace_fragment>
  }`}));m.position.set(0,8,-15);m.renderOrder=-10;return{mesh:m,uniforms};
}
export function floor(){
 const g=new THREE.Group(),t=canvasTexture(1024,1024,(x,w)=>{
  x.fillStyle='#7a2a12';x.fillRect(0,0,w,w);const c=w/2;
  for(const[r,color]of[[512,'#6b2410'],[470,'#d9531a'],[424,'#f0a32c'],[380,'#fbe3ae'],[344,'#c4321a'],[296,'#8f1712'],[252,'#f0a32c'],[214,'#fbe3ae'],[182,'#b52a16'],[150,'#7c1a0e']]){x.fillStyle=color;x.beginPath();x.arc(c,c,r,0,PI*2);x.fill();}
 });
 const surface=new THREE.MeshStandardMaterial({map:t,roughness:.30,metalness:.05,envMapIntensity:.8}),disc=add(g,new THREE.CircleGeometry(30,96),surface,{cast:false});disc.rotation.x=-PI/2;disc.position.z=-1;
 const outer=new THREE.MeshStandardMaterial({color:'#6b2410',roughness:.4}),far=add(g,new THREE.PlaneGeometry(160,90),outer,{cast:false});far.rotation.x=-PI/2;far.position.y=-.02;
 // A low curved wall hides the seam between floor and sky.
 const wall=lacquer('riser','#a31c12',{side:THREE.DoubleSide}),riser=add(g,grid(1,72,(r,c)=>{const a=(c-.5)*PI*.86;return[Math.sin(a)*34,3.3*(1-r),14-Math.cos(a)*28];}),wall,{cast:false}),lip=add(g,tube(Array.from({length:25},(_,i)=>{const a=(i/24-.5)*PI*.86;return[Math.sin(a)*34,3.35,14-Math.cos(a)*28];}),.16,{segments:96,sides:8}),brass(),{cast:false});
 return{group:g,dim(v){surface.color.setScalar(v);outer.color.set('#6b2410').multiplyScalar(v);wall.color.set('#a31c12').multiplyScalar(v);}};
}
export function arches(){
 const g=new THREE.Group(),bands=[['#7d130e',8.9,7.9,-.2],['#d9271e',8.0,7.0,-1.1],['#f0861d',7.1,6.15,-2.0],['#ffc53a',6.25,5.35,-2.9],['#fff1cf',5.45,4.65,-3.8]];
 for(const[color,R,r,z]of bands){
  const s=new THREE.Shape();s.moveTo(-R,0);s.lineTo(-R,5.2);s.absarc(0,5.2,R,PI,0,true);s.lineTo(R,0);s.lineTo(r,0);s.lineTo(r,5.2);s.absarc(0,5.2,r,0,PI,false);s.lineTo(-r,0);s.closePath();
  const a=add(g,new THREE.ExtrudeGeometry(s,{depth:.7,bevelEnabled:true,bevelSize:.07,bevelThickness:.09,bevelSegments:3,curveSegments:48}),lacquer('arch'+color,color,{emissive:color,emissiveIntensity:color==='#fff1cf'?.42:color==='#ffc53a'?.34:.24}));a.position.z=z-4;
 }
 const pts=[];const R=8.4;for(let y=.4;y<5.1;y+=.62)pts.push([-R,y,0]);for(let i=0;i<=43;i++){const a=PI-i/43*PI;pts.push([Math.cos(a)*R,5.2+Math.sin(a)*R,0]);}for(let y=4.9;y>.3;y-=.62)pts.push([R,y,0]);
 const bulbs=new Bulbs(pts,{size:.14,mode:1});bulbs.group.position.z=-3.42;g.add(bulbs.group);return{group:g,bulbs};
}
export function platform(){
 const g=new THREE.Group(),steps=[[7.4,.0,.34],[6.5,.34,.34]];
 for(const[r,y,h]of steps){const p=add(g,new THREE.LatheGeometry([[0,h],[r-.10,h],[r-.02,h-.03],[r,h-.10],[r,0]].map(q=>new THREE.Vector2(...q)),96),lacquer('step'+y,y?'#a51d15':'#6f130e'));p.position.y=y;const ring=add(g,new THREE.TorusGeometry(r+.01,.045,8,120),brass(),{cast:false});ring.rotation.x=PI/2;ring.position.y=y+h-.10;}
 const pts=[];for(let i=0;i<=40;i++){const a=PI*(.06+.88*i/40);pts.push([Math.cos(a)*7.44,.14,Math.sin(a)*7.44]);}const bulbs=new Bulbs(pts,{size:.09,mode:1,glow:.8});g.add(bulbs.group);return{group:g,bulbs};
}

// ---- the twelve boxes ----
export const BOX={w:5.0,h:4.15,iw:4.34,ih:3.46,d:1.85};
const wallpapers=[
 (x,w,h,a)=>{for(let j=0;j<7;j++)for(let i=0;i<9;i++){const cx=(i+(j%2?.5:0))*w/8,cy=j*h/6;for(const[r,o]of[[46,.16],[32,.14],[18,.22]]){x.fillStyle=a+Math.round(o*255).toString(16).padStart(2,'0');x.beginPath();x.arc(cx,cy,r,0,PI*2);x.fill();}}},
 (x,w,h,a)=>{x.translate(w/2,h*.55);for(let i=0;i<24;i++){x.fillStyle=a+(i%2?'34':'08');x.beginPath();x.moveTo(0,0);x.arc(0,0,w,i/24*PI*2,(i+1)/24*PI*2);x.fill();}},
 (x,w,h,a)=>{x.lineWidth=20;for(let j=-1;j<8;j++){x.strokeStyle=a+(j%2?'38':'1c');x.beginPath();for(let i=0;i<=40;i++){const px=i/40*w,py=j*h/6+Math.sin(i/40*PI*6)*22+20;i?x.lineTo(px,py):x.moveTo(px,py);}x.stroke();}},
 (x,w,h,a)=>{for(let j=0;j<5;j++)for(let i=0;i<7;i++){const cx=(i+(j%2?.5:0))*w/6,cy=j*h/4;x.fillStyle=a+'30';for(let k=0;k<6;k++){const q=k/6*PI*2;x.beginPath();x.ellipse(cx+Math.cos(q)*24,cy+Math.sin(q)*24,20,13,q,0,PI*2);x.fill();}x.fillStyle=a+'55';x.beginPath();x.arc(cx,cy,12,0,PI*2);x.fill();}},
 (x,w,h,a)=>{for(let i=0;i<14;i++){x.fillStyle=a+(i%2?'2c':'0a');x.fillRect(i*w/14,0,w/14,h);}}
];
function interior(color,pattern){
 const hex=new THREE.Color(color),light='#'+hex.clone().lerp(new THREE.Color('#ffffff'),.62).getHexString();
 return canvasTexture(640,512,(x,w,h)=>{x.fillStyle='#'+hex.getHexString();x.fillRect(0,0,w,h);x.save();wallpapers[pattern%wallpapers.length](x,w,h,light);x.restore();const g=x.createRadialGradient(w/2,h*.42,30,w/2,h*.5,w*.62);g.addColorStop(0,'rgba(255,244,214,.36)');g.addColorStop(.5,'rgba(255,240,200,.02)');g.addColorStop(1,'rgba(20,4,0,.55)');x.fillStyle=g;x.fillRect(0,0,w,h);});
}
export class Booth{
 constructor(color,index){
  const g=this.group=new THREE.Group();this.index=index;this.content=new THREE.Group();g.add(this.content);
  add(g,geo('frame',()=>{const s=roundedBox(BOX.w-.06,BOX.h-.06,.62,.5,.09,[{w:BOX.iw,h:BOX.ih,r:.34,y:.02}],10);return s;}),lacquer('frame','#b01d15'));
  add(g,geo('trim',()=>{const s=roundedBox(BOX.iw+.16,BOX.ih+.16,.12,.42,.035,[{w:BOX.iw-.02,h:BOX.ih-.02,r:.33}],10);s.translate(0,.02,.33);return s;}),brass(),{cast:false});
  // One open box: back wall and sides share the wallpaper, sides fall into shade.
  const map=interior(color,index),back=add(g,geo('back',()=>new THREE.PlaneGeometry(BOX.iw+.1,BOX.ih+.1)),new THREE.MeshStandardMaterial({map,roughness:.85,emissive:'#ffffff',emissiveMap:map,emissiveIntensity:.32}),{cast:false});back.position.set(0,.02,-BOX.d);
  this.wallpaper=map;const side=new THREE.Color(color).multiplyScalar(.86);add(g,geo('sides',()=>grid(3,56,(r,c)=>{const s=rounded(BOX.iw+.04,BOX.ih+.04,.36),p=s.getPointAt(c%1);return[p.x,p.y+.02,-.1-r*(BOX.d-.1)];})),new THREE.MeshStandardMaterial({color:side,roughness:.8,side:THREE.DoubleSide,emissive:side,emissiveIntensity:.34}));
  // Front ledge carries the name plate; the plate text is real, selectable HTML.
  add(g,geo('ledge',()=>{const s=roundedBox(BOX.iw+.1,.74,.44,.10,.05);s.translate(0,-BOX.ih/2+.37,.20);return s;}),lacquer('ledge','#7c130d'));
  add(g,geo('plate',()=>{const s=roundedBox(BOX.iw-.26,.56,.06,.10,.02);s.translate(0,-BOX.ih/2+.38,.46);return s;}),plain('plate',{color:'#fff1cf',roughness:.55}),{cast:false});
  this.bulbs=new Bulbs(around(rounded(BOX.iw+.42,BOX.ih+.42,.52,0,.02),.47,.40),{size:.082,mode:0,power:0});g.add(this.bulbs.group);
  this.glass=new THREE.Mesh(geo('glass',()=>new THREE.ShapeGeometry(rounded(BOX.iw,BOX.ih,.34,0,.02),8)),new THREE.MeshBasicMaterial({color:'#1a0502',transparent:true,opacity:.7,depthWrite:false}));this.glass.position.z=.30;this.glass.renderOrder=3;g.add(this.glass);
  this.light=0;this.want=0;this.star=this.badge();g.add(this.star);this.on=1;this.off=false;this.tube=tube_();this.tube.uniforms.uSeed.value=index*7.3;g.add(this.tube.mesh);
 }
 badge(){
  const g=new THREE.Group();add(g,geo('badge',()=>{const s=new THREE.Shape();for(let i=0;i<=48;i++){const a=i/48*PI*2,r=.46+.055*Math.cos(a*12);i?s.lineTo(Math.cos(a)*r,Math.sin(a)*r):s.moveTo(Math.cos(a)*r,Math.sin(a)*r);}return new THREE.ExtrudeGeometry(s,{depth:.10,bevelEnabled:true,bevelSize:.03,bevelThickness:.03,bevelSegments:2});}),lacquer('badge','#ffc53a'));
  const t=add(g,geo('bye',()=>{const s=lettering('bye!',.33,{depth:.05,bevel:.008});s.translate(0,-.10,.13);s.rotateZ(.10);return s;}),plain('byeText',{color:'#8f1712',roughness:.5}),{cast:false});t.receiveShadow=false;g.position.set(BOX.iw/2-.16,BOX.ih/2-.10,.42);g.scale.setScalar(0);return g;
 }
 // The local webcam or a drawing, shown on the box's own back-lit screen.
 screen(canvas){
  if(!canvas){if(this.monitor)this.monitor.visible=false;return;}
  if(!this.monitor){const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;const g=new THREE.ShapeGeometry(rounded(BOX.iw-.02,BOX.ih-.02,.33,0,.02),8);cover(g,BOX.iw,BOX.ih,1.6,.02);this.monitor=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:t,toneMapped:false}));this.monitor.position.z=.02;this.group.add(this.monitor);}
  if(this.monitor.material.map.image!==canvas)this.monitor.material.map.image=canvas;this.monitor.visible=true;this.monitor.material.map.needsUpdate=true;
 }
 update(dt){
  // Switched off, the picture shrinks to a line. Switched on, it opens from one.
  this.on=clamp(this.on+(this.off?-dt/.22:dt/.55));this.tube.uniforms.uOn.value=this.on;this.tube.mesh.visible=this.on<1;
  this.light+=(this.want-this.light)*(1-Math.exp(-9*dt));this.glass.material.opacity=.84*(1-this.light);this.glass.visible=this.light<.985;const k=this.done?1:0,s=this.star.scale.x+(k-this.star.scale.x)*(1-Math.exp(-10*dt));this.star.scale.setScalar(s);this.star.visible=s>.01;}
}
// A dark picture tube, and the moment it comes on: a bright line, then snow, then
// whatever is behind it, a webcam or a 3D copy.
function tube_(){
 const uniforms={uOn:{value:1},uSeed:{value:0},uTime:clock},mesh=new THREE.Mesh(geo('tube',()=>{const g=new THREE.ShapeGeometry(rounded(BOX.iw,BOX.ih,.34,0,.02),8);cover(g,BOX.iw,BOX.ih,BOX.iw/BOX.ih,.02);return g;}),new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform float uOn,uSeed,uTime;varying vec2 u;
 float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
 void main(){vec2 p=abs(u*2.-1.);
  float line=smoothstep(0.,.20,uOn),open=smoothstep(.18,.46,uOn),clear=smoothstep(.46,1.,uOn);
  float tall=mix(.012,1.1,open*open),in_=(1.-smoothstep(line*1.1-.04,line*1.1+.01,p.x))*(1.-smoothstep(tall,tall+.05,p.y))*step(.001,uOn);
  float snow=noise(floor(u*vec2(128.,104.))+floor(uTime*30.)*vec2(.37,1.71)+uSeed);
  vec3 dead=vec3(.026,.012,.010)+vec3(.085,.055,.042)*smoothstep(.62,0.,distance(u,vec2(.27,.84)));
  vec3 lit=mix(vec3(1.,.96,.84),vec3(snow)*vec3(.92,.96,1.),open);
  gl_FragColor=vec4(mix(dead,lit,in_),1.-clear*in_);
  #include <colorspace_fragment>
 }`}));mesh.position.z=.31;mesh.renderOrder=4;mesh.visible=false;return{mesh,uniforms};
}
// UVs that crop a picture of the given aspect to fill the shape.
export function cover(g,w,h,aspect,cy=0){const p=g.attributes.position,u=g.attributes.uv,box=w/h,sx=box<aspect?box/aspect:1,sy=box<aspect?1:aspect/box;for(let i=0;i<p.count;i++)u.setXY(i,.5+p.getX(i)/w*sx,.5+(p.getY(i)-cy)/h*sy);u.needsUpdate=true;}

// ---- curtain ----
export function curtain(){
 const g=new THREE.Group(),W=27,H=24,velvet=new THREE.MeshPhysicalMaterial({color:'#a81510',roughness:.78,sheen:1,sheenColor:new THREE.Color('#ff5a3c'),sheenRoughness:.32,side:THREE.DoubleSide}),halves=[];
 const fold=u=>.42*Math.sin(u*PI*2*15)+.16*Math.sin(u*PI*2*23+1.3)+.08*Math.sin(u*PI*2*41);
 for(const q of[-1,1]){
  const h=new THREE.Group(),m=add(h,grid(26,300,(r,c)=>{const y=H*(1-r),wob=1+.18*Math.sin(c*31)*r;return[q*c*W,y,fold(c)*wob+.12*Math.sin(r*4+c*9)];}),velvet);m.castShadow=false;
  add(h,grid(2,300,(r,c)=>{const y=.95-r*.55,v=1-y/H,wob=1+.18*Math.sin(c*31)*v;return[q*c*W,y,fold(c)*wob+.12*Math.sin(v*4+c*9)+.07];}),plain('fringe',{color:'#f2b13c',roughness:.5,metalness:.25,side:THREE.DoubleSide}),{cast:false});h.userData.side=q;h.position.x=0;halves.push(h);g.add(h);
 }
 // Each half hangs from the outer edge, so opening squeezes its folds outward.
 return{group:g,open(v){const k=mix(1,.20,v);for(const h of halves){const q=h.userData.side;h.scale.x=k;h.position.x=q*W*(1-k)*1.0;h.visible=true;}}};
}
export function pelmet(){
 const g=new THREE.Group(),velvet=new THREE.MeshPhysicalMaterial({color:'#8c100c',roughness:.75,sheen:1,sheenColor:new THREE.Color('#ff5a3c'),sheenRoughness:.35,side:THREE.DoubleSide}),gold=plain('fringe2',{color:'#ffc04a',roughness:.45,metalness:.35,side:THREE.DoubleSide}),swags=[],fringe=[],n=27,w=5.4;
 for(let i=0;i<n;i++){const x=(i-(n-1)/2)*w*.94,z=i%2?.32:0,drop=u=>1.15+1.5*Math.sin(PI*u)**.8;
  swags.push(grid(26,34,(r,c)=>{const s=Math.sin(PI*c);return[x+(c-.5)*w,-r*drop(c),z+.55*s*Math.sin(r*PI*.55)+.13*Math.sin(r*PI*2*4.5)*s+.05];}));
  fringe.push(grid(2,34,(r,c)=>{const s=Math.sin(PI*c);return[x+(c-.5)*w,-drop(c)-r*.42+.02,z+.55*s*Math.sin(PI*.55)+.06+r*.02];}));}
 add(g,merge(swags),velvet,{cast:false});add(g,merge(fringe),gold,{cast:false});const rail=add(g,roundedBox(150,.7,.9,.12,.06),lacquer('rail','#74300f'),{cast:false});rail.position.set(0,.28,.2);return g;
}

// ---- signs ----
export function sign(lines,{w,h,crown=0,mode=1,letter='#fff4d6'}={}){
 const g=new THREE.Group(),shape=(W,H,r)=>{const s=new THREE.Shape(),l=W/2,b=H/2;s.moveTo(-l+r,-b);s.lineTo(l-r,-b);s.absarc(l-r,-b+r,r,-PI/2,0);s.lineTo(l,b-r);s.absarc(l-r,b-r,r,0,PI/2);if(crown){const k=W*.30;s.lineTo(k,b);s.bezierCurveTo(k*.72,b,k*.62,b+crown,0,b+crown);s.bezierCurveTo(-k*.62,b+crown,-k*.72,b,-k,b);}s.lineTo(-l+r,b);s.absarc(-l+r,b-r,r,PI/2,PI);s.lineTo(-l,-b+r);s.absarc(-l+r,-b+r,r,PI,PI*1.5);return s;};
 const slab=(s,d,m,z,b=.06)=>{const x=add(g,new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:3,curveSegments:24}),m);x.position.z=z;return x;};
 slab(shape(w,h,.62),.5,lacquer('signEdge','#6d0f0b'),-.6);slab(shape(w-.16,h-.16,.56),.06,brass(),-.02,.03);slab(shape(w-.95,h-.95,.32),.05,lacquer('signFace','#c4221a'),.06,.03);
 const bulbs=new Bulbs(around(shape(w-.55,h-.55,.44),.52,.14),{size:.105,mode});g.add(bulbs.group);
 const face=add(g,textLines(lines,{depth:.26,bevel:.045}),mat('letters'+letter,()=>new THREE.MeshPhysicalMaterial({color:letter,roughness:.32,clearcoat:.6,emissive:letter,emissiveIntensity:.16})));face.position.z=.20;
 const back=add(g,merge(lines.map(l=>{const o=outline(l.text,l.size,.13);o.translate(l.x||0,l.y,0);return o;})),plain('letterEdge',{color:'#470906',roughness:.6}),{cast:false});back.position.set(.05,-.06,.11);
 return{group:g,bulbs};
}
export function digits(){
 const g=new THREE.Group(),gold=mat('digit',()=>new THREE.MeshPhysicalMaterial({color:'#ffc53a',roughness:.24,clearcoat:.8,metalness:.15})),list=[];
 for(let n=0;n<=12;n++){const q=n>9?3.6:5.2,m=add(g,lettering(String(n),q,{depth:.7,bevel:.10}),gold);m.geometry.computeBoundingBox();const b=m.geometry.boundingBox;m.position.y=-(b.min.y+b.max.y)/2;const e=add(m,outline(String(n),q,.24),plain('letterEdge',{}),{cast:false});e.position.set(.05,-.07,-.10);m.visible=false;list.push(m);}
 return{group:g,show(n){list.forEach((m,i)=>m.visible=i===n);}};
}
export function ring(){
 const g=new THREE.Group();add(g,new THREE.TorusGeometry(3.65,.42,20,96),lacquer('ring','#b01d15'));for(const r of[3.22,4.08]){const t=add(g,new THREE.TorusGeometry(r,.055,8,96),brass(),{cast:false});t.position.z=.18;}
 const disc=add(g,new THREE.CircleGeometry(3.4,64),lacquer('disc','#5a0d09'),{cast:false});disc.position.z=-.25;
 const pts=[];for(let i=0;i<36;i++){const a=PI/2-i/36*PI*2;pts.push([Math.cos(a)*3.65,Math.sin(a)*3.65,.44]);}const bulbs=new Bulbs(pts,{size:.17,mode:4});g.add(bulbs.group);return{group:g,bulbs};
}

// ---- furniture ----
export function podium(label,{color='#b01d15',w=5.6,h=2.5}={}){
 const g=new THREE.Group(),arc=(R,H,y0,k=1)=>grid(1,48,(r,c)=>{const a=(c-.5)*PI*.92*k;return[Math.sin(a)*R*w/5.6,y0+H*(1-r),Math.cos(a)*R*.62];});
 add(g,arc(2.62,h,0),lacquer('podium'+color,color,{side:THREE.DoubleSide}));
 // Fluting, like a radio cabinet.
 const ribs=[];for(let i=0;i<=34;i++){const a=(i/34-.5)*PI*.90;if(Math.abs(a)<.62)continue;const b=new THREE.CylinderGeometry(.045,.045,h-.55,6);b.translate(Math.sin(a)*2.65*w/5.6,h/2,Math.cos(a)*2.65*.62);ribs.push(b);}add(g,merge(ribs),brass(),{cast:false});
 const slab=(R,H,y,m)=>{const s=new THREE.Shape();for(let i=0;i<=40;i++){const a=(i/40-.5)*PI;const x=Math.sin(a)*R*w/5.6,z=Math.cos(a)*R*.62;i?s.lineTo(x,-z):s.moveTo(x,-z);}s.closePath();const e=new THREE.ExtrudeGeometry(s,{depth:H,bevelEnabled:true,bevelSize:.05,bevelThickness:.05,bevelSegments:2});e.rotateX(-PI/2);e.scale(1,1,1);const t=add(g,e,m);t.position.y=y;return t;};
 slab(2.95,.20,h-.02,lacquer('podiumTop','#fff1cf'));slab(2.98,.05,h-.11,brass());slab(2.75,.16,.0,brass());
 const plate=add(g,(()=>{const p=new THREE.ExtrudeGeometry(rounded(2.7,1.25,.28),{depth:.08,bevelEnabled:true,bevelSize:.04,bevelThickness:.03,bevelSegments:2});return p;})(),brass());plate.position.set(0,h*.5,2.62*.62-.02);
 const t=add(g,lettering(label,label.length>3?.82:.98,{depth:.12,bevel:.025}),plain('podiumText',{color:'#8f1712',roughness:.45}));t.position.set(0,h*.5-(label.length>3?.29:.36),2.62*.62+.10);return g;
}
export function television(canvas,{leg=2.6}={}){
 const g=new THREE.Group();add(g,roundedBox(4.5,3.5,2.0,.5,.14),lacquer('tv','#e8741c'));const bezel=add(g,roundedBox(3.5,2.8,.2,.42,.05,[{w:3.0,h:2.3,r:.40}]),plain('bezel',{color:'#2c0c05',roughness:.4}));bezel.position.set(-.35,.05,1.0);
 const s=new THREE.ShapeGeometry(rounded(3.04,2.34,.40),10);cover(s,3.04,2.34,canvas.width/canvas.height);const p=s.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,.10-.05*(p.getX(i)/1.5)**2-.05*(p.getY(i)/1.17)**2);const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;const m=new THREE.Mesh(s,new THREE.MeshBasicMaterial({map:t,toneMapped:false}));m.position.set(-.35,.05,1.10);g.add(m);
 for(let i=0;i<2;i++){const k=add(g,new THREE.CylinderGeometry(.19,.22,.22,24),brass());k.rotation.x=PI/2;k.position.set(1.76,.95-i*.62,1.08);}
 const slots=[];for(let i=0;i<5;i++){const b=roundedBox(.46,.055,.04,.02,.01);b.translate(1.76,-.35-i*.16,1.02);slots.push(b);}add(g,merge(slots),plain('bezel',{}),{cast:false});
 for(const q of[-1,1]){add(g,tube([[q*.12,1.7,-.2],[q*1.25,3.0,-.3]],.032,{segments:6,sides:6}),brass());add(g,ball([q*1.25,3.0,-.3],.085,10),brass());}
 const stand=add(g,new THREE.CylinderGeometry(.18,.24,leg,16),brass());stand.position.y=-1.7-leg/2;const foot=add(g,new THREE.CylinderGeometry(1.25,1.35,.18,40),brass());foot.position.y=-1.65-leg;return{group:g,texture:t,screen:m};
}
// Its one arm: fixed at the shoulder, waving from the elbow.
export function televisionArm(){
 const blue=lacquer('tvSleeve','#2f74dc'),mesh=geometry=>{const m=new THREE.Mesh(geometry,blue);m.castShadow=true;return m;};
 const upper=mesh(tube([[-1.3,.10,0],[-.55,-.16,.02],[0,0,0]],.25,{segments:16,sides:14})),arm=new THREE.Group();
 const sleeve=mesh(tube([[0,0,0],[.05,.55,.02],[0,1.12,0]],.25,{segments:16,sides:14})),cuff=mesh(new THREE.TorusGeometry(.23,.09,10,24)),hand=looseHand();
 cuff.rotation.x=Math.PI/2;cuff.position.y=1.16;hand.rotation.z=Math.PI;hand.scale.setScalar(1.25);hand.position.y=1.22;
 arm.add(sleeve,cuff,hand);upper.position.set(2.72,-.72,.3);arm.position.copy(upper.position);return{upper,arm};
}
// The agenda on paper: one sheet per item, dealt from the bottom up.
export function paperPile(sheets){
 const m=new THREE.InstancedMesh(roundedBox(1.28,.92,.034,.04,.006),plain('sheet',{color:'#fff6e0',roughness:.85}),sheets),o=new THREE.Object3D(),tint=new THREE.Color();
 for(let i=0;i<sheets;i++){const r=k=>((Math.sin(i*k)*43758.5453)%1+1)%1;o.position.set((r(12.9)-.5)*.13+Math.sin(i*.21)*.05,.02+i*.042,(r(78.2)-.5)*.10);o.rotation.set(-PI/2,0,(r(37.7)-.5)*.34);o.updateMatrix();m.setMatrixAt(i,o.matrix);m.setColorAt(i,tint.set(i%7===3?'#ffd98a':i%5===2?'#ffe9bf':'#fff8e8'));}
 m.count=0;m.castShadow=m.receiveShadow=true;m.frustumCulled=false;return m;
}
export function sandwich(){
 const g=new THREE.Group(),tri=(s,h,b,z,m)=>{const q=new THREE.Shape([[-s,-s*.55],[s,-s*.55],[0,s*.62]].map(p=>new THREE.Vector2(...p))),e=new THREE.ExtrudeGeometry(q,{depth:h,bevelEnabled:true,bevelSize:b,bevelThickness:b*.6,bevelSegments:3});e.translate(0,0,z);add(g,e,m);};
 const crust=plain('crust',{color:'#e0a55a',roughness:.8});tri(.46,.10,.06,-.20,crust);tri(.52,.03,.03,-.06,plain('lettuce',{color:'#7ec64a',roughness:.6}));tri(.49,.04,.02,.0,plain('tomato',{color:'#e84a33',roughness:.4}));tri(.51,.02,.03,.06,plain('cheese',{color:'#ffd04a',roughness:.5}));tri(.46,.10,.06,.14,crust);
 const h=looseHand();h.scale.set(.62,.62,.62);h.rotation.set(-.5,0,PI);h.position.set(.02,-.62,.22);g.add(h);return g;
}
export function handset(){
 const g=new THREE.Group();add(g,roundedBox(4.0,2.55,.24,.32,.06,[{w:3.45,h:2.2,r:.12}]),plain('phone',{color:'#20242c',roughness:.25,metalness:.4}));add(g,ball([-1.86,0,.14],.07,12),plain('button',{color:'#8b93a5',roughness:.3}));return g;
}
export function wifi(){
 const g=new THREE.Group(),m=mat('wifi',()=>new THREE.MeshStandardMaterial({color:'#fff1cf',emissive:'#ffc53a',emissiveIntensity:.35,roughness:.5}));g.arcs=[];
 for(let i=1;i<=3;i++){const a=new THREE.Mesh(new THREE.TorusGeometry(.20*i,.05,8,24,PI*.55),m.clone());a.rotation.z=PI*.225;g.add(a);g.arcs.push(a);}g.add(new THREE.Mesh(new THREE.SphereGeometry(.075,12,10),m));return g;
}
export function chair(){
 const g=new THREE.Group(),leather=lacquer('leather','#5a200d',{roughness:.45});add(g,roundedBox(3.1,3.9,.5,.7,.16),leather);const studs=[];for(let j=0;j<4;j++)for(let i=0;i<4-(j%2);i++)studs.push(ball([(i-(3-(j%2))/2)*.75,j*.8-1.0,.30],.07,8));add(g,merge(studs),brass(),{cast:false});return g;
}
export function ice(){
 const g=new THREE.Group(),m=mat('ice',()=>new THREE.MeshPhysicalMaterial({color:'#dff3ff',roughness:.12,transparent:true,opacity:.62,clearcoat:1,emissive:'#7db7e8',emissiveIntensity:.14})),parts=[];
 const rnd=i=>{const v=Math.sin(i*127.1)*43758.5;return v-Math.floor(v);};for(let i=0;i<17;i++){const x=(i/16-.5)*(BOX.iw-.35),l=.35+.75*rnd(i),c=new THREE.ConeGeometry(.12+.05*rnd(i+9),l,7);c.rotateX(PI);c.translate(x,BOX.ih/2-l/2+.03,-.15-.5*rnd(i+4));parts.push(c);}add(g,merge(parts),m,{cast:false});return g;
}
export function calendar(){
 const g=new THREE.Group();add(g,roundedBox(3.4,3.7,.5,.28,.09),plain('paper',{color:'#fffaf0',roughness:.7}));const top=add(g,roundedBox(3.44,1.0,.56,.26,.08),lacquer('calTop','#d9271e'));top.position.y=1.38;
 for(const q of[-1,1]){const r=add(g,new THREE.TorusGeometry(.2,.06,10,24),brass());r.rotation.y=PI/2;r.position.set(q*.95,1.95,.1);}
 const a=add(g,lettering('Mon',.72,{depth:.06,bevel:.012}),plain('calWhite',{color:'#fff1cf',roughness:.5}),{cast:false});a.position.set(0,1.12,.29);const b=add(g,lettering('9',2.1,{depth:.12,bevel:.03}),plain('calInk',{color:'#8f1712',roughness:.5}),{cast:false});b.position.set(0,-1.35,.26);
 const ribbon=lacquer('ribbon','#ffc53a');for(const q of[-1,1])add(g,ball([q*.42,2.35,.12],[.42,.26,.16],20,[0,0,q*.35]),ribbon);add(g,ball([0,2.3,.18],.17,16),ribbon);return g;
}
export function exitSign(){
 const g=new THREE.Group();add(g,roundedBox(4.6,1.7,.5,.24,.07),lacquer('exit','#2c0c05'));const glow=mat('exitText',()=>new THREE.MeshStandardMaterial({color:'#ffdf8a',emissive:'#ffb52e',emissiveIntensity:1.1})),t=add(g,lettering('Exit',1.2,{depth:.08,bevel:.02}),glow,{cast:false});t.position.set(0,-.42,.26);for(const q of[-1,1])add(g,tube([[q*1.6,.8,0],[q*1.6,8,0]],.05,{segments:2,sides:6}),brass(),{cast:false});return{group:g,glow};
}

// ---- light you can see ----
export function beam(length,top,bottom,color='#ffe2a8',power=.34){
 const g=new THREE.CylinderGeometry(top,bottom,length,40,1,true);g.translate(0,-length/2,0);const uniforms={uColor:{value:new THREE.Color(color)},uPower:{value:power},uLength:{value:length}};
 const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:THREE.BackSide,blending:THREE.AdditiveBlending,vertexShader:'varying float y;varying vec3 n;varying vec3 v;void main(){y=position.y;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'uniform vec3 uColor;uniform float uPower,uLength;varying float y;varying vec3 n;varying vec3 v;void main(){float e=pow(abs(dot(normalize(n),normalize(v))),1.8);float f=smoothstep(0.,.10,-y/uLength)*(1.-.72*(-y/uLength));gl_FragColor=vec4(uColor*e*f*uPower,1.);\n#include <colorspace_fragment>\n}'}));m.renderOrder=6;return{mesh:m,uniforms};
}
export function confetti(count=420){
 const g=new THREE.PlaneGeometry(.17,.26),seed=new Float32Array(count*4),color=new Float32Array(count*3),palette=['#ffc53a','#d9271e','#fff1cf','#2f7fd6','#2fa58c','#f0861d','#e47fa6'].map(c=>new THREE.Color(c));
 for(let i=0;i<count;i++){for(let k=0;k<4;k++)seed[i*4+k]=Math.random();const c=palette[i%palette.length];color.set([c.r,c.g,c.b],i*3);}
 const geometry=new THREE.InstancedBufferGeometry();geometry.index=g.index;geometry.attributes.position=g.attributes.position;geometry.setAttribute('seed',new THREE.InstancedBufferAttribute(seed,4));geometry.setAttribute('tint',new THREE.InstancedBufferAttribute(color,3));geometry.instanceCount=count;
 const uniforms={uAge:{value:0},uBurst:{value:0}},m=new THREE.Mesh(geometry,new THREE.ShaderMaterial({uniforms,side:THREE.DoubleSide,vertexShader:`attribute vec4 seed;attribute vec3 tint;uniform float uAge,uBurst;varying vec3 c;varying float s;
  mat3 rot(vec3 a){vec3 k=sin(a),q=cos(a);return mat3(q.y*q.z,q.y*k.z,-k.y,k.x*k.y*q.z-q.x*k.z,k.x*k.y*k.z+q.x*q.z,k.x*q.y,q.x*k.y*q.z+k.x*k.z,q.x*k.y*k.z-k.x*q.z,q.x*q.y);}
  void main(){float t=uAge;vec3 p;if(uBurst>.5){float a=seed.x*6.2831,v=3.+6.*seed.y;p=vec3(cos(a)*v,6.+7.*seed.z,sin(a)*v*.5+1.)*(1.-exp(-t*2.2))/1.7;p.y-=t*t*1.5;}
   else{float fall=mod(seed.y*22.+t*(1.6+1.8*seed.z),22.);p=vec3((seed.x-.5)*34.+sin(t*1.3+seed.w*20.)*.6,17.-fall,(seed.w-.5)*12.+2.);p.y+=max(0.,1.4-t)*14.;}
   vec3 q=rot(vec3(t*(2.+3.*seed.x)+seed.y*6.,t*(1.5+2.*seed.z),seed.w*6.))*position;s=.62+.38*abs(rot(vec3(t*(2.+3.*seed.x)+seed.y*6.,t*(1.5+2.*seed.z),seed.w*6.))[2].z);c=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(p+q,1.);}`,fragmentShader:'varying vec3 c;varying float s;void main(){gl_FragColor=vec4(c*s,1.);\n#include <colorspace_fragment>\n}'}));m.frustumCulled=false;m.visible=false;return{mesh:m,uniforms};
}
