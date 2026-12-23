// Looks at the camera picture and says what is in it: a hand, a face, and how
// much moved. Two small local models do the looking. Pictures never leave the
// device: they go to a worker of this page and no further.

const HAND='hand-landmarker.task',FACE='face-landmarker.task';
const SIZE=320; // the longer side of the picture they get, which is plenty for both

// The part that looks. It runs in eyes-worker.js, or on the page as a fallback.
export class Eyes{
 // Calls `ready` after each model that works: first the hand, then the face.
 async open(ready,{faces=true,offscreen=false}={}){
  const {FilesetResolver,HandLandmarker,FaceLandmarker}=await import('/vendor/vision.js');
  // Both models download at once, together with the engine.
  const bytes=async file=>new Uint8Array(await(await fetch('/vision/'+file)).arrayBuffer());
  const hand=bytes(HAND),face=faces?bytes(FACE):null;face?.catch(()=>{});
  const engine=await FilesetResolver.forVisionTasks('/vision/wasm');
  const load=async(Model,model,options)=>Model.createFromOptions(engine,{
   baseOptions:{modelAssetBuffer:await model},...options,
   ...(offscreen?{canvas:new OffscreenCanvas(1,1)}:{})
  });
  // Searched for anew in every picture: following it from the last one loses a
  // hand that waves quickly.
  this.hand=await load(HandLandmarker,hand,{runningMode:'IMAGE',numHands:1});ready({hand:true});
  if(face)this.face=await load(FaceLandmarker,face,{runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true});
  ready({hand:true,face:Boolean(this.face)});
 }
 look(image,t,want){
  const seen={motion:this.motion(image)};
  if(want.hand&&this.hand)seen.hand=palm(this.hand.detect(image).landmarks[0]);
  if(want.face&&this.face)seen.face=expression(this.face.detectForVideo(image,t));
  return seen;
 }
 // How different this picture is from the one before, 0 to 1.
 motion(image){
  const w=64,h=40,small=this.small??=(typeof OffscreenCanvas==='undefined'?Object.assign(document.createElement('canvas'),{width:w,height:h}):new OffscreenCanvas(w,h)).getContext('2d',{willReadFrequently:true});
  small.drawImage(image,0,0,w,h);const now=small.getImageData(0,0,w,h).data,before=this.before;this.before=now;
  if(!before)return 0;
  let sum=0;for(let i=0;i<now.length;i+=4)sum+=Math.abs(now[i]-before[i]);
  return sum/(w*h)/255;
 }
 close(){this.hand?.close();this.face?.close();this.hand=this.face=null;}
}

// Wrist and middle fingertip. Open means at least two fingers point up.
function palm(h){
 if(!h)return null;
 return{x:h[0].x,y:h[0].y,tip:h[12].x,open:[8,12,16].filter(i=>h[i].y<h[i-2].y).length>=2};
}
// The scores that pick your least flattering moments.
function expression(result){
 const nose=result.faceLandmarks?.[0]?.[1];if(!nose)return{faceFound:false,blink:0,jaw:0,away:0,awkward:0};
 const score=Object.fromEntries((result.faceBlendshapes?.[0]?.categories||[]).map(c=>[c.categoryName,c.score]));
 const left=score.eyeBlinkLeft||0,right=score.eyeBlinkRight||0,jaw=score.jawOpen||0;
 const halfShut=Math.max(0,1-Math.abs(left-.5)*2)*Math.max(0,1-Math.abs(right-.5)*2);
 return{faceFound:true,blink:(left+right)/2,jaw,away:Math.abs(nose.x-.5),awkward:halfShut*jaw};
}

// The page's side. One picture is out at a time; the answer comes back when it
// is ready, and meanwhile the show runs at full speed.
export class Lookout{
 constructor(changed){
  this.changed=changed;this.sees={};
  try{
   this.worker=new Worker('/src/eyes-worker.js');
   this.worker.onmessage=({data})=>{
    if(data.failed)this.onPage();
    else if(data.sees)this.ready(data.sees);
    else{this.answer?.(data.seen);this.answer=null;}
   };
   this.worker.onerror=()=>this.onPage();
  }catch{this.onPage();}
 }
 ready(sees){this.sees=sees;if(!this.closed)this.changed();}
 // Safari before 17 cannot do this in a worker. There only the hand is watched,
 // and only on the page, so that waving still works.
 onPage(){
  if(this.closed||this.eyes)return;
  this.worker?.terminate();this.worker=null;this.answer?.(null);this.answer=null;
  this.eyes=new Eyes();this.eyes.open(sees=>this.ready(sees),{faces:false}).catch(()=>{});
 }
 async look(video,t,want){
  if(this.busy||!this.sees.hand||this.closed)return null;
  this.busy=true;
  try{
   if(this.eyes)return this.eyes.look(video,t,want);
   const small=SIZE/Math.max(video.videoWidth,video.videoHeight),image=await createImageBitmap(video,{resizeWidth:Math.round(video.videoWidth*small),resizeHeight:Math.round(video.videoHeight*small)});if(this.closed){image.close();return null;}
   return await new Promise(answer=>{this.answer=answer;this.worker.postMessage({image,t,want},[image]);});
  }catch{return null;}
  finally{this.busy=false;}
 }
 close(){this.closed=true;this.answer?.(null);this.worker?.terminate();this.eyes?.close();}
}
