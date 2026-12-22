import * as THREE from 'three';
import { Font } from 'three/addons/loaders/FontLoader.js';
import { merge } from './geo.js';
import data from './shrikhand.json';

// Shrikhand (SIL Open Font License) as real extruded, bevelled lettering.
const font=new Font(data);
const width=(text,size)=>[...text].reduce((w,c)=>w+(data.glyphs[c]?.ha||400)*size/1000,0);
export function lettering(text,size,{depth=.35,bevel=.05,segments=5}={}){
 const g=new THREE.ExtrudeGeometry(font.generateShapes(text,size),{depth,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,curveSegments:segments});
 g.computeBoundingBox();const b=g.boundingBox;g.translate(-(b.min.x+b.max.x)/2,0,0);g.userData={width:b.max.x-b.min.x,top:b.max.y,bottom:b.min.y};return g;
}
// A slightly larger copy of the outlines, used as the dark edge behind letters.
export function outline(text,size,grow){
 const shapes=font.generateShapes(text,size),g=new THREE.ExtrudeGeometry(shapes,{depth:.05,bevelEnabled:true,bevelSize:grow,bevelThickness:.03,bevelSegments:2,curveSegments:5}),face=new THREE.ExtrudeGeometry(shapes,{depth:.05,bevelEnabled:false,curveSegments:5});
 face.computeBoundingBox();const b=face.boundingBox;g.translate(-(b.min.x+b.max.x)/2,0,0);face.dispose();return g;
}
export function textLines(lines,options){return merge(lines.map(l=>{const g=lettering(l.text,l.size,{...options,bevel:Math.min(options?.bevel??.05,l.size*.032)});g.translate(l.x||0,l.y,0);return g;}));}
export { width };
