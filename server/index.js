import express from 'express';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { serve } from 'inngest/express';
import { create, read, authorized, change } from './store.js';
import { inngest, functions, local } from './workflow.js';

const app=express(), port=Number(process.env.PORT||3001);
app.disable('x-powered-by');
// Scheduler callbacks include accumulated durable step state and need a
// different body limit from tiny public player actions.
app.use('/api/inngest',express.json({limit:'4mb'}),serve({client:inngest,functions}));
app.use(express.json({limit:'8kb'}));
app.get('/api/status',(_req,res)=>res.json({mode:local?'inngest-dev':'inngest-cloud',app:'the-long-goodbye'}));
const limits=new Map();
function allow(k,max) {
 const now=Date.now();
 if(limits.size>2000)for(const[k,v]of limits)if(v.until<now)limits.delete(k);
 let v=limits.get(k);if(!v||v.until<now){v={until:now+60_000,count:0};limits.set(k,v);}
 return ++v.count<=max;
}
app.use('/api/meetings',(_req,res,next)=>{res.setHeader('Cache-Control','no-store');next()});
app.post('/api/meetings',async(req,res)=>{
 if(!allow('new:'+req.ip,12))return res.status(429).json({error:'Too many quick syncs. Give it a minute.'});
 const {id,token}=create();
 if(req.body?.chaos===true)change(id,'enable-chaos',s=>{s.chaos=true;});
 try{await inngest.send({id:id+'-start',name:'goodbye/started',data:{meetingId:id}});
 res.status(201).json({id,token});}
 catch(e){console.error(e.message);res.status(503).json({error:'The meeting server is offline. Start the app with npm run dev, or connect Inngest Cloud.'});}
});
app.use('/api/meetings/:id',(req,res,next)=>{
 if(!/^[0-9a-f-]{36}$/.test(req.params.id)||!authorized(req.params.id,req.headers['x-meeting-token']))return res.status(404).json({error:'This meeting is unavailable.'});
 req.meeting=read(req.params.id);next();
});
app.get('/api/meetings/:id',(req,res)=>{
 const {experiment,...s}=req.meeting;
 res.json({...s,variant:experiment?.variant||null});
});
app.post('/api/meetings/:id/action',async(req,res)=>{
 if(!allow('action:'+req.params.id,90))return res.status(429).json({error:'One goodbye at a time.'});
 const {action,rating}=req.body||{}, id=req.params.id,s=req.meeting;
 let name,data={meetingId:id};
 if(action==='wave'){
  if(s.phase!=='wave')return res.status(409).json({error:'The wave is not needed right now.'});
  change(id,'player-wave',x=>{x.waveAt=Date.now()}); name='wave';
 }else if(action==='decline'){
  if(s.phase!=='spotlight')return res.status(409).json({error:'You do not have the floor yet.'});
  change(id,'player-decline',x=>{x.declineAt=Date.now()});name='floor.declined';
 }else if(action==='rate'){
  if(s.phase!=='complete'||![0,1].includes(rating)||(s.rating!==null&&s.rating!==rating))return res.status(409).json({error:'This vote cannot be recorded.'});
  change(id,'vote-submitted',x=>{x.rating=rating});name='rated';data.rating=rating;
 }else if(action==='escape'){
  change(id,'emergency-exit',x=>{x.phase='complete';x.forced=true;x.finishedAt=Date.now();x.exitCount=1;});name='abandoned';
 }else return res.status(400).json({error:'Unknown meeting action.'});
 try{await inngest.send({id:id+'-'+name+'-'+(action==='wave'?randomUUID():'once'),name:'goodbye/'+name,data});res.status(202).json({ok:true});}
 catch(e){console.error(e.message);res.status(503).json({error:'Could not send that action. Please try again.'});}
});
app.get('/vendor/vision.js',(_q,r)=>r.sendFile(resolve('node_modules/@mediapipe/tasks-vision/vision_bundle.mjs')));
app.use('/vision',express.static(resolve('public/vision')));
const root=existsSync('dist/index.html')&&!local?resolve('dist'):resolve('.');
app.use('/src',express.static(resolve(root,'src')));
app.get('/shared.js',(_q,r)=>r.sendFile(resolve(root,'shared.js')));
app.use(express.static(root===resolve('.')?resolve('public'):root));
app.get('/',(_q,r)=>r.sendFile(resolve(root,'index.html')));
app.use((error,_req,res,_next)=>{console.error(error.message);res.status(error.status===413?413:500).json({error:error.status===413?'That request is too large.':'A meeting hiccup. Please try that again.'});});
app.listen(port,'0.0.0.0',()=>console.log('The Long Goodbye → http://localhost:'+port+' ('+(local?'Inngest Dev':'Inngest Cloud')+')'));
