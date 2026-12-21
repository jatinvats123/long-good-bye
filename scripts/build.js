import { cp, mkdir } from 'node:fs/promises';
await mkdir('dist/vendor', { recursive: true });
for (const path of ['index.html', 'shared.js', 'src']) await cp(path, 'dist/' + path, { recursive: true });
await cp('public', 'dist', { recursive: true });
await cp('node_modules/@mediapipe/tasks-vision/vision_bundle.mjs', 'dist/vendor/vision.js');
console.log('Built the Long Goodbye frontend.');
