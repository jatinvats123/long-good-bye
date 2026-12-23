import { subscribe } from '/vendor/realtime.js';

// Read the official v4 ReadableStream API. A reconnect subscribes first, then
// fetches one snapshot, so changes between HTTP and WS cannot be lost. When there
// is no connection to be had, or it goes silent while the show should be moving,
// the page looks for itself.
//
// An open connection may be dead without saying so: a laptop that slept, a phone
// that was in another app, a bad Wi-Fi. It gives itself away when the page finds
// news that the connection never brought. Then the page takes a new one, and looks
// every second until that one speaks.
const LOOK=2500,OFTEN=900,GRACE=800,AGAIN=8000;
export class Live{
 constructor({token,snapshot,message,status,moving=()=>false,version=()=>0}){Object.assign(this,{token,snapshot,message,status,moving,version});this.stopped=this.online=this.deaf=false;this.retry=this.spoke=this.eager=this.renewed=0;this.heard=Date.now();}
 async start(){
  this.watch=setInterval(()=>{if(this.moving()&&Date.now()-this.heard>(this.deaf||Date.now()<this.eager?OFTEN:LOOK))this.look();},300);
  // Far from the server, a seat is often ready before the connection is.
  setTimeout(()=>{if(!this.stopped&&this.moving())this.look();},500);
  while(!this.stopped){
   try{
    const token=await this.token();if(this.stopped)return;this.stream=await subscribe(token);this.reader=this.stream.getReader();this.status?.('Connected · Inngest Realtime');
    this.heard=Date.now();await this.snapshot();this.online=true;
    while(!this.stopped){const{done,value}=await this.reader.read();if(done)break;this.retry=0;this.deaf=false;this.heard=this.spoke=Date.now();if(value.kind==='data')await this.message(value);}
   }catch{}
   finally{this.online=false;this.reader?.releaseLock();this.stream?.close();}
   if(!this.stopped)this.status?.('Reconnecting to Inngest Realtime…');
   for(const end=Date.now()+Math.min(20000,500*2**this.retry++);!this.stopped&&Date.now()<end;){await this.look();await this.pause(Math.min(LOOK,end-Date.now()));}
  }
 }
 async look(){
  if(this.looking)return;this.looking=true;
  const at=this.heard=Date.now(),before=this.version();
  try{await this.snapshot();}catch{return;}finally{this.looking=false;}
  // News. The same message may still be on its way, so give it a moment.
  if(this.online&&this.version()!==before)setTimeout(()=>{if(this.online&&this.spoke<at)this.renew();},GRACE);
 }
 // Something is about to happen. Do not wait long for it to be announced.
 expect(ms=9000){this.eager=Date.now()+ms;}
 renew(){this.deaf=true;if(Date.now()-this.renewed<AGAIN)return;this.renewed=Date.now();this.retry=0;this.reader?.cancel().catch(()=>{});}
 pause(ms){return new Promise(resolve=>{this.wake=resolve;this.timer=setTimeout(resolve,Math.max(0,ms));});}
 // Nobody is listening any more, so there is nothing to say about the connection.
 stop(){if(!this.stopped)this.status?.('');this.stopped=true;this.online=false;clearInterval(this.watch);clearTimeout(this.timer);this.wake?.();this.reader?.cancel().catch(()=>{});this.stream?.close();}
}
