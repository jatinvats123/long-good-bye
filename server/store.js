import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

mkdirSync(resolve(process.env.DATA_DIR || 'data'), { recursive: true });
const db = new DatabaseSync(resolve(process.env.DATA_DIR || 'data', 'goodbye.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS meetings(id TEXT PRIMARY KEY, token TEXT NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS changes(meeting TEXT NOT NULL, key TEXT NOT NULL, PRIMARY KEY(meeting,key));`);
export function read(id) { const r=db.prepare('SELECT state FROM meetings WHERE id=?').get(id); return r ? JSON.parse(r.state) : null; }
export function authorized(id, token) { return typeof token==='string' && db.prepare('SELECT id FROM meetings WHERE id=? AND token=?').get(id,token); }
export function create() {
  const id=randomUUID(), token=randomUUID();
  const state={id, phase:'boot', createdAt:Date.now(), waveAt:null, declineAt:null, tiles:[], replies:[], speaking:null,
    trace:[], batchSizes:[], duplicateRejected:false, retryRecovered:false, cancelled:false, caption:'Thanks. Bye. Bye.', experiment:null, rating:null, exitCount:0};
  db.prepare('INSERT INTO meetings VALUES(?,?,?,?)').run(id, token, JSON.stringify(state),Date.now());
  return { id, token, state };
}
export function change(id, key, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const s=read(id);
    if (!s) { db.exec('COMMIT'); return null; }
    if(db.prepare('INSERT OR IGNORE INTO changes VALUES(?,?)').run(id,key).changes) {
      fn(s); db.prepare('UPDATE meetings SET state=? WHERE id=?').run(JSON.stringify(s),id);
    }
    db.exec('COMMIT'); return s;
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
export function log(s, primitives, message, runId) {
  s.trace.push({primitives,message,runId,at:Date.now()});
  s.trace=s.trace.slice(-100);
}
export function transition(s, phase) {
  if(['complete','expired'].includes(s.phase))return false;
  s.phase=phase; return true;
}
