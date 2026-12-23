import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { visitor,openRoom,reserveJoin,requestRead,memberAuth,freeSeat,wasSeated,roomSnapshot,rateLimit,validPortrait,validWave,present,silentRound,giveUp,roomChange } from './rooms-store.js';
import { roomChannel,teller } from './channels.js';
import { visitorIp } from './visitor-ip.js';

export function roomsApi(inngest){
 const tell=teller(inngest),router=Router();router.use((_q,r,next)=>{r.set('Cache-Control','no-store');next();});
 router.get('/current',(req,res)=>res.json({code:openRoom(typeof req.query.mine==='string'?req.query.mine:'')}));
 router.post('/join',async(req,res)=>{
  if(!rateLimit('join-ip:'+visitorIp(req),500))return res.status(429).json({error:'The waiting room is full. Try again in a minute.'});
  const b=req.body||{},code=b.code||openRoom();
  if(!/^[a-z0-9-]{3,48}$/.test(code)||typeof b.tab!=='string'||!/^[0-9a-f-]{36}$/.test(b.tab))return res.status(400).json({error:'Invalid room link.'});
  const v=visitor(b.visitorId,b.visitorToken);
  if(!rateLimit('join-person:'+v.id,12))return res.status(429).json({error:'One meeting tab at a time, please.'});
  if(b.alone===true)freeSeat(code,v.id,b.tab);
  const request=reserveJoin(code,v.id,b.tab);
  const token=await inngest.realtime.token({channel:roomChannel(code),topics:['state','admission']});
  await inngest.send({id:request.id,name:'room/join',data:{room:code,requestId:request.id}});
  res.status(202).json({room:code,person:v.id,visitorToken:v.token,requestId:request.id,token:request.token,status:'waiting',subscription:{key:token.key,apiBaseUrl:token.apiBaseUrl,channel:roomChannel(code).name,topics:['state','admission']}});
 });
 router.use('/:code',(req,res,next)=>{
  const person=req.headers['x-person-id'],token=req.headers['x-room-token'];
  if(!/^[a-z0-9-]{3,48}$/.test(req.params.code)||!memberAuth(req.params.code,person,token)){
   const r=requestRead(req.headers['x-join-request']||'');
   if(!r||r.room!==req.params.code||r.person!==person||r.token!==token)return res.status(404).json({error:'This room is unavailable.'});
   if(r.status!=='admitted'&&!['GET'].includes(req.method))return res.status(409).json({error:'You are still in the waiting room.'});
   req.joinStatus=r.status;
  }else req.joinStatus='admitted';req.person=person;next();
 });
 router.get('/:code',(req,res)=>{const state=roomSnapshot(req.params.code,req.person);res.json({state,status:req.joinStatus!=='admitted'||state.members[req.person]?req.joinStatus:wasSeated(req.params.code,req.headers['x-join-request'])?'expired':'waiting'});});
 router.post('/:code/subscription',async(req,res)=>{
  if(!rateLimit('subscription:'+req.person,30))return res.status(429).json({error:'Please wait before reconnecting.'});
  const c=roomChannel(req.params.code),token=await inngest.realtime.token({channel:c,topics:['state','admission']});res.json({key:token.key,apiBaseUrl:token.apiBaseUrl,channel:c.name,topics:['state','admission']});
 });
 router.post('/:code/action',async(req,res)=>{
  if(req.joinStatus!=='admitted')return res.status(409).json({error:'You are still in the waiting room.'});
  const b=req.body||{},action=b.action,room=req.params.code,person=req.person;
  if(!['portrait','wave','leave','raise','decline','download','ghost','heartbeat','away','close'].includes(action)||Object.keys(b).some(k=>!['action','requestId','roundId',...(['portrait','ghost'].includes(action)?['portrait']:[]),...(['wave','ghost'].includes(action)?['wave']:[])].includes(k)))return res.status(400).json({error:'Only the meeting buttons can send actions.'});
  if(['portrait','ghost'].includes(action)&&!validPortrait(b.portrait)||['wave','ghost'].includes(action)&&!validWave(b.wave))return res.status(400).json({error:'Invalid drawing or wave path.'});
  if(b.roundId&&(!/^[a-zA-Z0-9-]{1,200}$/.test(b.roundId)))return res.status(400).json({error:'Invalid goodbye.'});
  if(b.requestId&&!/^[0-9a-f-]{36}$/i.test(b.requestId))return res.status(400).json({error:'Invalid action ID.'});
  if(!rateLimit('actions:'+room+':'+person,100)||!rateLimit('action-kind:'+room+':'+person+':'+action,action==='wave'?18:['heartbeat','away','close'].includes(action)?40:12))return res.status(429).json({error:'Take a breath. Your goodbye is in the queue.'});
  // Being here, or looking at another tab, is a timestamp in the room. It costs no
  // run. Souvenirs come from people who have already left, so they do not count.
  if(!['download','ghost'].includes(action)){
   const news=present(room,person,['away','close'].includes(action)?action:'');
   if(!news)return res.status(410).json({error:'Your seat was given away while you were gone.'});
   if(news.presence)tell(roomChannel(room).state,news);
  }
  // The workflow cannot report its own death, so the people who wait for it do.
  const lost=action==='heartbeat'&&silentRound(room);
  if(lost){
   await tell(roomChannel(room).state,roomChange(room,'failed-'+lost,giveUp(lost)));
   await inngest.send({name:'room/closed',data:{room,roundId:lost}});
  }
  if(['heartbeat','away','close'].includes(action))return res.status(202).json({ok:true});
  await inngest.send({id:room+'-'+person+'-'+(b.requestId||randomUUID()),name:'room/action',data:{room,person,action,...(b.roundId?{roundId:b.roundId}:{}),...(b.portrait?{portrait:b.portrait}:{}),...(b.wave?{wave:b.wave}:{})}});res.status(202).json({ok:true});
 });
 return router;
}
