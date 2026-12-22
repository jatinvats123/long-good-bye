import { build } from 'esbuild';
// The 3D stage: characters, scenery and still portraits, in one local file.
await build({entryPoints:['src/show/index.js'],outfile:'public/vendor/show.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,legalComments:'eof',loader:{'.json':'json'}});
