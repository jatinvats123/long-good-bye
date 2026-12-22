import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';

// One offscreen WebGL context, reused for all 27 choices. There are no media
// inputs, network requests, animation loops or meeting events in this module.
let studio=null,renderCount=0;
const materials=new Map();
const sphere=new THREE.SphereGeometry(1,40,32);
const vec=p=>new THREE.Vector3(...p);
const bell=(x,y,cx,cy,sx,sy)=>Math.exp(-(((x-cx)/sx)**2+((y-cy)/sy)**2));

function material(color,options={}){
 const key=JSON.stringify([color,options]);
 if(!materials.has(key))materials.set(key,new THREE.MeshPhysicalMaterial({color,roughness:.53,metalness:0,clearcoat:.05,clearcoatRoughness:.55,...options}));
 return materials.get(key);
}
function mesh(parent,geometry,mat,position=[0,0,0],scale=[1,1,1]){
 const object=new THREE.Mesh(geometry,mat);object.position.set(...position);object.scale.set(...scale);object.castShadow=object.receiveShadow=true;parent.add(object);return object;
}
function ellipsoid(parent,mat,position,scale){return mesh(parent,sphere,mat,position,scale);}
function tube(parent,points,radius,mat,{closed=false,taper=false,segments=36}={}){
 const curve=new THREE.CatmullRomCurve3(points.map(vec),closed,'catmullrom',.4);
 const geometry=new THREE.TubeGeometry(curve,segments,radius,10,closed);
 if(taper){
  const p=geometry.attributes.position;
  for(let i=0;i<=segments;i++){
   const center=curve.getPointAt(i/segments),factor=.28+.72*Math.sin(Math.PI*(.06+.88*i/segments));
   for(let j=0;j<=10;j++){const k=i*11+j;p.setXYZ(k,center.x+(p.getX(k)-center.x)*factor,center.y+(p.getY(k)-center.y)*factor,center.z+(p.getZ(k)-center.z)*factor);}
  }geometry.computeVertexNormals();
 }
 return mesh(parent,geometry,mat);
}

// A continuous sculpt: the nose, muzzle, cheeks and eye sockets deform the
// same head surface, so highlights and shadows flow across the face.
function jawWidth(y){return 1-.10*Math.max(0,Math.min(1,(-y-.15)/.85));}
function faceZ(x,y){
 const latitude=y<-.25?-.25+(y+.25)/.78:y;
 const base=.69*Math.sqrt(Math.max(0,1-(x/(.76*jawWidth(y)))**2-(latitude/1.06)**2));
 const front=Math.min(1,base/.48);
 const cheek=.09*(bell(x,y,-.38,-.13,.25,.32)+bell(x,y,.38,-.13,.25,.32));
 const nose=.24*bell(x,y,0,-.12,.17,.18)+.15*bell(x,y,0,.1,.11,.32);
 const muzzle=.035*bell(x,y,0,-.43,.36,.18);
 const sockets=-.055*(bell(x,y,-.30,.19,.18,.16)+bell(x,y,.30,.19,.18,.16));
 return base+front*(cheek+nose+muzzle+sockets);
}
function faceGeometry(){
 const geometry=new THREE.SphereGeometry(1,96,80),p=geometry.attributes.position,colors=[];
 const skin=new THREE.Color('#bf835e'),blush=new THREE.Color('#cf8377');
 for(let i=0;i<p.count;i++){
  const latitude=p.getY(i)*1.06,y=latitude<-.25?-.25+(latitude+.25)*.78:latitude,x=p.getX(i)*.76*jawWidth(y),z=p.getZ(i);
  p.setXYZ(i,x,y,z>=0?faceZ(x,y):z*.69);
  const warmth=Math.min(.25,.25*(bell(x,y,-.42,-.16,.23,.23)+bell(x,y,.42,-.16,.23,.23)))*Math.max(0,z);
  const c=skin.clone().lerp(blush,warmth);colors.push(c.r,c.g,c.b);
 }
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();return geometry;
}
function facePatch(parent,shape,mat,offset=.016){
 const outline=new THREE.ShapeGeometry(shape,32),geometry=new TessellateModifier(.045,8).modify(outline),p=geometry.attributes.position;
 outline.dispose();
 for(let i=0;i<p.count;i++)p.setZ(i,faceZ(p.getX(i),p.getY(i))+offset);
 geometry.computeVertexNormals();return mesh(parent,geometry,mat);
}
function faceCurve(points,offset=.025){return points.map(([x,y])=>[x,y,faceZ(x,y)+offset]);}

