/* Reproducible offline file build. Does not bundle any third-party code. */
'use strict';
const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto');
const root=p.join(__dirname,'..'),read=s=>fs.readFileSync(p.join(root,s),'utf8').replace(/\r\n/g,'\n');
const scripts=['src/engine.js','src/sample.js','src/desk.js'].map(read);
if(scripts.some(s=>/<\/script\b/i.test(s)))throw Error('Cannot inline a closing script tag.');
const style=read('src/desk.css'),hash=s=>"'sha256-"+crypto.createHash('sha256').update(s).digest('base64')+"'";
let doc=read('index.html').replace(/<script defer src="[^"]+"><\/script>/g,'').replace('<link rel="stylesheet" href="src/desk.css">','<style>'+style+'</style>').replace("script-src 'self'; style-src 'self'","script-src "+scripts.map(hash).join(' ')+"; style-src "+hash(style)).replace('</body>',scripts.map(s=>'<script>'+s+'</script>').join('\n')+'</body>');
const out=p.join(root,'Rowsettle.html');fs.writeFileSync(out,doc);console.log('Wrote '+p.basename(out)+' ('+Buffer.byteLength(doc)+' bytes)');

