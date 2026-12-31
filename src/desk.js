(() => {
  'use strict';
  const C=Rowsettle, $=s=>document.getElementById(s), P=12;
  const rawFiles={left:null,right:null};
  const S={left:null,right:null,recipe:{version:1,fields:[]},review:null,choices:Object.create(null),stack:[],page:0,sel:null,reading:{left:0,right:0},rev:0};
  const elem=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
  const clear=n=>n.replaceChildren();
  function notice(msg='',bad=false){$('notice').textContent=msg;$('notice').dataset.error=bad;}
  const pending=()=>Object.keys(S.choices).length>0;
  const replaceOK=()=>!pending()||window.confirm('Replace the current review and clear its decisions? Cancel to save a decisions checkpoint first.');
  window.addEventListener('beforeunload',e=>{if(pending()){e.preventDefault();e.returnValue='';}});
  function invalidate(){$('exportError').hidden=true;S.rev++;S.fieldsPanel=null;S.review=null;document.body.classList.remove('has-review');S.choices=Object.create(null);S.stack=[];S.sel=null;S.page=0;$('review').hidden=true;$('intro').hidden=false;}
  function fileInfo(side){const o=S[side];$(side+'pick').textContent=o?'Replace file':'Choose file';$(side==='left'?'linfo':'rinfo').textContent=o?o.name+' · '+o.data.rows.length+' records · '+o.data.columns.length+' columns · '+({',':'comma',';':'semicolon','\t':'tab'}[o.data.separator]):'No file loaded';}
  function suggest(){S.recipe=S.left&&S.right?C.propose(S.left.data,S.right.data):{version:1,fields:[]};}
  async function read(file,limit=8388608){
    if(file.size>limit)throw Error('File exceeds the '+(limit===8388608?'8 MiB':'allowed')+' limit.');
    return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
  }
  function option(v,txt){const o=elem('option',txt);o.value=v;return o;}
  function select(options,value,label,cb){const n=elem('select');for(const p of options)n.append(option(...p));n.value=value;n.setAttribute('aria-label',label);n.onchange=()=>cb(n.value);return n;}
  function lab(str,node){const n=elem('label',str);n.append(node);return n;}
  function fieldList(){
    const ready=!!(S.left&&S.right);$('add').disabled=$('run').disabled=$('saveRecipe').disabled=!ready;$('recipe').disabled=!ready;
    $('mapsum').textContent=S.recipe.fields.length+' fields · '+S.recipe.fields.filter(f=>f.key).length+' key columns';
    const box=$('fields');clear(box);if(!ready){box.append(elem('p','Choose both source files to start mapping.'));return;}
    S.recipe.fields.forEach((f,i)=>{
      const row=elem('div',undefined,'fieldrow'),n=elem('input');n.type='text';n.value=f.name;n.setAttribute('aria-label','Output name '+(i+1));n.oninput=()=>{if(!replaceOK()){n.value=f.name;return;}f.name=n.value;invalidate();notice('Mapping changed. Compare records again.');};
      const ch=(k,v)=>{if(!replaceOK()){fieldList();return;}f[k]=v;invalidate();$('mapsum').textContent=S.recipe.fields.length+' fields · '+S.recipe.fields.filter(f=>f.key).length+' key columns';notice('Mapping changed. Compare records again.');};
      const opts=t=>[['','Choose column'],...S[t].data.columns.map(c=>[c,c])];
      const left=select(opts('left'),f.left,'Baseline column '+(i+1),v=>ch('left',v)),right=select(opts('right'),f.right,'Incoming column '+(i+1),v=>ch('right',v));
      const m=select([['exact','Exact text'],['trim','Trim edges'],['fold','Trim + lower'],['decimal','Exact decimal']],f.mode,'Compare rule '+(i+1),v=>ch('mode',v));
      const fmt=select([['raw','Original text'],['normalized','Apply rule']],f.output||'raw','Output format '+(i+1),v=>ch('output',v));
      const key=elem('input');key.type='checkbox';key.checked=f.key;key.setAttribute('aria-label','Identity key '+(i+1));key.onchange=()=>ch('key',key.checked);
      const del=elem('button','Remove');del.setAttribute('aria-label','Remove mapping '+(i+1));del.onclick=()=>{if(!replaceOK())return;S.recipe.fields.splice(i,1);invalidate();fieldList();$('add').focus();};
      row.append(lab('Output field',n),lab('Baseline',left),lab('Incoming',right),lab('Compare',m),lab('Write as',fmt),lab('Key ',key),del);box.append(row);
    });
  }
  function parseCurrent(side){
    const src=rawFiles[side];if(!src)return;
    const sep=$(side+'sep').value;
    S[side]={name:src.name,data:C.parse(src.raw,sep==='tab'?'\t':sep)};
    fileInfo(side);suggest();fieldList();$('map').open=!!(S.left&&S.right);
    notice(S.left&&S.right?'Choose key columns and compare.':'Choose the other export.');
  }
  for(const side of ['left','right']){
    $(side+'sep').onchange=()=>{
      if(!rawFiles[side])return;
      if(!replaceOK()){$(side+'sep').value=rawFiles[side].selection||'auto';return;}rawFiles[side].selection=$(side+'sep').value;
      S[side]=null;invalidate();fileInfo(side);fieldList();
      try{parseCurrent(side);}catch(e){notice(rawFiles[side].name+': '+e.message,true);}
    };
    $(side).onchange=async()=>{
      const file=$(side).files[0];if(!file)return;if(!replaceOK()){$(side).value='';return;}
      const gen=++S.reading[side];rawFiles[side]=null;S[side]=null;invalidate();fileInfo(side);fieldList();notice('Reading '+file.name+'…');
      try{const raw=await read(file);if(gen!==S.reading[side])return;rawFiles[side]={name:file.name,raw,selection:$(side+'sep').value};parseCurrent(side);}
      catch(e){if(gen===S.reading[side])notice(file.name+': '+e.message,true);}finally{if(gen===S.reading[side])$(side).value='';}
    };
  }
  $('add').onclick=()=>{if(!replaceOK())return;S.recipe.fields.push({name:'',left:'',right:'',key:false,mode:'exact'});invalidate();fieldList();$('fields').lastChild.querySelector('input').focus();};
  function compare(){if(!replaceOK())return;invalidate();try{S.review=C.run(S.left.data,S.right.data,S.recipe);S.recipe=S.review.recipe;fieldList();document.body.classList.add('has-review');$('filter').value='attention';$('search').value='';$('review').hidden=false;$('intro').hidden=true;$('map').open=false;$('out').open=false;notice('Comparison ready. Inputs have not been changed.');render();}catch(e){notice(e.message,true);$('map').open=true;}}
  $('run').onclick=compare;
  function loadExample(data,names,message){
    if(!replaceOK())return false;invalidate();
    for(const side of ['left','right']){
      ++S.reading[side];$(side+'sep').value='auto';const name='Sample · '+names[side];
      rawFiles[side]={name,raw:data[side]};S[side]={name,data:C.parse(data[side])};$(side).value='';fileInfo(side);
    }
    S.recipe=JSON.parse(JSON.stringify(data.recipe));fieldList();compare();notice(message);return !!S.review;
  }
  $('example').onclick=()=>loadExample(RowsettleSample,{left:'stock-register.csv',right:'warehouse-count.csv'},'Sample loaded: the stock register and a warehouse count. Choose a record to inspect.');
  $('mixedExample').onclick=()=>{
    if(loadExample(RowsettleFieldSample,{left:'catalog.csv',right:'count-sheet.csv'},'Stocktake example: keep the catalog price for R-017 and take its new warehouse count.')){
      S.fieldsPanel={id:S.sel,open:true};render();$('field-mode')?.focus();
    }
  };
  function button(str,fn){const b=elem('button',str);b.onclick=fn;return b;}
  function download(name,text,type){const a=elem('a');const url=URL.createObjectURL(new Blob([text],{type}));a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  function jsonfile(name,v){download(name,JSON.stringify(v,null,2)+'\n','application/json');}
  $('saveRecipe').onclick=()=>{try{jsonfile('rowsettle-recipe.json',C.validate(S.recipe,S.left.data,S.right.data));notice('Recipe exported. It contains field names and rules, not records.');}catch(e){notice(e.message,true);}};
  $('recipe').onchange=async()=>{const f=$('recipe').files[0],rev=S.rev;if(!f)return;try{const raw=await read(f,262144);if(rev!==S.rev)return;const recipe=C.validate(JSON.parse(raw),S.left.data,S.right.data);if(!replaceOK())return;invalidate();S.recipe=recipe;fieldList();$('map').open=true;notice('Recipe loaded. Compare records to apply it.');}catch(e){notice(e.message,true);}finally{$('recipe').value='';}};
  C.STATES.forEach(k=>$('filter').append(option(k,k[0].toUpperCase()+k.slice(1))));
  const visible=()=>{const q=$('search').value.toLowerCase(),s=$('filter').value;return S.review.entries.filter(x=>(s==='all'||(s==='attention'?x.status!=='equal':s==='unfinished'?C.editable(x.status)&&!C.complete(S.choices[x.id]):x.status===s))&&(!q||x.key.some(k=>k.toLowerCase().includes(q))));};
  for(const name of ['filter','search'])$(name).addEventListener(name==='filter'?'change':'input',()=>{S.page=0;S.sel=null;render();});
  $('prev').onclick=()=>{S.page--;S.sel=null;render();};$('next').onclick=()=>{S.page++;S.sel=null;render();};
  function decide(list,choice){const old=[];for(const e of list){const before=S.choices[e.id];if(!C.editable(e.status)||before===choice||((before&&typeof before==='object')&&(choice&&typeof choice==='object')&&before.unchanged===choice.unchanged&&before.picks===choice.picks))continue;old.push([e.id,before||null]);if(choice==null)delete S.choices[e.id];else S.choices[e.id]=choice;}
    if(old.length){S.stack.push(old);if(S.stack.length>30)S.stack.shift();}render();notice(old.length+' decision'+(old.length===1?'':'s')+' updated.');}
  for(const [id,side] of [['bulkLeft','left'],['bulkRight','right']])$(id).onclick=()=>decide(visible().filter(e=>!S.choices[e.id]),side);
  $('undo').onclick=()=>{const prev=S.stack.pop();if(!prev)return;for(const [id,s] of prev){if(s)S.choices[id]=s;else delete S.choices[id];}render();notice('Last decision action undone.');};
  const sourceLabel=side=>side==='left'?'A · Baseline':'B · Incoming';
  const split=v=>v!=null&&typeof v==='object';
  const picked=v=>v.picks.replace(/-/g,'').length;
  const decisionLabel=v=>v==='left'?'Keep A':v==='right'?'Use B':split(v)?'Fields '+picked(v)+'/'+v.picks.length:'Undecided';
  function restoreDecisionFocus(e,id){
    // A completed row vanishes from Unfinished decisions. Do not leave focus
    // on the same field button in a different identity.
    const target=S.sel===e.id?$(id):null;
    (target||$('register').querySelector('tr.selected button')||$('filter')).focus();
  }
  function appendValue(cell,raw){
    if(raw===''){
      const mark=elem('span','Empty cell','emptyvalue');mark.append(elem('span',' (zero characters)','sr'));cell.append(mark);return;
    }
    // Literal sentinel-like text must not look or sound like a zero-length cell.
    if(['(empty)','Empty cell','—','No source record'].includes(raw))cell.append(elem('span','Literal text:','literal-label'));
    cell.append(elem('span',raw,'rawvalue'));
  }
  function inspect(e){
    const box=$('inspection');clear(box);if(!e){box.append(elem('p','Select a record from the register.'));return;}
    box.append(elem('h4',e.key.map(k=>k||'(empty)').join(' / ')),elem('p',e.reason||({changed:'Mapped values differ.',added:'Present only in the incoming file.',removed:'Present only in the baseline file.',equal:'All mapped values agree under the recipe.'}[e.status]||'')));
    const pos=list=>list.map(v=>v.record).slice(0,10).join(', ')+(list.length>10?'…':'');
    box.append(elem('p','A record: '+(pos(e.left)||'—')+'    ·    B record: '+(pos(e.right)||'—'),'sourcepos'));
    const choice=S.choices[e.id],open=e.status==='changed'&&(S.fieldsPanel?.id===e.id?S.fieldsPanel.open:split(choice));
    if(C.editable(e.status)){
      const bar=elem('div',undefined,'bar choice');
      bar.setAttribute('role','group');bar.setAttribute('aria-label','Decision for this record');
      for(const [side,title] of [['left','Keep baseline'],['right','Use incoming']]){
        const b=button(title,()=>{if(e.status==='changed')S.fieldsPanel={id:e.id,open:!!open};decide([e],side);restoreDecisionFocus(e,'row-'+side);});b.id='row-'+side;
        b.setAttribute('aria-pressed',String(choice===side));bar.append(b);
      }
      if(e.status==='changed'){
        const toggle=button(open?'Hide field controls':'Choose by field',()=>{
          S.fieldsPanel={id:e.id,open:!open};render();$('field-mode')?.focus();
        });
        toggle.id='field-mode';toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-controls','field-evidence');bar.append(toggle);
      }
      box.append(bar);
    }
    if(open||split(choice)){
      const unchanged=split(choice)?choice.unchanged:choice==='right'?'right':'left';
      const info=elem('p',(open?'Choose A or B for each changed field. ':'')+'Keys and agreeing fields keep '+sourceLabel(unchanged)+'; the recipe still controls output formatting.','fieldhint');
      box.append(info);
    }
    const t=elem('table',undefined,'data');t.id='field-evidence';const h=elem('thead'),tr=elem('tr');['Output field','A · Baseline','B · Incoming'].forEach(x=>{const th=elem('th',x);th.scope='col';tr.append(th);});h.append(tr);t.append(h);
    const tb=elem('tbody');S.recipe.fields.forEach((f,i)=>{const r=elem('tr');const th=elem('th',f.name);th.scope='row';
      const pos=e.changes.indexOf(i),source=split(choice)?({A:'left',B:'right'}[choice.picks[pos]]):choice;
      if(pos!==-1){
        r.className='diff';th.append(elem('span',' (changed)','sr'));
        if(!source)th.append(elem('span','No choice yet','fieldstate'));
        if(source&&f.output==='normalized'){
          const raw=e[source][0].values[i],written=C.writeValue(f,raw);
          if(raw!==written)th.append(elem('span','Writes: '+(written===''?'empty cell (zero characters)':written),'writevalue'));
        }
      }r.append(th);for(const side of ['left','right']){
        const n=e[side].length,td=elem('td');
        if(!n)td.append(elem('span','No source record','emptyvalue'));
        else{
          for(const [j,witness] of e[side].slice(0,4).entries()){
            if(j)td.append(document.createElement('br'));
            appendValue(td,witness.values[i]);
          }
          if(n>4)td.append(elem('span','… '+(n-4)+' more (see audit)','literal-label'));
        }
        if(!open&&pos!==-1&&source===side)td.append(elem('span','Selected '+(side==='left'?'A':'B'),'selectedsource'));
        if(open&&pos!==-1){
          const mark=side==='left'?'A':'B',id='pick-'+i+'-'+side;
          const selected=split(choice)?choice.picks[pos]===mark:choice===side;
          const b=button((selected?'Selected ':'Use ')+mark,()=>{
            const next=C.pickField(e,S.choices[e.id],i,side);decide([e],next);
            notice(f.name+': '+sourceLabel(side)+'. '+picked(next)+' of '+next.picks.length+' changed fields chosen.');
            restoreDecisionFocus(e,id);
          });
          b.className='fieldpick';b.id=id;b.setAttribute('aria-label','Use '+(side==='left'?'baseline':'incoming')+' for '+f.name);b.setAttribute('aria-pressed',String(selected));td.append(b);
        }
        r.append(td);
      }tb.append(r);});t.append(tb);box.append(t);
    if(split(choice)){
      const bar=elem('div',undefined,'fieldstatus');
      bar.append(elem('span',picked(choice)+' of '+choice.picks.length+' changed fields chosen'+(C.complete(choice)?' · Ready':'. Finish this record before exporting.')));
      const reset=button('Clear this record',()=>{S.fieldsPanel={id:e.id,open:true};decide([e],null);notice('Record is undecided. Undo can restore its field choices.');$('field-mode')?.focus();});
      bar.append(reset);box.append(bar);
    }
  }
  function render(){const rev=S.review;if(!rev)return;const all=visible(), pages=Math.max(1,Math.ceil(all.length/P));S.page=Math.max(0,Math.min(pages-1,S.page));const slice=all.slice(S.page*P,(S.page+1)*P);
    if(!slice.some(e=>e.id===S.sel))S.sel=slice[0]?.id||null;
    clear($('register'));for(const e of slice){const row=elem('tr');const b=button(e.key.map(k=>k||'(empty)').join(' / '),()=>{S.sel=e.id;render();if(matchMedia('(max-width:800px)').matches){$('inspector').focus();}else{$('register').querySelector('tr.selected button')?.focus();}});b.className='key';b.setAttribute('aria-pressed',String(S.sel===e.id));const td=elem('td');td.append(b);row.append(td,elem('td',e.status,'status st-'+e.status),elem('td',C.editable(e.status)?decisionLabel(S.choices[e.id]):'—'));if(S.sel===e.id)row.className='selected';$('register').append(row);}
    const {counts:c}=rev, nd=c.added+c.removed+c.changed,started=Object.values(S.choices),done=started.filter(C.complete).length,partial=started.length-done, exceptions=c.invalid+c.conflict;
    $('totals').textContent=c.changed+' changed · '+c.added+' added · '+c.removed+' removed · '+c.equal+' equal · '+exceptions+' exceptions';
    $('progress').textContent=done+' / '+nd+' decisions'+(partial?' · '+partial+' partial':'');$('page').textContent=all.length?(S.page*P+1)+'–'+(S.page*P+slice.length)+' of '+all.length:'0 records';$('prev').disabled=!S.page;$('next').disabled=S.page>=pages-1;$('empty').hidden=!!all.length;
    $('merge').disabled=!!exceptions||done<nd;$('undo').disabled=!S.stack.length;const todo=all.some(e=>C.editable(e.status)&&!S.choices[e.id]);$('bulkLeft').disabled=$('bulkRight').disabled=!todo;
    inspect(slice.find(e=>e.id===S.sel));
    if(slice.length){
      const back=button('Back to selected record',()=>$('register').querySelector('tr.selected button')?.focus());
      back.className='mobileback';$('inspection').append(back);
    }
    if($('preview').open)preview();
  }
  function preview(){
    const box=$('previewbody');clear(box);if(!S.review)return;
    let kept=0,unresolved=0;const first=[];
    for(const e of S.review.entries){
      const side=e.status==='equal'?'left':S.choices[e.id];if(!C.complete(side)){unresolved++;continue;}
      const row=C.outputRow(S.review,e,side);if(row){kept++;if(first.length<15)first.push(row);}
    }
    box.append(elem('p','Preview: '+Math.min(kept,15)+' of '+kept+' currently included rows. '+unresolved+' undecided or blocked. Before optional spreadsheet escaping.'));
    if(!first.length)return;
    const t=elem('table',undefined,'data previewtable'),h=elem('thead'),r=elem('tr'),body=elem('tbody');
    for(const f of S.recipe.fields)r.append(elem('th',f.name));h.append(r);t.append(h);
    for(const row of first){const tr=elem('tr');for(const v of row){const td=elem('td');appendValue(td,v);tr.append(td);}body.append(tr);}t.append(body);
    const wrap=elem('div',undefined,'tablescroll');wrap.tabIndex=0;wrap.setAttribute('aria-label','Scrollable merged preview');wrap.append(t);box.append(wrap);
  }
  $('preview').ontoggle=()=>{if($('preview').open)preview();};
  $('guard').onchange=()=>{$('exportError').hidden=true;};
  $('merge').onclick=()=>{$('exportError').hidden=true;try{const rows=C.resolve(S.review,S.choices);download('rowsettle-merged.csv',C.csv(rows,{guard:$('guard').checked}),'text/csv;charset=utf-8');notice((rows.length-1)+' mapped records exported.');}catch(e){notice(e.message,true);$('exportError').textContent=e.message;$('exportError').hidden=false;}};
  $('audit').onclick=()=>{jsonfile('rowsettle-review.json',C.audit(S.review,S.choices));notice('Audit exported with source values, source record numbers and decisions.');};
  async function fingerprint(review){if(!globalThis.crypto?.subtle)throw Error('Decision checkpoints need a browser with Web Crypto. Use localhost or export the audit.');const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(review)));return [...new Uint8Array(h)].map(n=>n.toString(16).padStart(2,'0')).join('');}
  $('decisions').onclick=async()=>{const rev=S.review;try{const digest=await fingerprint(rev);if(!rev||S.review!==rev)return;jsonfile('rowsettle-decisions.json',C.checkpoint(rev,digest,S.choices));notice('Decision checkpoint exported. It is bound to this comparison.');}catch(e){notice(e.message,true);}};
  $('restore').onchange=async()=>{const f=$('restore').files[0],rev=S.review;if(!f)return;try{const input=JSON.parse(await read(f));const hash=await fingerprint(rev);if(rev!==S.review)return;
    const choices=C.readCheckpoint(rev,hash,input);if(!replaceOK())return;S.choices=choices;S.stack=[];render();notice('Decisions restored.');}catch(e){notice(e.message,true);}finally{$('restore').value='';}};
  fieldList();
})();
