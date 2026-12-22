import { build } from 'esbuild';
await build({entryPoints:['src/avatar-scene.js'],outfile:'public/vendor/avatar-scene.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,legalComments:'eof'});