function face(parent,hairColor){
 const skin=material('#bf835e',{roughness:.58,diffuseRoughness:.35});
 mesh(parent,faceGeometry(),material('#ffffff',{vertexColors:true,roughness:.58,diffuseRoughness:.35}));
 ellipsoid(parent,skin,[0,-.115,.875],[.155,.112,.178]);
 const innerEar=material('#a96550',{roughness:.72});
 for(const side of [-1,1]){
  const ear=ellipsoid(parent,skin,[side*.75,.015,-.015],[.145,.245,.12]);ear.rotation.z=side*-.12;
  ellipsoid(parent,innerEar,[side*.797,.025,.083],[.067,.145,.027]);
  ellipsoid(parent,skin,[side*.792,-.025,.101],[.036,.083,.04]);
 }
 const white=material('#fff6e5',{roughness:.24,clearcoat:.3}),iris=material('#70462b',{roughness:.28}),pupil=material('#201c1d',{roughness:.15}),catchlight=new THREE.MeshBasicMaterial({color:'#fffaf0'});
 for(const side of [-1,1]){
  const x=side*.30,y=.18,z=faceZ(x,y)-.026;
  ellipsoid(parent,white,[x,y,z],[.169,.126,.123]);
  ellipsoid(parent,iris,[x+.013,y,z+.116],[.080,.081,.025]);
  ellipsoid(parent,pupil,[x+.021,y,z+.135],[.043,.054,.012]);
  const shine=ellipsoid(parent,catchlight,[x-.002,y+.027,z+.144],[.016,.018,.009]);shine.castShadow=false;
  const upper=[];for(let i=0;i<=8;i++){const t=i/8;upper.push([x-.172+.344*t,y+.105*Math.sin(t*Math.PI),faceZ(x-.172+.344*t,y+.105*Math.sin(t*Math.PI))+.04]);}
  tube(parent,upper,.022,skin,{segments:24});
  const lower=[];for(let i=0;i<=8;i++){const t=i/8;lower.push([x-.153+.306*t,y-.098*Math.sin(t*Math.PI),faceZ(x-.153+.306*t,y-.098*Math.sin(t*Math.PI))+.025]);}
  tube(parent,lower,.013,skin,{segments:24});
  const brow=[];for(let i=0;i<=6;i++){const t=i/6;brow.push([x-.16+.31*t,.40+.055*Math.sin(t*Math.PI)+(side===-1?.02*(1-t):.02*t)]);}
  tube(parent,faceCurve(brow,.035),.042,material(hairColor,{roughness:.65}),{taper:true,segments:24});
 }
 // Nostril shadows sit beneath the integrated tip.
 for(const side of [-1,1])ellipsoid(parent,material('#935c49',{roughness:.8}),[side*.074,-.195,Math.max(.925,faceZ(side*.074,-.195)+.002)],[.025,.011,.012]);
 const mouth=new THREE.Shape();mouth.moveTo(-.255,-.395);mouth.quadraticCurveTo(0,-.49,.27,-.37);mouth.bezierCurveTo(.21,-.66,-.16,-.70,-.255,-.395);
 facePatch(parent,mouth,material('#572d2d',{roughness:.85}));
 const teeth=new THREE.Shape();teeth.moveTo(-.224,-.421);teeth.quadraticCurveTo(0,-.49,.238,-.401);teeth.lineTo(.203,-.477);teeth.quadraticCurveTo(0,-.55,-.197,-.476);teeth.closePath();
 facePatch(parent,teeth,material('#fff5de',{roughness:.3}),.024);
 const tongue=new THREE.Shape();tongue.moveTo(-.12,-.584);tongue.quadraticCurveTo(.03,-.53,.137,-.572);tongue.quadraticCurveTo(.02,-.633,-.12,-.584);
 facePatch(parent,tongue,material('#c37872',{roughness:.7}),.024);
 tube(parent,faceCurve([[-.255,-.395],[-.12,-.444],[.07,-.438],[.27,-.37]],.027),.018,material('#a65f4e',{roughness:.65}),{taper:true});
 tube(parent,faceCurve([[-.22,-.49],[-.13,-.594],[.04,-.626],[.17,-.556],[.24,-.447]],.029),.026,material('#cc8a72',{roughness:.58}),{taper:true});
}

