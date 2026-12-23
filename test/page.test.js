import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the page asks for every module it needs right away',()=>{
 const html=readFileSync('index.html','utf8'),preloaded=[...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(m=>m[1]).sort();
 const needed=new Set(),visit=path=>{
  if(needed.has(path))return;needed.add(path);if(path.startsWith('/vendor/'))return;
  const text=readFileSync('.'+path,'utf8');
  for(const[,from]of text.matchAll(/(?:from |^import )'([^']+)'/gm))visit(new URL(from,'http://x'+path).pathname);
  if(text.includes("import('/vendor/show.js')"))visit('/vendor/show.js');
 };
 visit('/src/app.js');assert.deepEqual(preloaded,[...needed].sort());
});
