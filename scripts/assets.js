import { mkdir, cp, access, writeFile } from 'node:fs/promises';
await mkdir('public/vision/wasm', { recursive: true });
await cp('node_modules/@mediapipe/tasks-vision/wasm', 'public/vision/wasm', { recursive: true });
try { await access('public/vision/hand-landmarker.task'); }
catch {
  const r = await fetch('https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task');
  if (!r.ok) throw Error('Camera model download failed: ' + r.status);
  await writeFile('public/vision/hand-landmarker.task', Buffer.from(await r.arrayBuffer()));
}
try { await access('public/vision/face-landmarker.task'); }
catch {
 const r=await fetch('https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task');
 if(!r.ok)throw Error('Face model download failed: '+r.status);
 await writeFile('public/vision/face-landmarker.task',Buffer.from(await r.arrayBuffer()));
}
console.log('Local hand and face tracking assets ready.');
