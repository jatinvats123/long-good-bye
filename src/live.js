import { subscribe } from '/vendor/realtime.js';

// Read the official v4 ReadableStream API. A reconnect subscribes first, then
// fetches one snapshot, so changes between HTTP and WS cannot be lost. When there
// is no connection to be had, or it goes silent while the show should be moving,
// the page looks for itself every few seconds.
const LOOK=2500,SILENT=7000;
export class Live{
 constructor({token,snapshot,message,status,moving=()=>false}){Object.assign(this,{token,snapshot,message,status,moving});this.stopped=false;this.retry=0;this.heard=Date.now();}
 async start(){
  this.watch=setInterval(()=>{if(this.moving()&&Date.now()-this.heard>SILENT)this.look();},1000);
  // Far from the server, a seat is often ready before the connection is.
  setTimeout(()=>{if(!this.stopped&&this.moving())this.look();},500);
  while(!this.stopped){
   try{
    const token=await this.token();if(this.stopped)return;this.stream=await subscribe(token);this.reader=this.stream.getReader();this.status?.('Connected · Inngest Realtime');
    this.heard=Date.now();await this.snapshot();
    while(!this.stopped){const{done,value}=await this.reader.read();if(done)break;this.retry=0;this.heard=Date.now();if(value.kind==='data')await this.message(value);}
   }catch{}
   finally{this.reader?.releaseLock();this.stream?.close();}
   if(!this.stopped)this.status?.('Reconnecting to Inngest Realtime…');
   for(const end=Date.now()+Math.min(20000,500*2**this.retry++);!this.stopped&&Date.now()<end;){await this.look();await this.pause(Math.min(LOOK,end-Date.now()));}
  }
 }
 async look(){this.heard=Date.now();try{await this.snapshot();}catch{}}
 pause(ms){return new Promise(resolve=>{this.wake=resolve;this.timer=setTimeout(resolve,Math.max(0,ms));});}
 // Nobody is listening any more, so there is nothing to say about the connection.
 stop(){if(!this.stopped)this.status?.('');this.stopped=true;clearInterval(this.watch);clearTimeout(this.timer);this.wake?.();this.reader?.cancel().catch(()=>{});this.stream?.close();}
}
