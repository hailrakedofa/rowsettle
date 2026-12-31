'use strict';
// Synthetic upper-bound check. Reports this machine's measurements, not a performance guarantee.
const assert=require('node:assert/strict'),C=require('../src/engine.js'),{performance}=require('node:perf_hooks');
const n=40000;
function data(right){const lines=['part,warehouse,units,title'];for(let j=0;j<n;j++){const i=right?n-1-j:j;lines.push([String(i).padStart(8,'0'),'site'+(i%17),String(100+(i%19)+(right&&i%37===0?1:0)),'Parcel '+i].join(','));}return lines.join('\n');}
const a=data(false),b=data(true),recipe={version:1,fields:['part','warehouse','units','title'].map((c,i)=>({name:c,left:c,right:c,mode:i===2?'decimal':'exact',key:i<2}))};
const t=performance.now(),L=C.parse(a),R=C.parse(b),x=performance.now(),review=C.run(L,R,recipe),y=performance.now();
assert.equal(review.counts.changed,Math.ceil(n/37));assert.equal(review.counts.equal,n-Math.ceil(n/37));
let seen=0;for(const r of review.entries){assert.equal(r.left.length,1);assert.equal(r.right.length,1);assert.equal(r.left[0].values[0],r.right[0].values[0]);seen++;}
const choices=Object.fromEntries(review.entries.filter(e=>C.editable(e.status)).map(e=>[e.id,'right']));const rows=C.resolve(review,choices);assert.equal(rows.length,n+1);const z=performance.now();
console.log(JSON.stringify({node:process.version,input_rows_per_source:n,bytes:[a.length,b.length],verified_pairs:seen,changed:review.counts.changed,equal:review.counts.equal,parse_ms:Math.round(x-t),compare_ms:Math.round(y-x),verify_and_resolve_ms:Math.round(z-y),peak_process_rss_mib:Math.round(process.resourceUsage().maxRSS/1024)},null,2));
