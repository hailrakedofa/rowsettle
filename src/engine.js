/* Rowsettle | MIT. Shared by the offline desk and the Node CLI. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Rowsettle = factory();
})(globalThis, function () {
  'use strict';
  const MODES = ['exact', 'trim', 'fold', 'decimal'];
  const STATES = ['changed', 'added', 'removed', 'conflict', 'invalid', 'equal'];
  const MAX = { chars: 8 * 1024 * 1024, rows: 40000, columns: 128, cells: 1200000 };
  const fail = (s) => { throw new Error(s); };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  function split(text, sep, first = false) {
    let out = [], row = [], field = '', state = 'start', touched = false, cells = 0;
    const push = () => { row.push(field); field = ''; if (row.length > MAX.columns) fail('Too many columns (limit '+MAX.columns+').'); state='start'; };
    const end = () => { push(); cells += row.length; if(cells > MAX.cells) fail('Too many cells per source (limit '+MAX.cells+').'); out.push(row); if(out.length > MAX.rows+1) fail('Too many records (limit '+MAX.rows+').'); row = []; touched = false; };
    for(let i=0;i<text.length;i++) {
      const c=text[i];
      if(state === 'quoted') { if(c==='"') { if(text[i+1]==='"'){field+='"';i++;}else state='closed'; }else field+=c; continue; }
      if(c === '\n' || c === '\r') { if(c==='\r' && text[i+1]==='\n')i++; end(); if(first)break; continue; }
      touched=true;
      if(c===sep) { push(); continue; }
      if(state==='closed') fail('Unexpected text after a closing quote at record '+(out.length+1)+'.');
      if(c==='"') { if(state!=='start')fail('Unexpected quote at record '+(out.length+1)+'.'); state='quoted'; }
      else { state='plain'; field+=c; }
    }
    if(state==='quoted')fail('Unclosed quoted field at record '+(out.length+1)+'.');
    if(touched || row.length || field || state==='closed')end();
    return out;
  }
  function parse(text, separator='auto') {
    if(typeof text!=='string'||text.length>MAX.chars)fail('Expected a text file of at most 8 MiB.');
    if(text[0]==='\uFEFF')text=text.slice(1);
    if(text.includes('\0'))fail('Unexpected NUL: use a UTF-8 delimited text export.');
    if(!text)fail('Empty file: a header is required.');
    let sep=separator;
    if(sep==='auto'){
      const options=[',','\t',';'], freq=[0,0,0]; let quoted=false;
      for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){i++;continue;}quoted=!quoted;continue;}
        if(!quoted){if(ch==='\r'||ch==='\n')break;const j=options.indexOf(ch);if(j!==-1)freq[j]++;}}
      sep=options[freq.indexOf(Math.max(...freq))];
    }
    if(![',','\t',';'].includes(sep))fail('Unsupported separator.');
    const [columns,...rows]=split(text,sep);
    if(columns.some(x=>x.trim()===''))fail('Blank column name: assign a unique header to every column.');
    if(new Set(columns).size!==columns.length)fail('Duplicate column name: rename the columns before comparing.');
    rows.forEach((r,i)=>{if(r.length!==columns.length)fail('Record '+(i+2)+' has '+r.length+' fields; expected '+columns.length+'.');});
    return {columns,rows,separator:sep};
  }
  function normal(raw,mode){
    if(mode==='exact')return raw;
    const s=raw.trim();
    if(mode==='trim')return s;
    if(mode==='fold')return s.normalize('NFC').toLowerCase();
    if(mode!=='decimal')fail('Unknown comparison mode.');
    if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s))return null;
    const neg=s[0]==='-', v=s.replace(/^[+-]/,''), [a,b='']=v.split('.');
    const n=(a.replace(/^0+/,'')||'0'), f=b.replace(/0+$/,'');
    return (neg&&(n!=='0'||f)?'-':'')+n+(f?'.'+f:'');
  }
  function validText(v, where){
    if(v.includes('\0'))fail(where+' contains NUL. Use ordinary Unicode text.');
    // Code point matching with /u distinguishes isolated surrogates from valid pairs.
    if(/[\uD800-\uDFFF]/u.test(v))fail(where+' contains invalid Unicode (unpaired surrogate).');
    return v;
  }
  function validate(recipe,left,right){
    if(!object(recipe)||recipe.version!==1||!Array.isArray(recipe.fields)||!recipe.fields.length||recipe.fields.length>MAX.columns)fail('Expected a version 1 recipe with 1–128 mapped fields.');
    const used=[new Set(),new Set(),new Set()];
    let keys=0;
    const fields=recipe.fields.map((f,i)=>{
      if(!object(f)||typeof f.key!=='boolean'||!MODES.includes(f.mode))fail('Invalid role or matching rule at mapping '+(i+1)+'.');
      for(const [j,k] of ['left','right','name'].entries()) { const x=f[k];if(typeof x!=='string'||!x.trim()||used[j].has(x))fail('Missing or repeated '+k+' field at mapping '+(i+1)+'.'); used[j].add(x); }
      validText(f.name,'Output name at mapping '+(i+1));
      if(!left.columns.includes(f.left))fail('Baseline is missing mapped column: '+f.left);
      if(!right.columns.includes(f.right))fail('Incoming file is missing mapped column: '+f.right);
      if(f.key)keys++;
      const output=f.output===undefined?'raw':f.output;
      if(!['raw','normalized'].includes(output))fail('Unknown output format at mapping '+(i+1)+'.');
      return {name:f.name,left:f.left,right:f.right,key:f.key,mode:f.mode,output};
    });
    if(!keys)fail('Select at least one identity key.');
    return {version:1,fields};
  }
  function propose(l,r){
    const fields=l.columns.filter(x=>r.columns.includes(x)).map(x=>({name:x,left:x,right:x,key:false,mode:'exact'}));
    // No guessed joins, not even for a header named "id".
    return {version:1,fields};
  }
  function run(l,r,input){
    const recipe=validate(input,l,r), fs=recipe.fields, ids=fs.map((f,i)=>f.key?i:-1).filter(i=>i!==-1);
    const groups=new Map(), invalid=[];
    function ingest(source,side){
      const ix=fs.map(f=>source.columns.indexOf(f[side]));
      source.rows.forEach((row,j)=>{
        const raw=ix.map(i=>row[i]), norm=raw.map((v,i)=>normal(v,fs[i].mode));
        const record={record:j+2,values:raw};
        let reason=ids.find(i=>norm[i]===null||norm[i].trim()==='');
        if(reason!==undefined){invalid.push({id:'!'+side+':'+(j+2),key:ids.map(i=>raw[i]),status:'invalid',reason:'Missing or invalid key: '+fs[reason].name,left:side==='left'?[record]:[],right:side==='right'?[record]:[],changes:[]});return}
        const key=ids.map(i=>norm[i]), gid=JSON.stringify(key);
        if(!groups.has(gid))groups.set(gid,{id:gid,key,left:[],right:[],bad:new Set()});
        const g=groups.get(gid);g[side].push(record);
        for(let i=0;i<norm.length;i++)if(norm[i]===null)g.bad.add(fs[i].name);
      });
    }
    ingest(l,'left');ingest(r,'right');
    const entries=[];
    for(const g of groups.values()){
      const {id,key,left,right}=g, changes=[];
      let status,reason='';
      if(left.length>1||right.length>1){status='conflict';reason='Identity is not unique: '+left.length+' baseline, '+right.length+' incoming.';}
      else if(g.bad.size){status='invalid';reason='Invalid decimal: '+Array.from(g.bad).join(', ');}
      else if(!left.length)status='added';else if(!right.length)status='removed';else {
        for(let i=0;i<fs.length;i++)if(normal(left[0].values[i],fs[i].mode)!==normal(right[0].values[i],fs[i].mode))changes.push(i);
        status=changes.length?'changed':'equal';
      }
      entries.push({id,key,status,reason,left,right,changes});
    }
    entries.push(...invalid);
    const counts=Object.fromEntries(STATES.map(k=>[k,0]));for(const e of entries)counts[e.status]++;
    return {format:'rowsettle.review.v1',recipe,sources:{left:{columns:l.columns,records:l.rows.length,separator:l.separator},right:{columns:r.columns,records:r.rows.length,separator:r.separator}},counts,entries};
  }
  const editable=s=>s==='added'||s==='removed'||s==='changed';
  // "Keep" means keep baseline values/membership. An unresolved change is never exported silently.
  const sideCode=s=>s==='left'?'A':s==='right'?'B':fail('Invalid source side.');
  const fromCode=c=>c==='A'?'left':c==='B'?'right':null;
  // Field picks follow the immutable ordered indices in entry.changes, not the
  // source column order. The baseline or incoming raw spelling of agreeing
  // fields is preserved explicitly, even for a normalized composite identity.
  function validFieldChoice(e,v){
    if(e.status!=='changed'||!object(v)||!['left','right'].includes(v.unchanged)||
       typeof v.picks!=='string'||v.picks.length!==e.changes.length||
       /[^AB-]/.test(v.picks)||!/[AB]/.test(v.picks))fail('Invalid field choices for this record.');
    return v;
  }
  function pickField(e,old,index,side){
    const j=e.changes.indexOf(index),code=sideCode(side);
    if(e.status!=='changed'||j===-1)fail('Only differing fields of a unique changed record can be chosen.');
    let unchanged='left',picks='-'.repeat(e.changes.length);
    if(old==='left'||old==='right'){unchanged=old;picks=sideCode(old).repeat(e.changes.length);}
    else if(old!=null){({unchanged,picks}=validFieldChoice(e,old));}
    return {unchanged,picks:picks.slice(0,j)+code+picks.slice(j+1)};
  }
  const complete=v=>v==='left'||v==='right'||(object(v)&&typeof v.picks==='string'&&!v.picks.includes('-'));
  function sourcesByField(review,e,choice){
    validFieldChoice(e,choice);
    const sides=review.recipe.fields.map(()=>choice.unchanged);
    e.changes.forEach((index,i)=>{sides[index]=fromCode(choice.picks[i]);});
    return sides;
  }
  const writeValue=(field,value)=>field.output==='normalized'?normal(value,field.mode):value;
  function outputRow(review,entry,choice){
    const write=(value,i)=>writeValue(review.recipe.fields[i],value);
    if(object(choice)){
      const sides=sourcesByField(review,entry,choice);
      if(sides.includes(null))fail('Finish choosing every differing field before exporting.');
      return sides.map((side,i)=>write(entry[side][0].values[i],i));
    }
    if(choice!=='left'&&choice!=='right')fail('Every difference needs an explicit decision.');
    const chosen=entry[choice][0];return chosen?chosen.values.map(write):null;
  }
  function resolve(review,choices){
    const rows=[];
    for(const e of review.entries){
      if(e.status==='conflict'||e.status==='invalid')fail('Resolve duplicate or invalid input rows and compare again.');
      if(editable(e.status)&&!own(choices,e.id))fail('Every difference needs an explicit decision.');
      const row=outputRow(review,e,e.status==='equal'?'left':choices[e.id]);if(row)rows.push(row);
    }
    return [review.recipe.fields.map(f=>f.name),...rows];
  }
  // Write the old compact format unchanged unless field choices actually exist.
  // v2 adds one short vector per F row; no values or identity strings are stored.
  function checkpoint(review,fingerprint,choices){
    const fieldChoices=[];
    const actions=review.entries.map(e=>{
      if(!editable(e.status)||!own(choices,e.id))return '-';
      const v=choices[e.id];if(!object(v))return sideCode(v);
      validFieldChoice(e,v);fieldChoices.push(sideCode(v.unchanged)+v.picks);return 'F';
    }).join('');
    if(!fieldChoices.length)return {format:'rowsettle.decisions.v1',review:fingerprint,actions};
    return {format:'rowsettle.decisions.v2',review:fingerprint,actions,fieldChoices};
  }
  function readCheckpoint(review,fingerprint,d){
    if(!object(d)||!['rowsettle.decisions.v1','rowsettle.decisions.v2'].includes(d.format)||
       d.review!==fingerprint||typeof d.actions!=='string'||d.actions.length!==review.entries.length)
      fail('This checkpoint does not match this exact comparison.');
    const v2=d.format==='rowsettle.decisions.v2';
    if(v2?(!Array.isArray(d.fieldChoices)||!d.fieldChoices.length):own(d,'fieldChoices'))fail('Unexpected field choices in checkpoint.');
    const choices=Object.create(null);let cursor=0;
    for(let i=0;i<d.actions.length;i++){
      const v=d.actions[i],e=review.entries[i];if(v==='-')continue;
      if(!editable(e.status))fail('Checkpoint contains an unexpected decision.');
      if(v==='F'&&v2){
        const vec=d.fieldChoices[cursor++];if(typeof vec!=='string')fail('Missing field choices in checkpoint.');
        choices[e.id]=validFieldChoice(e,{unchanged:fromCode(vec[0]),picks:vec.slice(1)});
      }else{
        const side=fromCode(v);if(!side)fail('Checkpoint contains an unknown decision.');choices[e.id]=side;
      }
    }
    if(v2&&cursor!==d.fieldChoices.length)fail('Extra field choices in checkpoint.');
    return choices;
  }
  function audit(review,choices){
    const decisions=Object.create(null);let hasFields=false;
    for(const e of review.entries){
      if(!own(choices,e.id))continue;
      const v=choices[e.id];if(!object(v)){decisions[e.id]=v;continue;}
      hasFields=true;
      // The audit should be readable without knowing a positional encoding.
      decisions[e.id]={kind:'fields',complete:complete(v),unchanged:v.unchanged,
        fields:sourcesByField(review,e,v).map((side,i)=>({name:review.recipe.fields[i].name,source:side,record:side?e[side][0].record:null}))};
    }
    return {...review,format:hasFields?'rowsettle.review.v2':review.format,decisions};
  }
  function csv(rows,{guard=false,separator=','}={}){
    if(![',',';','\t'].includes(separator))fail('Unsupported separator.');
    function safeField(x){
      let v=validText(String(x),'CSV cell');
      if(guard && (/^[\s\uFEFF]*[=+@-]/u.test(v)||/^[\t\r\n]/u.test(v)))v="'"+v;
      return v;
    }
    return rows.map((row,i)=>{
      const fields=row.map(safeField);
      if(guard&&i===0&&new Set(fields).size!==fields.length)fail('Spreadsheet-safe output would create duplicate column names. Rename the colliding fields or use exact CSV outside spreadsheet software.');
      // Quote all dialect characters so auto-detection sees only true separators.
      // A literal BOM in the first cell must not masquerade as a file BOM.
      return fields.map(v=>/^[\uFEFF]|[",;\t\r\n]/u.test(v)?'"'+v.replace(/"/g,'""')+'"':v).join(separator);
    }).join('\r\n')+'\r\n';
  }
  return Object.freeze({parse,normal,validate,run,propose,resolve,outputRow,pickField,complete,writeValue,sourcesByField,audit,checkpoint,readCheckpoint,csv,editable,MODES,STATES,MAX});
});

