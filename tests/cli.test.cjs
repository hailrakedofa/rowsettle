'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),p=require('node:path'),cp=require('node:child_process');
const root=p.join(__dirname,'..'),e=n=>p.join(root,'examples',n),left=e('stock-register.csv'),right=e('warehouse-count.csv'),recipe=e('stock.recipe.json'),dec=e('accept-incoming.decisions.json'),args=[left,right,'--recipe',recipe];
const call=(...args)=>cp.spawnSync(process.execPath,[p.join(root,'src/cli.cjs'),...args],{encoding:'utf8'});
const temp=t=>{const f=fs.mkdtempSync(p.join(os.tmpdir(),'rowsettle-test-'));t.after(()=>fs.rmSync(f,{recursive:true,force:true}));return n=>p.join(f,n);};
test('real CLI reports sample counts and retains raw evidence; no file overwrite',t=>{const f=temp(t),out=f('review.json');a.equal(call('compare',...args,'--check','--report',out).status,1);a.equal(JSON.parse(fs.readFileSync(out)).counts.equal,3);const after=fs.readFileSync(out);a.equal(call('compare',...args,'--report',out).status,2);a.deepEqual(fs.readFileSync(out),after);});
test('CLI detects non-unique keys; no output CSV on unresolved/conflict',t=>{const f=temp(t),out=f('m.csv');a.equal(call('compare',left,e('warehouse-duplicate.csv'),'--recipe',recipe,'--check').status,3);a.equal(call('merge',left,e('warehouse-duplicate.csv'),'--recipe',recipe,'--decisions',dec,'--out',out).status,2);a.equal(fs.existsSync(out),false);});
test('CLI replays exact desk decision checkpoint without float conversions; sources unchanged',t=>{const f=temp(t),out=f('out.csv'),orig=fs.readFileSync(left);a.equal(call('merge',...args,'--decisions',dec,'--out',out).status,0);a.deepEqual(fs.readFileSync(out),fs.readFileSync(e('expected-merged.csv')));a.deepEqual(fs.readFileSync(left),orig);});
test('unknown/foreign/missing decisions fail closed; no partial output',t=>{const f=temp(t);for(const k of ['foreign','missing','unknown','invalid']){const d=JSON.parse(fs.readFileSync(dec));if(k==='foreign')d.review='x';if(k==='missing')d.actions=d.actions.replace('B','-');if(k==='unknown')d.actions+='A';if(k==='invalid')d.actions=d.actions.replace('B','X');fs.writeFileSync(f(k),JSON.stringify(d));a.equal(call('merge',...args,'--decisions',f(k),'--out',f(k+'.csv')).status,2);a.equal(fs.existsSync(f(k+'.csv')),false);}});
test('malformed UTF-8, unsupported and duplicate CLI flags reject',t=>{const f=temp(t);fs.writeFileSync(f('bad'),Buffer.from([0xf0,0x80]));for(const args of [['compare',f('bad'),right,'--recipe',recipe],['compare',...['a','b'],'--a'],['compare',left,right,'--recipe',recipe,'--recipe',recipe]])a.equal(call(...args).status,2);});
test('propose never chooses a key and clean comparator exits 0',t=>{const f=temp(t);a.equal(call('propose',left,left,'--out',f('r.json')).status,0);const r=JSON.parse(fs.readFileSync(f('r.json')));a.equal(r.fields.some(x=>x.key),false);r.fields[0].key=true;fs.writeFileSync(f('r.json'),JSON.stringify(r));a.equal(call('compare',left,left,'--recipe',f('r.json'),'--check').status,0);});
test('generated standalone is reproducible, has no runtime network dependency',()=>{const file=p.join(root,'Rowsettle.html'),prev=fs.readFileSync(file);a.equal(cp.spawnSync(process.execPath,[p.join(root,'tools/build.cjs')]).status,0);a.deepEqual(fs.readFileSync(file),prev);a.doesNotMatch(prev.toString(),/<script[^>]+src=|<link[^>]+href=/);a.match(prev.toString(),/connect-src 'none'/);});


test('explicit dialect makes ambiguous headers replayable in CLI',t=>{const f=temp(t),csv='regional; sales; area,count\nA,2';
fs.writeFileSync(f('a'),csv);fs.writeFileSync(f('b'),csv);const both=['--left-delim','comma','--right-delim','comma'];
a.equal(call('propose',f('a'),f('b'),'--out',f('r'),...both).status,0);const r=JSON.parse(fs.readFileSync(f('r')));a.equal(r.fields.length,2);r.fields[0].key=true;fs.writeFileSync(f('r'),JSON.stringify(r));a.equal(call('compare',f('a'),f('b'),'--recipe',f('r'),...both,'--check').status,0);
a.equal(call('compare',f('a'),f('b'),'--recipe',f('r'),'--left-delim','unknown').status,2);});
test('invalid output names fail before CLI report creation',t=>{
 const f=temp(t);for(const [index,name] of ['id\0x','id\ud800x'].entries()){
   const r=JSON.parse(fs.readFileSync(recipe));r.fields[0].name=name;fs.writeFileSync(f('bad'+index),JSON.stringify(r));
   const result=call('compare',left,right,'--recipe',f('bad'+index),'--report',f('report'+index));
   a.equal(result.status,2);a.match(result.stderr,/NUL|Unicode/);a.equal(fs.existsSync(f('report'+index)),false);
 }
});
test('CLI merge preserves literal BOM headers and fails guarded header collisions without partial writes',t=>{
 const C=require('../src/engine.js'),{createHash}=require('node:crypto'),f=temp(t);
 for(const [i,header] of [['"\uFEFFid",id,"location;sub;key"','a,b,1'],['id,=expr,\'=expr','a,b,1']].entries()){
  const [h,row]=header,data=h+'\r\n'+row+'\r\n',pfx='sample'+i,p1=f(pfx+'.csv'),p2=f(pfx+'-recipe.json'),p3=f(pfx+'-decisions.json');
  fs.writeFileSync(p1,data);const parsed=C.parse(data),r={version:1,fields:parsed.columns.map((name,j)=>({name,left:name,right:name,key:j===0,mode:'exact'}))};
  fs.writeFileSync(p2,JSON.stringify(r));
  const report=C.run(parsed,parsed,r);fs.writeFileSync(p3,JSON.stringify(C.checkpoint(report,createHash('sha256').update(JSON.stringify(report)).digest('hex'),{})));
  const args=[p1,p1,'--recipe',p2,'--decisions',p3],out=f(pfx+'-exact.csv');
  a.equal(call('merge',...args,'--out',out).status,0);const restored=C.parse(fs.readFileSync(out,'utf8'));a.deepEqual(restored.columns,parsed.columns);a.deepEqual(restored.rows,parsed.rows);
  if(i===1){const guarded=f('guarded.csv'),result=call('merge',...args,'--sheet-safe','--out',guarded);a.equal(result.status,2);a.match(result.stderr,/duplicate/);a.equal(fs.existsSync(guarded),false);}
 }
});