function scalpGeometry(long=false){
 const vertices=[],indices=[],rows=28,columns=80;
 for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
  const phi=col/columns*Math.PI*2,front=(1+Math.cos(phi))/2;
  const edge=(long?2.45:1.72)-(long?1.39:.68)*front;
  const theta=row/rows*edge,wave=.015*Math.sin(phi*7)*Math.sin(theta);
  vertices.push((.80+wave)*Math.sin(theta)*Math.sin(phi),.06+1.065*Math.cos(theta),(.735+wave)*Math.sin(theta)*Math.cos(phi));
 }
 for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
  const a=row*(columns+1)+col,b=a+columns+1;indices.push(a,b,a+1,b,b+1,a+1);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
function hair(parent,kind){
 const color=['#38241e','#24252d','#694338'][kind],mat=material(color,{roughness:.57,clearcoat:.04,clearcoatRoughness:.6,side:THREE.DoubleSide});
 mesh(parent,scalpGeometry(kind===2),mat);
 if(kind===0){
  for(let i=0;i<7;i++){
   const t=i/6;
   tube(parent,[[.55-t*.18,.65+t*.06,.25-t*.57],[.47-t*.35,1.08+t*.025,.38-t*.38],[-.18-t*.23,1.16-t*.05,.52-t*.27],[-.60-t*.05,.78-t*.12,.47-t*.05]],.15,mat,{taper:true,segments:42});
  }
  tube(parent,[[-.68,.61,.35],[-.75,.45,.24],[-.72,.20,.13]],.075,mat,{taper:true});
  for(let i=0;i<3;i++){const offset=i*.065;tube(parent,[[.57-offset,.72+offset,.50],[.34-offset,1.02+offset,.68],[-.18-offset,1.04,.74],[-.59-offset,.65-offset,.63]],.105,mat,{taper:true,segments:44});}
 }else if(kind===1){
  // Coiled locks wrap around the scalp with irregular spacing and depth.
  let index=0;
  for(const [theta,count]of [[.22,5],[.56,9],[.88,12],[1.14,13]])for(let i=0;i<count;i++){
   const phi=i/count*Math.PI*2+(count%2?.23:0),front=Math.cos(phi);
   if(theta>1.1&&front>.35)continue;
   const center=new THREE.Vector3(.80*Math.sin(theta)*Math.sin(phi),.09+1.08*Math.cos(theta),.75*Math.sin(theta)*Math.cos(phi));
   const normal=new THREE.Vector3(center.x/.64,(center.y-.09)/1.16,center.z/.56).normalize();
   const u=new THREE.Vector3().crossVectors(normal,new THREE.Vector3(0,1,.03)).normalize(),v=new THREE.Vector3().crossVectors(normal,u).normalize();
   const points=[],radius=.135+.018*Math.sin(index*2.7),phase=index*1.27;
   ellipsoid(parent,mat,center.clone().addScaledVector(normal,.015).toArray(),[.17,.16,.16]);
   for(let j=0;j<=24;j++){
    const t=j/24,angle=phase+t*Math.PI*2.3,r=radius*(.7+.3*Math.sin(t*Math.PI));
    points.push(center.clone().addScaledVector(u,Math.cos(angle)*r).addScaledVector(v,Math.sin(angle)*r).addScaledVector(normal,.08+.06*Math.sin(t*Math.PI)).toArray());
   }
   tube(parent,points,.063,mat,{taper:true,segments:36});index++;
  }
  for(let i=0;i<5;i++){
   const x=-.52+i*.255,y=.72+.07*Math.cos(i*1.7),z=.60+.03*Math.sin(i);
   tube(parent,[[x-.10,y+.16,z-.05],[x+.08,y+.20,z+.04],[x+.12,y+.02,z+.13],[x-.02,y-.06,z+.14],[x-.09,y+.015,z+.16]],.085,mat,{taper:true});
  }
 }else{
  for(const side of [-1,1])for(let i=0;i<4;i++){
   const shift=i*.09;
   tube(parent,[[side*.06,1.08,-.03+shift],[side*.46,.94,.33+shift],[side*.72,.49,.25+shift],[side*(.76+.02*i),-.12,.06+shift],[side*.68,-.79,-.06+shift]],.12,mat,{taper:true,segments:48});
  }
 }
 return color;
}

