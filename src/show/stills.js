import * as THREE from 'three';
import { Character,SWEATERS } from './character.js';
import { studioEnvironment } from './light.js';
import { lettering } from './letters.js';
import { lacquer,brass,television,televisionArm } from './props.js';
import { canvasTexture } from './geo.js';

// Small transparent pictures for places that are not the stage: the avatar
// picker, other visitors, the photo strip, and the face of the big buzzer.
let renderer=null,scene,camera,key;
function initialise(){
 if(renderer)return;const c=document.createElement('canvas');renderer=new THREE.WebGLRenderer({canvas:c,antialias:true,alpha:true,preserveDrawingBuffer:true});renderer.setClearColor(0,0);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.toneMapping=THREE.NeutralToneMapping;
 scene=new THREE.Scene();scene.environment=studioEnvironment(renderer);scene.environmentIntensity=.6;camera=new THREE.PerspectiveCamera(24,1.6,.1,60);key=new THREE.DirectionalLight('#fff0dc',2.6);key.position.set(-5,8,10);key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:1,far:30});key.shadow.normalBias=.03;scene.add(key);const rim=new THREE.DirectionalLight('#ffd9b0',1.3);rim.position.set(6,5,-7);scene.add(rim);
}
function snap(object,w,h,pose){
 initialise();scene.add(object);renderer.setPixelRatio(1);renderer.setSize(w,h,false);camera.aspect=w/h;pose(camera);camera.updateProjectionMatrix();renderer.render(scene,camera);scene.remove(object);
 const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(renderer.domElement,0,0);return c;
}
export function renderAvatar3D(avatar,{state={mouth:'laugh'},role='you',w=640,h=400}={}){
 const c=new Character(avatar,{sweater:SWEATERS[role]||SWEATERS.you,role:role==='boss'?'boss':''});c.reach=1;c.set(state);for(let i=0;i<20;i++)c.pose(.4+i*.02,.06);c.group.rotation.y=-.16;return snap(c.group,w,h,cam=>{cam.position.set(0,.2,10.1);cam.lookAt(0,-.28,0);});
}
// The television you appear on, from the front, with a hole for its screen: the
// page paints your picture behind it. The forearm comes separately, so it waves.
let set=null;
export function renderTelevision(w,h){
 if(set)return set;
 const{group,screen}=television(document.createElement('canvas')),{upper,arm}=televisionArm(),front=new THREE.Group();
 group.children.slice(-2).forEach(c=>c.visible=false);screen.material=new THREE.MeshBasicMaterial({color:'#000',transparent:true,opacity:0,blending:THREE.NoBlending});
 group.scale.setScalar(.92);group.position.set(.05,-.22,.62);front.add(group,upper);
 const pose=cam=>{cam.fov=24;cam.position.set(.42,.12,11.2);cam.lookAt(.42,.12,0);};
 const picture=snap(front,w,h,pose),forearm=snap(arm,w,h,pose);
 const at=v=>{v.project(camera);return[(v.x*.5+.5)*w,(-v.y*.5+.5)*h];};front.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(screen),[x,y]=at(new THREE.Vector3(box.min.x,box.max.y,box.max.z)),[right,bottom]=at(new THREE.Vector3(box.max.x,box.min.y,box.max.z));
 return set={front:picture,arm:forearm,elbow:at(arm.position.clone()),hole:[x-2,y-2,right-x+4,bottom-y+4]};
}
function buzzer(lines,locked){
 const g=new THREE.Group(),add=(geometry,material,parent=g)=>{const m=new THREE.Mesh(geometry,material);m.castShadow=m.receiveShadow=true;parent.add(m);return m;};
 const lathe=points=>new THREE.LatheGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(p[0],p[1],0)),false,'catmullrom',.2).getPoints(48).map(p=>new THREE.Vector2(Math.max(0,p.x),p.y)),96);
 add(lathe([[0,-.62],[2.60,-.62],[2.72,-.56],[2.74,-.35],[2.60,-.16],[2.42,-.08],[2.30,-.10],[2.26,-.3]]),lacquer('buzzBase','#3a1206'));const r1=add(new THREE.TorusGeometry(2.42,.10,14,96),brass());r1.rotation.x=Math.PI/2;r1.position.y=-.06;const r2=add(new THREE.TorusGeometry(2.72,.07,12,96),brass());r2.rotation.x=Math.PI/2;r2.position.y=-.55;
 const dome=new THREE.Group();g.add(dome);
 // The label is printed on the dome itself, so it curves and catches the light.
 const map=canvasTexture(1024,1024,(x,s)=>{x.fillStyle=locked?'#6a5148':'#e0261a';x.fillRect(0,0,s,s);x.fillStyle=locked?'#e9d6bd':'#fffaf0';x.textAlign='center';x.textBaseline='middle';const n=lines.length;let size=n>2?172:n>1?214:250;x.font=size+'px Shrikhand, Kanit, sans-serif';const wide=Math.max(...lines.map(l=>x.measureText(l).width)),room=s*(n>2?.80:.84);if(wide>room){size*=room/wide;x.font=size+'px Shrikhand, Kanit, sans-serif';}const step=size*.96;for(const[dy,c]of[[size*.075,locked?'#3b2720':'#8c0d06'],[0,locked?'#e9d6bd':'#fffaf0']]){x.fillStyle=c;lines.forEach((l,i)=>x.fillText(l,s/2,s*.60+dy+(i-(n-1)/2)*step*1.06));}});
 const d=new THREE.SphereGeometry(1,96,48,0,Math.PI*2,0,Math.PI*.5),p=d.attributes.position,u=d.attributes.uv;for(let i=0;i<p.count;i++){const a=p.getX(i),b=p.getZ(i),y=p.getY(i);u.setXY(i,.5+a*.5,.5-b*.5);p.setXYZ(i,a*2.2,Math.max(0,y)**.92*1.02,b*2.2);}d.computeVertexNormals();
 add(d,new THREE.MeshPhysicalMaterial({map,roughness:locked?.55:.24,clearcoat:locked?.2:1,clearcoatRoughness:.08,emissive:locked?'#000000':'#ff2a10',emissiveIntensity:locked?0:.10}),dome);const skirt=add(new THREE.CylinderGeometry(2.2,2.2,.6,96,1,true),lacquer('buzzSkirt'+locked,locked?'#4c372f':'#9d150e'),dome);skirt.position.y=-.3;
 return{g,dome,dispose(){d.dispose();map.dispose();}};
}
// The one big button. Rendered once per label, at several press depths.
const buzzers=new Map();
export function renderBuzzer(lines,{locked=false,w=560,h=430}={}){
 const id=lines.join('|')+locked+w;if(buzzers.has(id))return buzzers.get(id);
 const{g,dome,dispose}=buzzer(lines,locked),frames=[];for(const press of[0,.26,.50,.70]){dome.position.y=.30-press;frames.push(snap(g,w,h,cam=>{cam.position.set(0,8.6,5.6);cam.lookAt(0,.02,-.02);cam.fov=31.5;}));}camera.fov=24;
 dispose();buzzers.set(id,frames);return frames;
}
// Prepares this second, smaller studio in the background, so that the first
// buzzer and the first avatars do not hold up the page.
export async function warm(){
 initialise();const sample=buzzer(['Leave'],false),people=[0,1,2].map(i=>new Character({shape:i,hair:i,accessory:i},{sweater:SWEATERS.you}).group);
 scene.add(sample.g,...people);const ready=renderer.compileAsync(scene,camera);scene.remove(sample.g,...people);await ready;sample.dispose();
}
