import { setTimeout as delay } from 'node:timers/promises';

async function askGemini(model,style,facts,transport,stop){
 const response=await transport('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{
  method:'POST',signal:AbortSignal.any([stop,AbortSignal.timeout(14000)]),
  headers:{'x-goog-api-key':process.env.GEMINI_API_KEY,'Content-Type':'application/json'},
  body:JSON.stringify({systemInstruction:{parts:[{text:'Write meeting minutes in under 130 words in the '+style+' style. Be silly and kind. Only use supplied gameplay facts. Do not invent attendees or insult the player. End with: This meeting could have been an event.'}]},
   contents:[{role:'user',parts:[{text:JSON.stringify(facts)}]}],generationConfig:{maxOutputTokens:512}})
 });
 if(!response.ok)throw Error('provider-http-'+response.status);
 const result=await response.json();
 const text=(result.candidates||[]).flatMap(c=>c.content?.parts||[]).filter(c=>typeof c.text==='string'&&!c.thought).map(c=>c.text).join('\n').trim();
 if(!text)throw Error('empty-provider-output');
 return text;
}
export async function writeMinutes(style,facts,transport=fetch) {
 const friendly=style==='Corporate';
 const fallback=facts.room
  ? 'Meeting minutes\n\n'+facts.people+' kind visitors spent '+facts.seconds+' seconds trying to leave. '+facts.interruptions+' raised hands reopened the agenda. Goodbye messages were saved in '+facts.batches+' batches.\n\nAction item: leave.\nThis meeting could have been an event.'
  : friendly
  ? 'Meeting minutes\n\nThe team aligned on an orderly departure. Eleven stakeholders contributed farewell remarks. One raised hand reopened the agenda.\n\nAction item: leave.\nThis meeting could have been an event.'
  : 'Meeting minutes\n\nWe spent '+facts.seconds+' seconds trying to leave. Eleven versions of one person said goodbye. A wave was mistaken for enthusiasm. Nobody had anything to add.\n\nAction item: stop scheduling these.\nThis meeting could have been an event.';
 if(!process.env.OPENAI_API_KEY&&!process.env.GEMINI_API_KEY)return {text:fallback,source:'scripted',style,model:null};
 try{
  if(process.env.GEMINI_API_KEY){
   // A free AI model is sometimes busy or slow. If one has not answered in
   // 2.5 seconds, ask the next as well and keep whichever finishes first.
   const models=new Set([process.env.GEMINI_MODEL||'gemini-3.1-flash-lite','gemini-3.1-flash-lite','gemini-3.5-flash-lite','gemini-3-flash-preview']);
   const stop=new AbortController(),tries=[];let answer;
   try{
    for(const model of models){
     const attempt=askGemini(model,style,facts,transport,stop.signal).then(text=>{answer??={text,source:'ai',provider:'Gemini',style,model};});
     tries.push(attempt);
     await Promise.race([Promise.any(tries).catch(()=>{}),attempt.catch(()=>{}),delay(2500)]);
     if(answer)return answer;
    }
    await Promise.any(tries).catch(all=>{throw all.errors.at(-1);});
    return answer;
   }finally{stop.abort();}
  }
  const response=await transport('https://api.openai.com/v1/responses',{
   method:'POST',signal:AbortSignal.timeout(18000),
   headers:{'Authorization':'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({model:process.env.NOTETAKER_MODEL||'gpt-4.1-mini',store:false,max_output_tokens:400,
    instructions:'Write short fictional meeting minutes in the '+style+' style. Be silly and kind. Use only the supplied gameplay facts. Do not insult the player, invent participants, or claim real company events. End with: This meeting could have been an event.',
    input:JSON.stringify(facts)})
  });
  if(!response.ok)throw Error('Notetaker HTTP '+response.status);
  const result=await response.json();
  const text=(result.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n').trim();
  if(!text)throw Error('Empty notetaker output');
  return {text,source:'ai',style,model:process.env.NOTETAKER_MODEL||'gpt-4.1-mini'};
 }catch(error){return {text:fallback,source:'scripted-fallback',style,model:null,reason:error.name==='TimeoutError'?'provider-timeout':/^provider-http-\d+$/.test(error.message)?error.message:'provider-unavailable'};}
}
