#!/usr/bin/env node
'use strict';
const {readFileSync,statSync,writeFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const C=require('./engine.js');
const HELP=`Rowsettle · offline CSV reconciliation
  rowsettle compare BASE INCOMING --recipe FILE [--report FILE] [--check]
  rowsettle merge BASE INCOMING --recipe FILE --decisions FILE --out FILE [--sheet-safe]
  rowsettle propose BASE INCOMING --out FILE

compare writes a summary to stdout. --report writes full audit JSON with source values.
--check exits 0 for equal, 1 for differences, 3 for invalid/duplicate identities.
merge requires an exact decisions checkpoint from the desk; no implicit choices.
propose maps same-name fields only; set at least one key before comparing.
Optional dialect overrides: --left-delim / --right-delim auto|comma|tab|semicolon.
Existing outputs are never overwritten. All files are read locally as UTF-8.
`;
const err=s=>{throw Error(s);};
function read(p,size=8*1024*1024){if(!statSync(p).isFile())err('Not a regular file: '+p);if(statSync(p).size>size)err('Input too large: '+p);const b=readFileSync(p);if(b.length>size)err('Input too large: '+p);return new TextDecoder('utf-8',{fatal:true}).decode(b);}
function save(p,s){writeFileSync(p,s,{encoding:'utf8',flag:'wx'});}
const json=o=>JSON.stringify(o,null,2)+'\n';
function main(args){
  if(!args.length||args[0]==='--help'){process.stdout.write(HELP);return 0;}
  const [cmd,l,r,...rest]=args;
  const opts={compare:['--recipe','--report','--check'],merge:['--recipe','--decisions','--out','--sheet-safe'],propose:['--out']};
  if(!Object.hasOwn(opts,cmd)||!l||!r)err('Expected command and two input paths (see --help).');
  opts[cmd].push('--left-delim','--right-delim');
  const flags=Object.create(null);
  for(let i=0;i<rest.length;i++){const k=rest[i];if(!opts[cmd].includes(k)||Object.hasOwn(flags,k))err('Unknown or repeated option: '+k);if(k==='--check'||k==='--sheet-safe'){flags[k]=true;continue;}if(!rest[i+1]||rest[i+1].startsWith('--'))err('Missing value: '+k);flags[k]=rest[++i];}
  const sep=k=>{const n=flags[k]||'auto',map={auto:'auto',comma:',',tab:'\t',semicolon:';'};if(!Object.hasOwn(map,n))err('Use auto, comma, semicolon or tab for '+k);return map[n];};
  const left=C.parse(read(l),sep('--left-delim')),right=C.parse(read(r),sep('--right-delim'));
  if(cmd==='propose'){if(!flags['--out'])err('Use --out PATH');save(flags['--out'],json(C.propose(left,right)));return 0;}
  if(!flags['--recipe'])err('Use --recipe PATH');const report=C.run(left,right,JSON.parse(read(flags['--recipe'],262144)));
  if(cmd==='compare'){if(flags['--report'])save(flags['--report'],json({...report,decisions:{}}));const c=report.counts;
    process.stdout.write(Object.entries(c).map(([s,n])=>s+': '+n).join(' | ')+'\n');
    return flags['--check']?(c.conflict||c.invalid?3:c.changed||c.removed||c.added?1:0):0;}
  if(!flags['--decisions']||!flags['--out'])err('Use --decisions FILE --out FILE');
  const d=JSON.parse(read(flags['--decisions'])),hash=createHash('sha256').update(JSON.stringify(report)).digest('hex');
  const rows=C.resolve(report,C.readCheckpoint(report,hash,d));
  save(flags['--out'],C.csv(rows,{guard:!!flags['--sheet-safe']}));process.stdout.write((rows.length-1)+' records written.\n');return 0;
}
try{process.exitCode=main(process.argv.slice(2));}catch(e){process.stderr.write('rowsettle: '+e.message+'\n');process.exitCode=2;}
