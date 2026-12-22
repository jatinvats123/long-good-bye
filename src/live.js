import { subscribe } from '/vendor/realtime.js';

// Read the official v4 ReadableStream API. A reconnect subscribes first, then
// fetches one snapshot, so changes between HTTP and WS cannot be lost.
export class Live{
 constructor({token,snapshot,message,status}){Object.assign(this,{token,snapshot,message,status});this.stopped=false;this.retry=0;}
 async start(){
  while(!this.stopped){
   try{
    const token=await this.token();if(this.stopped)return;this.stream=await subscribe(token);this.reader=this.stream.getReader();this.retry=0;this.status?.('Connected · Inngest Realtime');
    await this.snapshot();
    while(!this.stopped){const{done,value}=await this.reader.read();if(done)break;if(value.kind==='data')await this.message(value);}
   }catch(error){if(!this.stopped)this.status?.('Reconnecting to Inngest Realtime…');}
   finally{this.reader?.releaseLock();this.stream?.close();}
   if(!this.stopped)await new Promise(resolve=>{this.wake=resolve;this.timer=setTimeout(resolve,Math.min(10000,500*2**this.retry++));});
  }
 }
 stop(){this.stopped=true;clearTimeout(this.timer);this.wake?.();this.reader?.cancel().catch(()=>{});this.stream?.close();}
}
