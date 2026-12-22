import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID,randomInt } from 'node:crypto';
import { ROOM_TILE_CAP } from '../shared.js';

mkdirSync(resolve(process.env.DATA_DIR||'data'),{recursive:true});
const db=new DatabaseSync(resolve(process.env.DATA_DIR||'data','rooms.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,state TEXT NOT NULL,updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS room_changes(code TEXT,key TEXT,delta TEXT NOT NULL,PRIMARY KEY(code,key));
CREATE TABLE IF NOT EXISTS visitors(id TEXT PRIMARY KEY,token TEXT NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS devices(room TEXT,person TEXT,tab TEXT,token TEXT NOT NULL,status TEXT NOT NULL,seen INTEGER NOT NULL,PRIMARY KEY(room,person));
CREATE TABLE IF NOT EXISTS join_requests(id TEXT PRIMARY KEY,room TEXT,person TEXT,tab TEXT,token TEXT,status TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ghosts(id TEXT PRIMARY KEY,person TEXT UNIQUE,portrait TEXT NOT NULL,wave TEXT NOT NULL,name TEXT NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS room_limits(key TEXT PRIMARY KEY,n INTEGER NOT NULL,until_at INTEGER NOT NULL);`);
const words=['Polite','Patient','Kind','Gentle','Thoughtful','Cosy','Cheerful','Helpful','Sunny','Quiet','Friendly','Lovely'];
const animals=['Otter','Panda','Robin','Badger','Wombat','Seal','Finch','Koala','Capybara','Penguin','Fox','Turtle'];
export const kindName=()=>words[randomInt(words.length)]+' '+animals[randomInt(animals.length)];
export const publicCode=(now=Date.now())=>'standup-'+new Date(now).toISOString().slice(0,13).replace(/[-T]/g,'');
export const roomRead=code=>{const row=db.prepare('SELECT state FROM rooms WHERE code=?').get(code);return row?JSON.parse(row.state):null;};
export function ensureRoom(code){
 const s={code,title:code.startsWith('standup-')?'Standup '+code.slice(-2)+':00 UTC':'Quick sync · '+code,revision:0,phase:'lobby',createdAt:Date.now(),members:{},round:null,stats:{fannedOut:0,batches:0,cancelled:0},chat:[],trace:[],copies:{},notes:null,downloads:{}};
 db.prepare('INSERT OR IGNORE INTO rooms VALUES(?,?,?)').run(code,JSON.stringify(s),Date.now());return roomRead(code);
}
export function visitor(id,token){
 if(typeof id==='string'&&typeof token==='string'&&db.prepare('SELECT id FROM visitors WHERE id=? AND token=?').get(id,token))return{id,token};
 const v={id:randomUUID(),token:randomUUID()};db.prepare('INSERT INTO visitors VALUES(?,?,?)').run(v.id,v.token,Date.now());return v;
}
export function reserveJoin(code,person,tab){
 ensureRoom(code);const request={id:randomUUID(),room:code,person,tab,token:randomUUID(),status:'waiting'};
 db.prepare('INSERT INTO join_requests VALUES(?,?,?,?,?,?)').run(request.id,code,person,tab,request.token,request.status);return request;
}
export const requestRead=id=>db.prepare('SELECT * FROM join_requests WHERE id=?').get(id);
export function claimDevice(request){
 const d=db.prepare('SELECT * FROM devices WHERE room=? AND person=?').get(request.room,request.person);
 if(d&&d.tab!==request.tab&&d.seen>Date.now()-60000)return false;
 db.prepare('INSERT INTO devices VALUES(?,?,?,?,?,?) ON CONFLICT(room,person) DO UPDATE SET tab=excluded.tab,token=excluded.token,status=excluded.status,seen=excluded.seen').run(request.room,request.person,request.tab,request.token,'admitted',Date.now());
 db.prepare("UPDATE join_requests SET status='admitted' WHERE id=?").run(request.id);return true;
}
// A tab that was closed gives its seat back at once. The visitor's own browser
// vouches that no other tab of theirs is in the room; a real second tab cannot.
export function freeSeat(code,person,tab){db.prepare('UPDATE devices SET seen=0 WHERE room=? AND person=? AND tab<>?').run(code,person,tab);}
// Claiming the device and sitting down are two steps. Only someone who has sat
// down can lose the seat; a page that asks in between has to keep waiting.
export const wasSeated=(code,requestId)=>!requestId||Boolean(db.prepare('SELECT 1 FROM room_changes WHERE code=? AND key=?').get(code,'admit-'+requestId));
export function rejectRequest(id){db.prepare("UPDATE join_requests SET status='rejected' WHERE id=?").run(id);}
export function memberAuth(code,person,token){return typeof token==='string'&&db.prepare("SELECT * FROM devices WHERE room=? AND person=? AND token=? AND status='admitted'").get(code,person,token);}
export function touch(code,person){db.prepare('UPDATE devices SET seen=? WHERE room=? AND person=?').run(Date.now(),code,person);}
export function rateLimit(key,max,period=60000){
 const now=Date.now();db.prepare('INSERT INTO room_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET n=CASE WHEN until_at<? THEN 1 ELSE n+1 END,until_at=CASE WHEN until_at<? THEN excluded.until_at ELSE until_at END').run(key,now+period,now,now);
 if(randomInt(200)===0)db.prepare('DELETE FROM room_limits WHERE until_at<?').run(now-period);return db.prepare('SELECT n FROM room_limits WHERE key=?').get(key).n<=max;
}
export function roomChange(code,key,fn){
 db.exec('BEGIN IMMEDIATE');try{
  const previous=db.prepare('SELECT delta FROM room_changes WHERE code=? AND key=?').get(code,key);if(previous){db.exec('COMMIT');return JSON.parse(previous.delta);}
  const s=roomRead(code);if(!s){db.exec('COMMIT');return null;}const before=JSON.parse(JSON.stringify(s));fn(s);s.revision++;
  const patch={},members={};for(const k of Object.keys(s)){if(k==='members'||k==='revision')continue;if(JSON.stringify(before[k])!==JSON.stringify(s[k]))patch[k]=s[k];}
  for(const[id,m]of Object.entries(s.members))if(JSON.stringify(before.members[id])!==JSON.stringify(m))members[id]=m;
  for(const id of Object.keys(before.members))if(!s.members[id])members[id]=null;
  const delta={revision:s.revision,patch,members,people:liveMembers(s).length};db.prepare('UPDATE rooms SET state=?,updated=? WHERE code=?').run(JSON.stringify(s),Date.now(),code);db.prepare('INSERT INTO room_changes VALUES(?,?,?)').run(code,key,JSON.stringify(delta));db.exec('COMMIT');return delta;
 }catch(e){db.exec('ROLLBACK');throw e;}
}
export function roomLog(s,primitive,message,runId){s.trace.push({primitive,message,runId,at:Date.now()});s.trace=s.trace.slice(-40);s.primitives=[...new Set([...(s.primitives||[]),primitive])];}
export function liveMembers(s){return Object.values(s.members).filter(m=>!m.ghost&&m.seen>Date.now()-60000);}
export function roomSnapshot(code,viewer=null){
 const s=roomRead(code);if(!s)return null;
 const visible=Object.entries(s.members).filter(([,m])=>m.ghost||m.seen>Date.now()-60000),members=Object.fromEntries(visible.slice(0,ROOM_TILE_CAP));
 if(viewer&&!members[viewer]&&visible.some(([id])=>id===viewer)){delete members[Object.keys(members).at(-1)];members[viewer]=s.members[viewer];}
 return{...s,members,people:liveMembers(s).length,overflow:Math.max(0,liveMembers(s).length-(ROOM_TILE_CAP-12))};
}
export function saveGhost(person,portrait,wave,name){db.prepare('INSERT INTO ghosts VALUES(?,?,?,?,?,?) ON CONFLICT(person) DO UPDATE SET portrait=excluded.portrait,wave=excluded.wave,created=excluded.created').run(randomUUID(),person,JSON.stringify(portrait),JSON.stringify(wave),name,Date.now());db.prepare('DELETE FROM ghosts WHERE created<?').run(Date.now()-86400000);}
export function recentGhosts(except){return db.prepare('SELECT * FROM ghosts WHERE person<>? AND created>? ORDER BY created DESC LIMIT 6').all(except,Date.now()-86400000).map(g=>({id:'ghost-'+g.id,name:g.name,portrait:JSON.parse(g.portrait),wave:JSON.parse(g.wave),ghost:true,action:'waiting',seen:Date.now()}));}
export function validPortrait(p){
 if(!p||typeof p!=='object'||Object.keys(p).some(k=>!['avatar','strokes'].includes(k)))return false;
 if(p.avatar)return Object.keys(p.avatar).length===3&&['shape','hair','accessory'].every(k=>Number.isInteger(p.avatar[k])&&p.avatar[k]>=0&&p.avatar[k]<3)&&!p.strokes;
 return Array.isArray(p.strokes)&&p.strokes.length>0&&p.strokes.length<=24&&p.strokes.every(s=>Object.keys(s).every(k=>['color','points'].includes(k))&&Number.isInteger(s.color)&&s.color>=0&&s.color<5&&Array.isArray(s.points)&&s.points.length>0&&s.points.length<=48&&s.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1)));
}
export function validWave(w){return Array.isArray(w)&&w.length<=48&&w.every((p,i)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=1&&p[1]>=0&&p[1]<=1&&p[2]>=0&&p[2]<=4000&&(!i||p[2]>=w[i-1][2]));}
