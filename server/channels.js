import { realtime,staticSchema } from 'inngest';
export const roomChannel=realtime.channel({name:code=>'room:'+code,topics:{state:{schema:staticSchema()},admission:{schema:staticSchema()}}});
export const privateChannel=realtime.channel({name:id=>'private:'+id,topics:{state:{schema:staticSchema()}}});
// Tell the open browsers. A lost message is harmless: every update carries a
// revision, and a browser that missed one asks for a fresh snapshot.
export const teller=inngest=>async(topic,data)=>{
 for(let last=false;;last=true)try{await inngest.realtime.publish(topic,data);return;}
 catch(error){if(last){console.error('Realtime update lost: '+error.message);return;}}
};
