import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync,readFileSync,statSync } from 'node:fs';
import { dirname,join } from 'node:path';
import { PRIMITIVES } from '../shared.js';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const here=file=>new URL('../'+file,import.meta.url);

test('every link in the documents leads somewhere, and code links to the right line',()=>{
 let lines=0;
 for(const page of['README.md','docs/details.md','docs/tested-rooms.md','docs/tested-interface.md','docs/tested-first-version.md']){
  const text=read(page),links=[...text.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g),...[...text.matchAll(/(?:src|srcset)="([^"]+)"/g)].map(m=>[m[0],'',m[1]])];
  for(const[,name,to]of links){
   if(/^https?:/.test(to))continue;
   const[path,anchor]=to.split('#'),file=path?join(dirname(page),path).replaceAll('\\','/'):page;
   assert.ok(existsSync(here(file)),page+' links to '+to+', which does not exist');
   const spot=/^L(\d+)(?:-L(\d+))?$/.exec(anchor||'');
   if(spot){
    const shown=read(file).split('\n').slice(spot[1]-1,spot[2]||spot[1]),word=name.replaceAll('`','');
    assert.ok(shown[0]?.includes(word),page+': '+to+' should show '+word+', but it starts with: '+shown[0]?.slice(0,90));
    assert.ok(shown.every(l=>l.length<=100),page+': '+to+' has a line that is too long to read on GitHub');lines++;
   }else if(anchor){
    const titles=read(file).split('\n').filter(l=>/^#+ /.test(l)).map(l=>l.replace(/^#+ /,'').toLowerCase().replace(/[^\w\s-]/g,'').trim().replaceAll(' ','-'));
    assert.ok(titles.includes(anchor),page+' links to the missing heading #'+anchor);
   }
  }
 }
 assert.ok(lines>=12,'The README shows the code of all twelve features, found '+lines);
});
test('the README lists the twelve features in the order of the contest',()=>{
 const rows=[...read('README.md').matchAll(/^\| (\d+) \| \*\*([^*]+)\*\*/gm)].map(m=>[Number(m[1]),m[2]]);
 assert.deepEqual(rows,PRIMITIVES.map(([name],i)=>[i+1,name.replace('&','and')]));
});
test('the film on top of the README stays small enough to load at once',()=>{
 const{size}=statSync(here('docs/film.webp'));assert.ok(size<6*1024*1024,'The film has '+(size/1048576).toFixed(1)+' MB');
});
