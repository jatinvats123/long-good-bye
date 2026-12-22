import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';

export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const mix=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
export const bell=(v,c,s)=>Math.exp(-(((v-c)/s)**2));
export const vec=p=>p.isVector3?p.clone():new THREE.Vector3(...p);
export const damp=(a,b,rate,dt)=>a+(b-a)*(1-Math.exp(-rate*dt));

// Merging needs matching attributes: every part keeps position/normal/uv only.
export function merge(parts){
 const clean=parts.map(g=>{let x=g.index?g.toNonIndexed():g;for(const k of Object.keys(x.attributes))if(!['position','normal','uv','color'].includes(k))x.deleteAttribute(k);if(!x.attributes.uv)x.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(x.attributes.position.count*2),2));x.morphAttributes={};return x;});
 const hasColor=clean.some(g=>g.attributes.color);
 if(hasColor)for(const g of clean)if(!g.attributes.color)g.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3));
 return mergeGeometries(clean,false);
}
export function ball(p,s,segments=20,rotation=null){
 const g=new THREE.SphereGeometry(1,segments,Math.max(8,Math.round(segments*.7)));
 g.scale(...(Array.isArray(s)?s:[s,s,s]));if(rotation)g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)));g.translate(...p);return g;
}
// A tube whose radius follows its length: locks, brows, moustaches, fingers.
export function tube(points,radius,{closed=false,segments=24,sides=10,taper=null,tension=.5}={}){
 const curve=new THREE.CatmullRomCurve3(points.map(vec),closed,'catmullrom',tension),g=new THREE.TubeGeometry(curve,segments,1,sides,closed),p=g.attributes.position;
 for(let i=0;i<=segments;i++){
  const t=i/segments,c=curve.getPointAt(closed&&i===segments?0:t),r=radius*(taper?taper(t):1);
  for(let j=0;j<=sides;j++){const k=i*(sides+1)+j;p.setXYZ(k,c.x+(p.getX(k)-c.x)*r,c.y+(p.getY(k)-c.y)*r,c.z+(p.getZ(k)-c.z)*r);}
 }
 g.computeVertexNormals();
 if(!closed&&!taper)return merge([g,ball(curve.getPointAt(0).toArray(),radius,sides),ball(curve.getPointAt(1).toArray(),radius,sides)]);
 return g;
}
export const lock=t=>.12+.88*Math.sin(Math.PI*(.12+.86*t))**.8;
export function grid(rows,cols,fn,{closed=false}={}){
 const pos=[],uv=[],index=[];
 for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){const p=fn(r/rows,c/cols);pos.push(p[0],p[1],p[2]);uv.push(c/cols,1-r/rows);}
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;index.push(a,b,a+1,b,b+1,a+1);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
 if(closed){const n=g.attributes.normal;for(let r=0;r<=rows;r++){const a=r*(cols+1),b=a+cols;const v=new THREE.Vector3(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z);}}
 return g;
}
// Lays a flat outline on a curved surface z(x,y).
export function patch(points,z,{offset=.02,detail=.08,curve=true}={}){
 const shape=new THREE.Shape();if(curve)shape.setFromPoints(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(p[0],p[1],0)),true,'catmullrom',.3).getPoints(64).map(v=>new THREE.Vector2(v.x,v.y)));else shape.setFromPoints(points.map(p=>new THREE.Vector2(...p)));
 const g=new TessellateModifier(detail,7).modify(new THREE.ShapeGeometry(shape,24)),p=g.attributes.position;
 const n=g.attributes.normal,e=.01;
 // Normals come from the surface itself, so tessellated cloth stays smooth.
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),v=new THREE.Vector3(z(x-e,y)-z(x+e,y),z(x,y-e)-z(x,y+e),2*e).normalize();p.setZ(i,z(x,y)+offset);n.setXYZ(i,v.x,v.y,v.z);}return g;
}
export function roundedBox(w,h,d,r,bevel=.08,holes=null,segments=6){
 const s=rounded(w,h,r);if(holes)for(const q of holes)s.holes.push(rounded(q.w,q.h,q.r,q.x||0,q.y||0));
 const g=new THREE.ExtrudeGeometry(s,{depth:Math.max(.001,d-bevel*2),bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelOffset:-bevel,bevelSegments:3,curveSegments:segments});g.translate(0,0,-d/2+bevel);return g;
}
export function rounded(w,h,r,x=0,y=0){
 const s=new THREE.Shape(),l=x-w/2,b=y-h/2;r=Math.min(r,w/2,h/2);
 s.moveTo(l+r,b);s.lineTo(l+w-r,b);s.absarc(l+w-r,b+r,r,-Math.PI/2,0);s.lineTo(l+w,b+h-r);s.absarc(l+w-r,b+h-r,r,0,Math.PI/2);s.lineTo(l+r,b+h);s.absarc(l+r,b+h-r,r,Math.PI/2,Math.PI);s.lineTo(l,b+r);s.absarc(l+r,b+r,r,Math.PI,Math.PI*1.5);return s;
}
export function canvasTexture(w,h,draw,{srgb=true,repeat=null,anisotropy=8}={}){
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=anisotropy;if(repeat){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(...repeat);}return t;
}
// Height field (0..1) to tangent-space normal map; tiles seamlessly.
export function normalTexture(size,height,strength=2,repeat=[1,1]){
 const h=new Float32Array(size*size);for(let y=0;y<size;y++)for(let x=0;x<size;x++)h[y*size+x]=height(x/size,y/size);
 return canvasTexture(size,size,g=>{const d=g.createImageData(size,size),at=(x,y)=>h[((y+size)%size)*size+(x+size)%size];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const dx=(at(x-1,y)-at(x+1,y))*strength,dy=(at(x,y+1)-at(x,y-1))*strength,l=Math.hypot(dx,dy,1),i=(y*size+x)*4;d.data[i]=(dx/l*.5+.5)*255;d.data[i+1]=(dy/l*.5+.5)*255;d.data[i+2]=(1/l*.5+.5)*255;d.data[i+3]=255;}g.putImageData(d,0,0);},{srgb:false,repeat});
}
