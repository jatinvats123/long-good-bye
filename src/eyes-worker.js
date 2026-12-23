// The hand and face models work here, away from the page that draws the show.
// This has to be a classic worker: the vision library loads its engine with
// importScripts, which module workers do not have.
let eyes=null;

import('/src/eyes.js').then(async({Eyes})=>{
 eyes=new Eyes();
 await eyes.open(sees=>postMessage({sees}),{offscreen:true});
}).catch(()=>{if(!eyes?.hand)postMessage({failed:true});});

onmessage=({data:{image,t,want}})=>{
 let seen=null;
 try{seen=eyes.look(image,t,want);}catch{}
 image.close();postMessage({seen});
};
