import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicLogbook} from '../functions/_lib/public-logbook.js';

const pages=['resume','logbook'];
const read=page=>readFileSync(new URL('../'+page+'/index.html',import.meta.url),'utf8');
const data=publicLogbook([{kind:'carryover',payload:{total:8088,PIC:8044.9,airplaneMEL:12,actualInstrument:272.6,simulatedInstrument:1141.9,simulatorFTD:282.1}}]);

test('the printable HTML snapshots contain the same public figures and accessible navigation',()=>{
 for(const page of pages){
  const html=read(page);
  for(const {career} of data.totals.filter(t=>t.career!==null)){
   const value=career.toLocaleString('en-US',{minimumFractionDigits:1});
   assert.ok(html.includes('>'+value+(page==='resume'?' h':'')+'<'),value);
  }
  assert.match(html,/Recorded through July 2025/);
  assert.match(html,/data-print disabled/);
  assert.match(html,/class="skip" href="#[\w-]+"/);
  assert.doesNotMatch(html,/Single-engine airplane|Simulated instrument|Administrator sign in/);
 }
});

test('both renderers use refreshed figures and retain a dated snapshot on failure',async t=>{
 globalThis.location={hostname:'jerrymarottaaviation.com',search:''};
 t.after(()=>{delete globalThis.document;delete globalThis.location});
 let response=data;
 t.mock.method(globalThis,'fetch',async()=>({ok:!!response,json:async()=>response}));
 for(const page of pages){
  const file=page==='resume'?'resume-v2':'public-logbook-v2';
  for(const mode of ['live','offline','incomplete']){
   const ids=new Map();
   const node=()=>({children:[],append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items},closest(){return this},addEventListener(){}});
   const lookup=id=>{if(!ids.has(id))ids.set(id,node());return ids.get(id)};
   globalThis.document={querySelector:lookup,getElementById:lookup,createElement:node};
   response=mode==='live'?data:mode==='offline'?null:{...data,totals:[]};
   lookup('[data-print]').disabled=true;
   await import('../js/'+file+'.js?test='+mode);
   await new Promise(resolve=>setImmediate(resolve));
   assert.equal(lookup('[data-print]').disabled,false);
   const target=lookup(page==='resume'?'resume-hours':'experience-body');
   assert.equal(target.children.length,mode==='live'?10:0);
   assert.equal(lookup('[data-report-date]').textContent,(mode==='live'?'':'Saved report · ')+'Recorded through July 2025');
  }
 }
});
