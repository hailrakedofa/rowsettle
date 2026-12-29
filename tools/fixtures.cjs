'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const base=path.resolve(__dirname,'..'),ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(base,'src/sample.js'),'utf8'),ctx);
const s=ctx.RowsettleSample,C=require('../src/engine.js'),w=(n,x)=>fs.writeFileSync(path.join(base,'examples',n),x);
const json=o=>JSON.stringify(o,null,2)+'\n';w('stock-register.csv',s.left);w('warehouse-count.csv',s.right);w('stock.recipe.json',json(s.recipe));
const report=C.run(C.parse(s.left),C.parse(s.right),s.recipe), choices=Object.fromEntries(report.entries.filter(e=>C.editable(e.status)).map(e=>[e.id,'right']));
w('accept-incoming.decisions.json',json(C.checkpoint(report,crypto.createHash('sha256').update(JSON.stringify(report)).digest('hex'),choices)));w('expected-merged.csv',C.csv(C.resolve(report,choices)));
w('warehouse-duplicate.csv',s.right+'B-208;Leeds;Additional line;6\r\n');
