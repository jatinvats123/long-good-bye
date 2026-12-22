import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Slack, LinkedIn and friends show this picture whenever someone shares the game.
test('the shared link has a picture, at the size the page promises',()=>{
 const page=readFileSync('index.html','utf8'),tag=name=>page.match(new RegExp('property="og:'+name+'" content="([^"]+)"'))?.[1];
 const url=new URL(tag('image')),jpg=readFileSync('public'+url.pathname);
 assert.equal(url.protocol,'https:');assert.ok(jpg.length<300_000,'chat apps skip heavy pictures');
 let at=2;while(![0xc0,0xc1,0xc2].includes(jpg[at+1]))at+=2+jpg.readUInt16BE(at+2);
 assert.deepEqual([jpg.readUInt16BE(at+7),jpg.readUInt16BE(at+5)],[+tag('image:width'),+tag('image:height')]);
});
