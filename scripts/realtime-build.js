import { build } from 'esbuild';
await build({entryPoints:['src/realtime-entry.js'],outfile:'public/vendor/realtime.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true});
