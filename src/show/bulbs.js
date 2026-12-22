import * as THREE from 'three';
import { merge } from './geo.js';

// A string of marquee bulbs: one mesh plus one sprite cloud, animated wholly in
// the shader so a thousand bulbs cost no JavaScript per frame.
export const clock={value:0};
export const pixel={value:900};
const level=`float bulb(float i,float n,float time,float mode,float power){
 float chase=.30+.70*step(.5,fract((i-floor(time*7.))/3.)*1.5);
 float twinkle=.55+.45*sin(time*3.+i*2.4);
 float timer=step(i/n,mode-3.);
 float v=mode<.5?1.:mode<1.5?chase:mode<2.5?twinkle:timer;
 return clamp(v*power,0.,1.);}`;
let sprite=null;
export class Bulbs{
 constructor(points,{size=.11,mode=0,power=1,glow=1,color='#ffb43a'}={}){
  const n=points.length;this.group=new THREE.Group();this.uniforms={uTime:clock,uPixel:pixel,uMode:{value:mode},uPower:{value:power},uCount:{value:n},uGlow:{value:glow},uSize:{value:size},uColor:{value:new THREE.Color(color)}};
  const parts=points.map((p,i)=>{const g=new THREE.SphereGeometry(size,10,8);g.translate(...p);const c=g.attributes.position.count;g.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(c*3).fill(i),3));return g;}),g=merge(parts);
  const mesh=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:this.uniforms,vertexShader:`attribute vec3 color;varying vec3 n;varying vec3 v;varying float i;void main(){i=color.x;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,fragmentShader:`uniform float uTime,uMode,uPower,uCount;uniform vec3 uColor;varying vec3 n;varying vec3 v;varying float i;${level}
   void main(){float l=bulb(i,uCount,uTime,uMode,uPower);float f=clamp(dot(normalize(n),normalize(v)),0.,1.);vec3 off=mix(vec3(.10,.035,.012),vec3(.34,.15,.05),f*f);off+=vec3(.55,.45,.30)*pow(clamp(dot(normalize(n),normalize(vec3(-.4,.7,.6))),0.,1.),24.);
   vec3 on=mix(uColor,vec3(1.,.93,.72),smoothstep(.25,.95,f));gl_FragColor=vec4(mix(off,on,l),1.);
   #include <colorspace_fragment>
   }`}));this.group.add(mesh);
  if(!sprite){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),r=x.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.18,'rgba(255,255,255,.55)');r.addColorStop(.45,'rgba(255,255,255,.14)');r.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=r;x.fillRect(0,0,64,64);sprite=new THREE.CanvasTexture(c);}
  const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.Float32BufferAttribute(points.flatMap(p=>[p[0],p[1],p[2]+size*1.2]),3));pg.setAttribute('i',new THREE.Float32BufferAttribute(points.map((_,k)=>k),1));
  const cloud=new THREE.Points(pg,new THREE.ShaderMaterial({uniforms:{...this.uniforms,map:{value:sprite}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:`attribute float i;uniform float uTime,uMode,uPower,uCount,uPixel,uSize,uGlow;varying float l;${level}
   void main(){l=bulb(i,uCount,uTime,uMode,uPower)*uGlow;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=uSize*9.*projectionMatrix[1][1]*uPixel*.5/max(.1,-p.z);}`,fragmentShader:`uniform sampler2D map;uniform vec3 uColor;varying float l;void main(){float a=texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(uColor*a*l*.62,a*l);
   #include <colorspace_fragment>
   }`}));cloud.frustumCulled=false;cloud.renderOrder=5;this.group.add(cloud);
 }
 set({mode,power,glow}={}){if(mode!=null)this.uniforms.uMode.value=mode;if(power!=null)this.uniforms.uPower.value=power;if(glow!=null)this.uniforms.uGlow.value=glow;}
 // 0..1 of the string stays lit: the countdown ring.
 timer(fraction){this.uniforms.uMode.value=3+fraction;}
}
export function around(shape,gap,z,inset=0){
 const length=shape.getLength(),n=Math.round(length/gap),pts=shape.getSpacedPoints(n);return pts.slice(0,n).map(p=>[p.x,p.y,z]);
}