function glasses(parent){
 const frame=material('#c2b8a6',{metalness:.85,roughness:.19,clearcoat:.2}),lens=material('#b94d24',{roughness:.14,metalness:.05,transparent:true,opacity:.66,transmission:0,thickness:.025,ior:1.46,side:THREE.DoubleSide,depthWrite:false});
 for(const side of [-1,1]){
  const x=side*.30,points=[[-.225,.13],[-.15,.18],[.14,.155],[.225,.08],[.195,-.12],[.08,-.19],[-.13,-.17],[-.225,-.07]].map(([dx,dy])=>[x+dx,.18+dy,.86-.07*Math.abs(x+dx)]);
  tube(parent,points,.013,frame,{closed:true,segments:64});
  const outline=new THREE.CatmullRomCurve3(points.map(vec),true,'catmullrom',.4).getPoints(64);
  const shape=new THREE.Shape();outline.forEach(({x:px,y:py},i)=>i?shape.lineTo(px,py):shape.moveTo(px,py));shape.closePath();
  const g=new THREE.ShapeGeometry(shape,24),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,.858-.07*Math.abs(p.getX(i)));g.computeVertexNormals();
  const glass=mesh(parent,g,lens);glass.castShadow=false;
  tube(parent,[[side*.515,.205,.823],[side*.67,.23,.49],[side*.77,.19,.02]],.012,frame);
 }
 tube(parent,[[-.08,.25,.86],[0,.29,.89],[.08,.25,.86]],.012,frame);
}
function hat(parent){
 const profile=[[0,.57],[.40,.57],[.52,.53],[.57,.43],[.69,.10],[.76,.02],[.93,-.04],[.98,-.095],[.95,-.14],[.76,-.105],[.68,-.02]];
 const mat=material('#abc980',{roughness:.65,diffuseRoughness:.4});
 mesh(parent,new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),80),mat,[0,.94,-.02]);
 const band=mesh(parent,new THREE.TorusGeometry(.736,.025,12,80),material('#76935d',{roughness:.75}),[0,1.003,-.02]);band.rotation.x=Math.PI/2;
}

function initialize(){
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});
 renderer.setSize(640,400,false);renderer.setPixelRatio(1);renderer.setClearColor(0,0);
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(30,1.6,.1,25);
 camera.position.set(0,.32,6.2);camera.lookAt(0,.15,0);
 const room=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer),environment=pmrem.fromScene(room,.04);
 scene.environment=environment.texture;scene.environmentIntensity=.35;room.dispose();pmrem.dispose();
 scene.add(new THREE.HemisphereLight('#fff2e2','#b4a1bd',.8));
 const key=new THREE.DirectionalLight('#fff0da',3.5);key.position.set(-3.5,5,5);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-2.5;key.shadow.camera.right=2.5;key.shadow.camera.top=2.5;key.shadow.camera.bottom=-2.5;key.shadow.normalBias=.018;key.shadow.bias=-.00015;key.shadow.radius=3;scene.add(key);
 const fill=new THREE.DirectionalLight('#d9e4ff',.8);fill.position.set(4,1.5,3);scene.add(fill);
 const rim=new THREE.DirectionalLight('#ffe6cd',2.4);rim.position.set(2,3,-4);scene.add(rim);
 return {renderer,scene,camera};
}

export function renderAvatar3D({shape=0,hair:style=0,accessory=0}={}){
 studio??=initialize();
 if(studio.renderer.getContext().isContextLost())throw Error('Avatar renderer context unavailable.');
 const root=new THREE.Group();root.rotation.set(-.035,-.43,-.025);
 root.scale.set(shape===1?.88:shape===2?1.07:1,shape===1?1.06:shape===2?.94:1,1);root.position.y=-.08;
 face(root,['#38241e','#24252d','#694338'][style]);hair(root,style);
 if(accessory===1)glasses(root);if(accessory===2)hat(root);
 studio.scene.add(root);
 try{
  studio.renderer.render(studio.scene,studio.camera);
  const canvas=document.createElement('canvas');canvas.width=640;canvas.height=400;canvas.dataset.avatarRenderer='webgl2';canvas.getContext('2d').drawImage(studio.renderer.domElement,0,0);renderCount++;return canvas;
 }finally{
  studio.scene.remove(root);
  const unique=new Set();root.traverse(o=>{if(o.geometry&&o.geometry!==sphere)unique.add(o.geometry);});unique.forEach(g=>g.dispose());
  root.traverse(o=>{if(o.material?.isMeshBasicMaterial)o.material.dispose();});
 }
}
export function avatarRendererInfo(){return {engine:'three',revision:THREE.REVISION,backend:studio?'webgl2':'uninitialized',contexts:studio?1:0,renderCount,...(studio?{geometries:studio.renderer.info.memory.geometries}:{} )};}
