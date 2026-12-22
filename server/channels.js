import { realtime,staticSchema } from 'inngest';
export const roomChannel=realtime.channel({name:code=>'room:'+code,topics:{state:{schema:staticSchema()},admission:{schema:staticSchema()}}});
export const privateChannel=realtime.channel({name:id=>'private:'+id,topics:{state:{schema:staticSchema()}}});
