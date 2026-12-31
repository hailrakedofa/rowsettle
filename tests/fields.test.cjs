'use strict';
const test=require('node:test'),a=require('node:assert/strict'),C=require('../src/engine.js');
const field=(name,mode='exact',key=false,output='raw')=>({name,left:name,right:name,key,mode,output});
const make=()=>C.run(C.parse('ID,label,stock,tag\na,Blue box,1.00,Tag\nb,New,6,T\nc,Retired,0,T\n'),C.parse('ID,label,stock,tag\nA,Revised,007.50,tag\nb,New,6,T\nd,Offer,1,T\n'),{version:1,fields:[field('ID','fold',true),field('label'),field('stock','decimal',false,'normalized'),field('tag','fold')]});
const choices=r=>Object.fromEntries(r.entries.filter(e=>C.editable(e.status)).map(e=>[e.id,'right']));
test('two source systems can each win one field; key + agreeing representation stay explicit; original review is immutable',()=>{
  const r=make(),e=r.entries[0],before=JSON.stringify(r),d=choices(r);
  const p=C.pickField(e,undefined,1,'left');a.deepEqual(p,{unchanged:'left',picks:'A-'});a.equal(C.complete(p),false);
  d[e.id]=C.pickField(e,p,2,'right');a.deepEqual(p,{unchanged:'left',picks:'A-'});a.equal(C.complete(d[e.id]),true);
  a.deepEqual(C.resolve(r,d),[['ID','label','stock','tag'],['a','Blue box','7.5','Tag'],['b','New','6','T'],['d','Offer','1','T']]);a.equal(JSON.stringify(r),before);
  a.deepEqual(C.outputRow(r,e,d[e.id]),['a','Blue box','7.5','Tag']);
});
test('splitting an existing whole incoming decision preserves the incoming raw keys and equal fields',()=>{
  const r=make(),e=r.entries[0];const c=C.pickField(e,'right',1,'left');a.deepEqual(c,{unchanged:'right',picks:'AB'});
  a.deepEqual(C.outputRow(r,e,c),['A','Blue box','7.5','tag']);
});
test('partial field choices survive the exact comparison checkpoint but never produce a row or destination CSV',()=>{
  const r=make(),e=r.entries[0],d=choices(r);d[e.id]=C.pickField(e,null,1,'right');
  a.throws(()=>C.resolve(r,d),/explicit|finish|incomplete/i);a.throws(()=>C.outputRow(r,e,d[e.id]),/field|incomplete/i);
  const chk=C.checkpoint(r,'match',d);a.equal(chk.format,'rowsettle.decisions.v2');a.equal(chk.actions,'F-BB');a.deepEqual(chk.fieldChoices,['AB-']);a.deepEqual({...C.readCheckpoint(r,'match',chk)},d);
  a.throws(()=>C.readCheckpoint(r,'different',chk));
});
test('whole-row jobs still write and read the original v1 format without additional keys',()=>{
  const r=make(),d=choices(r);const chk=C.checkpoint(r,'match',d);a.deepEqual(chk,{format:'rowsettle.decisions.v1',review:'match',actions:'B-BB'});a.deepEqual({...C.readCheckpoint(r,'match',chk)},d);
});
test('field vectors reject missing, extra, foreign, empty and malformed values or a row of the wrong type',()=>{
  const r=make(),e=r.entries[0],d=choices(r);d[e.id]=C.pickField(e,null,1,'left');const ok=C.checkpoint(r,'match',d);
  for(const v of [null,{},[],['XAB'],['AAA','AAA'],['A-'],['A---'],['A--'],['AAF'],['ABB\n'],[{}]])a.throws(()=>C.readCheckpoint(r,'match',{...ok,fieldChoices:v}));
  for(const actions of ['FFBB','B-FB','B-BF','B-BB','F?BB','F-B',null])a.throws(()=>C.readCheckpoint(r,'match',{...ok,actions}));
  for(const status of ['added','removed','equal','conflict','invalid'])a.throws(()=>C.pickField({...e,status},null,1,'right'));
  a.throws(()=>C.pickField(e,null,0,'right'));a.throws(()=>C.pickField(e,null,3,'right'));a.throws(()=>C.pickField(e,null,1,'auto'));
  a.throws(()=>C.readCheckpoint(r,'match',{...ok,format:'rowsettle.decisions.v1'}));
});
test('all 3^5 partial and complete five-field source combinations follow an independent value oracle for both representation bases',()=>{
  const names=['ID','amount','txt','n','desc','last','folded'];
  const L=['a','42','one','2','desk','11.00','Group'],R=['A','0039.00','two','0012.0','rack','22.50','GROUP'];
  const fs=names.map((s,i)=>field(s,i===0||i===6?'fold':[1,3,5].includes(i)?'decimal':'exact',i===0,[1,3].includes(i)?'normalized':'raw'));
  const rev=C.run(C.parse(C.csv([names,L])),C.parse(C.csv([names,R])),{version:1,fields:fs}),e=rev.entries[0];
  for(const unchanged of ['left','right'])for(let n=1;n<243;n++){
    let number=n,vec='';for(let j=0;j<5;j++){vec+='-AB'[number%3];number=Math.floor(number/3);}
    const choice={unchanged,picks:vec},data={[e.id]:choice};
    const check=C.checkpoint(rev,'stable',data);a.deepEqual({...C.readCheckpoint(rev,'stable',check)},data);
    if(vec.includes('-')){a.throws(()=>C.resolve(rev,data));continue;}
    const other=unchanged==='left'?L:R,want=[other[0]];
    [...vec].forEach((code,j)=>{const index=j+1,raw=(code==='A'?L:R)[index];want.push([1,3].includes(index)?String(Number(raw)):raw);});
    want.push(other[6]);a.deepEqual(C.resolve(rev,data),[names,want]);
  }
});
test('multiple field vectors bind to the correct row, and restored provenance is readable without compact format knowledge',()=>{
  const L=C.parse('id,p,q\na,A,0\nb,B,1\nc,C,2'),R=C.parse('id,p,q\nc,C2,9\nb,B2,8\na,A2,7');
  const rev=C.run(L,R,{version:1,fields:[field('id','exact',true),field('p'),field('q')]});
  const [x,y,z]=rev.entries,d={[x.id]:{unchanged:'left',picks:'AB'},[y.id]:'left',[z.id]:{unchanged:'right',picks:'-A'}};
  const chk=C.checkpoint(rev,'match',d);a.deepEqual(chk.fieldChoices,['AAB','B-A']);a.equal(chk.actions,'FAF');
  const audit=C.audit(rev,C.readCheckpoint(rev,'match',chk));
  a.equal(audit.format,'rowsettle.review.v2');a.deepEqual(audit.decisions[x.id].fields.map(v=>[v.name,v.source,v.record]),[['id','left',2],['p','left',2],['q','right',4]]);
  a.equal(audit.decisions[z.id].fields[1].source,null);a.equal(audit.decisions[z.id].complete,false);a.equal(audit.decisions[y.id],'left');
  a.equal(C.audit(rev,{[y.id]:'right'}).format,'rowsettle.review.v1');
});
