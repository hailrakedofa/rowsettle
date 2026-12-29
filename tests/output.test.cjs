'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),C=require('../src/engine.js');
test('explicit write rules transform chosen fields only, even for equal records and leading zeros',()=>{const recipe={version:1,fields:[{name:'Part',left:'SKU',right:'ID',key:true,mode:'trim',output:'raw'},{name:'Value',left:'Count',right:'Units',key:false,mode:'decimal',output:'normalized'}]};
const r=C.run(C.parse('SKU,Count\n 001,003.000\n 002,005.8'),C.parse('ID,Units\n001,3\n002,006.10'),recipe);assert.equal(r.counts.equal,1);assert.equal(r.counts.changed,1);const c=Object.fromEntries(r.entries.filter(e=>C.editable(e.status)).map(e=>[e.id,'right']));assert.deepEqual(C.resolve(r,c),[['Part','Value'],[' 001','3'],['002','6.1']]);assert.equal(r.entries[0].left[0].values[1],'003.000');});
test('unknown output formatting never silently falls back to exact',()=>{const t=C.parse('x\na');assert.throws(()=>C.run(t,t,{version:1,fields:[{name:'x',left:'x',right:'x',key:true,mode:'trim',output:'invented'}]}));});

test('NUL and lone surrogates in output names are rejected before comparing',()=>{const t=C.parse('id\na');
for(const [name,reason] of [['id\0x',/NUL/],['id\ud800x',/Unicode/]]){
 const recipe={version:1,fields:[{name,left:'id',right:'id',key:true,mode:'exact'}]};
 assert.throws(()=>C.validate(recipe,t,t),reason);assert.throws(()=>C.run(t,t,recipe),reason);
}
assert.throws(()=>C.csv([['id'],['x\0y']]),/NUL/);
});
test('leading literal BOM in the first and subsequent cells survives exact export/reimport',()=>{const input='"\uFEFFid",id,"\uFEFFother"\r\na,"\uFEFFx","\uFEFFy"\r\n';
const t=C.parse(input),recipe={version:1,fields:t.columns.map((name,i)=>({name,left:name,right:name,key:i===0,mode:'exact'}))};
for(const separator of [',',';','\t']){
 const out=C.csv(C.resolve(C.run(t,t,recipe),{}),{separator});
 assert.ok(out.startsWith('"\uFEFFid"'));assert.ok(out.includes('"\uFEFFother"'));assert.ok(out.includes('"\uFEFFx"'));
 assert.deepEqual(C.parse(out).columns,t.columns);assert.deepEqual(C.parse(out).rows,t.rows);
}
});
test('exact export quotes all supported delimiter characters to make dialect detection unambiguous',()=>{
const rows=[['one;two;three;four','id'],['x','y']];
for(const separator of [',',';','\t'])assert.deepEqual(C.parse(C.csv(rows,{separator})).columns,rows[0]);
});
test('optional spreadsheet escaping cannot write colliding output headers',()=>{
 const rows=[['=expr',"'=expr"],['x','y']];
 assert.deepEqual(C.parse(C.csv(rows)).columns,rows[0]);assert.throws(()=>C.csv(rows,{guard:true}),/Spreadsheet-safe.*duplicate/);
});
