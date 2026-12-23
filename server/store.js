import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

mkdirSync(resolve(process.env.DATA_DIR || 'data'), { recursive: true });
const db = new DatabaseSync(resolve(process.env.DATA_DIR || 'data', 'goodbye.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS meetings(id TEXT PRIMARY KEY, token TEXT NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS changes(meeting TEXT NOT NULL, key TEXT NOT NULL, PRIMARY KEY(meeting,key));
CREATE TABLE IF NOT EXISTS presence(id TEXT PRIMARY KEY, until_at INTEGER NOT NULL, closed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS escapes(id TEXT PRIMARY KEY, escaped_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS counter_events(id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS counter_batches(id TEXT PRIMARY KEY, size INTEGER NOT NULL, at INTEGER NOT NULL);`);
export function read(id) { const r=db.prepare('SELECT state FROM meetings WHERE id=?').get(id); return r ? JSON.parse(r.state) : null; }
export function authorized(id, token) { return typeof token==='string' && db.prepare('SELECT id FROM meetings WHERE id=? AND token=?').get(id,token); }
export function create(options={}) {
  const id=randomUUID(), token=randomUUID();
  const state={id,version:2,phase:'boot',phaseVersion:0,createdAt:Date.now(),waveAt:null,waveSettled:false,declineAt:null,
    tiles:[],tileStates:{},replies:[],speaking:null,activeSpeakers:[],speakingQueue:[],speechHistory:[],maxSpeaking:0,
    trace:[],batchSizes:[],duplicateRejected:false,retryRecovered:false,cancelled:false,caption:'Thanks. Bye. Bye.',
    experiment:null,rating:null,exitCount:0,controls:{fast:Boolean(options.fast),autoplay:Boolean(options.autoplay)},
    input:{},mic:{culprit:'lunch',leaking:false,muted:false,quiet:false},chat:[],sabotage:[],downloads:{},
    captureCues:[],cameo:null,endingReady:false,notes:null,scoring:null};
  db.prepare('INSERT INTO meetings VALUES(?,?,?,?)').run(id,token,JSON.stringify(state),Date.now());
  return {id,token,state};
}
export function change(id,key,fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const s=read(id);
    if(!s){db.exec('COMMIT');return null;}
    if(db.prepare('INSERT OR IGNORE INTO changes VALUES(?,?)').run(id,key).changes){
      fn(s);s.revision=(s.revision||0)+1;db.prepare('UPDATE meetings SET state=? WHERE id=?').run(JSON.stringify(s),id);
    }
    db.exec('COMMIT');return s;
  }catch(e){db.exec('ROLLBACK');throw e;}
}
export function log(s,primitives,message,runId,tileId=null){
  s.trace.push({primitives,message,runId,tileId,at:Date.now()});s.trace=s.trace.slice(-200);
}
export function transition(s,phase){
  if(['complete','expired','alone'].includes(s.phase))return false;
  s.phase=phase;s.phaseVersion=(s.phaseVersion||0)+1;
  s.phaseHistory??=[];s.phaseHistory.push({phase,at:Date.now()});return true;
}
export function tileAction(s,id,action,runId,extra={}){
  if(['complete','expired','alone'].includes(s.phase))return;
  s.tileStates??={};
  const tile=s.tileStates[id]??{id,history:[],waveCount:0};
  tile.id=id;tile.history??=[];tile.waveCount??=0;
  if(!s.tiles.includes(id))s.tiles.push(id);
  if(action==='wave'){tile.waveCount++;tile.waveAt=Date.now();}
  Object.assign(tile,{action,actionAt:Date.now(),runId,...extra});
  tile.history.push({action,runId,at:tile.actionAt});
  s.tileStates[id]=tile;
}
export function counters(){
 const now=Date.now(),midnight=new Date(now);midnight.setUTCHours(0,0,0,0);
 return {stuck:db.prepare('SELECT COUNT(*) AS n FROM presence WHERE closed=0 AND until_at>?').get(now).n,
 escaped:db.prepare('SELECT COUNT(*) AS n FROM escapes WHERE escaped_at>=?').get(midnight.getTime()).n,
 batches:db.prepare('SELECT COUNT(*) AS n FROM counter_batches').get().n,timezone:'UTC'};
}
// A meeting has news at least every two minutes. One that stays silent for longer
// has lost its workflow, to a restart of the server for example.
export const silent=s=>!['complete','expired','alone'].includes(s.phase)&&Date.now()-Math.max(s.createdAt,s.trace.at(-1)?.at||0,s.phaseHistory?.at(-1)?.at||0)>150000;
// An open tab keeps its place in the public counter. That is only a timestamp, so
// it costs no run. Arrivals and escapes still arrive in event batches.
export const stillHere=id=>db.prepare('UPDATE presence SET until_at=? WHERE id=? AND closed=0').run(Date.now()+90000,id);
export function counterBatch(events,runId){
 db.exec('BEGIN IMMEDIATE');
 try{
  for(const e of events){
   if(!db.prepare('INSERT OR IGNORE INTO counter_events VALUES(?)').run(e.id).changes)continue;
   const {meetingId:id,kind}=e.data;
   if(kind==='joined'){
    db.prepare('INSERT INTO presence VALUES(?,?,0) ON CONFLICT(id) DO UPDATE SET until_at=excluded.until_at').run(id,Date.now()+90000);
   }else if(kind==='escaped'||kind==='left'){
    db.prepare('INSERT INTO presence VALUES(?,?,1) ON CONFLICT(id) DO UPDATE SET closed=1').run(id,Date.now());
    if(kind==='escaped')db.prepare('INSERT OR IGNORE INTO escapes VALUES(?,?)').run(id,Date.now());
   }
  }
  db.prepare('INSERT OR IGNORE INTO counter_batches VALUES(?,?,?)').run(runId,events.length,Date.now());
  db.exec('COMMIT');return counters();
 }catch(e){db.exec('ROLLBACK');throw e;}
}
