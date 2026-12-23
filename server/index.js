import express from 'express';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { serve } from 'inngest/express';
import { create,read,authorized,counters,stillHere,silent } from './store.js';
import { inngest,functions,local,rescue } from './workflow.js';
import { calendarFor } from './artifacts.js';
import { PARTICIPANTS } from '../shared.js';
import { roomsApi } from './rooms-api.js';
import { privateChannel } from './channels.js';
import { visitorIp } from './visitor-ip.js';

const app=express(),port=Number(process.env.PORT||3001);
app.disable('x-powered-by');
app.use('/api/inngest',express.json({limit:'4mb'}),serve({client:inngest,functions}));
app.use('/api/meetings',express.json({limit:'8kb'}));
app.use(express.json({limit:'32kb'}));
app.use('/api/rooms',roomsApi(inngest));
app.get('/api/status',(_req,res)=>res.json({mode:local?'inngest-dev':'inngest-cloud',app:'the-long-goodbye',
 dashboardBase:process.env.INNGEST_DASHBOARD_URL||(local?'http://localhost:8288':'https://app.inngest.com/env/production'),
 aiConfigured:Boolean(process.env.GEMINI_API_KEY||process.env.OPENAI_API_KEY),targetSeconds:120}));
app.get('/api/stats',(_req,res)=>{res.setHeader('Cache-Control','no-store');res.json(counters());});
const limits=new Map();
function allow(k,max){
 const now=Date.now();
 if(limits.size>2000)for(const[k,v]of limits)if(v.until<now)limits.delete(k);
 let v=limits.get(k);if(!v||v.until<now){v={until:now+60000,count:0};limits.set(k,v);}
 return ++v.count<=max;
}
app.use('/api/meetings',(_req,res,next)=>{res.setHeader('Cache-Control','no-store');next();});
app.post('/api/meetings',async(req,res)=>{
 if(!allow('new:'+visitorIp(req),16))return res.status(429).json({error:'Too many quick syncs. Give it a minute.'});
 const {id,token}=create({fast:req.body?.fast===true,autoplay:req.body?.autoplay===true});
 try{
  await inngest.send({id:id+'-start',name:'goodbye/started',data:{meetingId:id}});
  res.status(201).json({id,token});
 }catch(e){console.error(e.message);res.status(503).json({error:'The scheduler is unavailable. Start npm run dev or connect Inngest Cloud.'});}
});
app.use('/api/meetings/:id',(req,res,next)=>{
 if(!/^[0-9a-f-]{36}$/.test(req.params.id)||!authorized(req.params.id,req.headers['x-meeting-token']))return res.status(404).json({error:'This meeting is unavailable.'});
 req.meeting=read(req.params.id);next();
});
app.get('/api/meetings/:id',(req,res)=>{
 const {experiment,...s}=req.meeting;
 res.json({...s,variant:experiment?.variant||null});
});
app.post('/api/meetings/:id/subscription',async(req,res)=>{
 const c=privateChannel(req.params.id),t=await inngest.realtime.token({channel:c,topics:['state']});
 res.json({key:t.key,apiBaseUrl:t.apiBaseUrl,channel:c.name,topics:['state']});
});
app.get('/api/meetings/:id/artifact',(req,res)=>{
 const s=req.meeting;
 if(s.phase!=='complete')return res.status(409).json({error:'Leave the meeting first.'});
 if(req.query.kind==='calendar'){
  res.type('text/calendar').attachment('the-follow-up.ics').send(calendarFor(s));return;
 }
 if(req.query.kind==='minutes'&&s.notes){
  res.type('text/plain').attachment('meeting-minutes.txt').send(s.notes.text);return;
 }
 res.status(409).json({error:'The notetaker is still finishing. Try again in a moment.'});
});
app.post('/api/meetings/:id/action',async(req,res)=>{
 if(!allow('action:'+req.params.id,180))return res.status(429).json({error:'One goodbye at a time.'});
 const {action,kind,tileId,enabled}=req.body||{},id=req.params.id;
 const allowed=['host','wave','raise','mute','decline','fast','autoplay','sabotage','download','heartbeat','escape'];
 if(!allowed.includes(action))return res.status(400).json({error:'Unknown meeting action.'});
 if(action==='sabotage'&&!['connection','echo','crash','duplicate'].includes(kind))return res.status(400).json({error:'Unknown sabotage.'});
 if(action==='download'&&!['photo','minutes'].includes(kind))return res.status(400).json({error:'Unknown download.'});
 if(tileId&&!PARTICIPANTS.some(t=>t.id===tileId))return res.status(400).json({error:'Unknown copy.'});
 if(action==='heartbeat'){stillHere(id);if(silent(req.meeting))await rescue(id);return res.status(202).json({ok:true});}
 const requestId=req.body.requestId;
 if(requestId&&!/^[0-9a-f-]{36}$/i.test(requestId))return res.status(400).json({error:'Invalid input ID.'});
 try{
  // Only validated metadata enters Inngest. No body spread, media or free text.
  await inngest.send({id:id+'-input-'+(requestId||randomUUID()),name:'goodbye/player.input',
   data:{meetingId:id,action,...(kind?{kind}:{}),...(tileId?{tileId}:{}),...(typeof enabled==='boolean'?{enabled}:{}),source:'player'}});
  res.status(202).json({ok:true});
 }catch(e){console.error(e.message);res.status(503).json({error:'Could not send that action. Please try again.'});}
});
app.get('/vendor/vision.js',(_q,r)=>r.sendFile(resolve('node_modules/@mediapipe/tasks-vision/vision_bundle.mjs')));
app.use('/vision',express.static(resolve('public/vision'),{maxAge:'1d'}));
const root=existsSync('dist/index.html')&&!local?resolve('dist'):resolve('.');
app.use('/src',express.static(resolve(root,'src')));
app.get('/shared.js',(_q,r)=>r.sendFile(resolve(root,'shared.js')));
app.use(express.static(root===resolve('.')?resolve('public'):root));
app.get('/',(_q,r)=>r.sendFile(resolve(root,'index.html')));
app.get('/room/:code',(_q,r)=>r.sendFile(resolve(root,'index.html')));
app.use((error,_req,res,_next)=>{console.error(error.message);res.status(error.status===413?413:500).json({error:error.status===413?'That request is too large.':'A meeting hiccup. Please try again.'});});
app.listen(port,'0.0.0.0',()=>console.log('The Long Goodbye → http://localhost:'+port+' ('+(local?'Inngest Dev':'Inngest Cloud')+')'));
