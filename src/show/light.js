import * as THREE from 'three';
// A small photographic studio, baked once into an environment map: soft
// boxes give skin, lacquer and eyes something real to reflect.
export function studioEnvironment(renderer){
 const scene=new THREE.Scene(),panel=(w,h,p,color,power)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(power),side:THREE.DoubleSide}));m.position.set(...p);m.lookAt(0,0,0);scene.add(m);};
 scene.add(new THREE.Mesh(new THREE.SphereGeometry(30,24,16),new THREE.ShaderMaterial({side:THREE.BackSide,vertexShader:'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 p;void main(){float t=p.y*.5+.5;vec3 c=mix(vec3(.30,.10,.05),vec3(.62,.40,.30),smoothstep(.15,.55,t));c=mix(c,vec3(.50,.42,.50),smoothstep(.55,1.,t));gl_FragColor=vec4(c*.72,1.);}'})));
 panel(9,7,[-11,9,11],'#fff1dc',7);panel(4,12,[14,3,7],'#cfe0ff',3.2);panel(14,2.2,[0,14,2],'#ffffff',6);panel(3,9,[-13,1,-9],'#ffb070',5);panel(3,9,[13,1,-10],'#ff8a70',4.5);panel(10,1.1,[0,-1,15],'#ffd9a8',1.6);
 const pmrem=new THREE.PMREMGenerator(renderer),target=pmrem.fromScene(scene,.02);scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});pmrem.dispose();return target.texture;
}
