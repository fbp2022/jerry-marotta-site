import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {normalizeFlight,normalizeImport,normalizeCarryover,aircraftBreakdown,totals,flightsCsv} from '../js/logbook-core.js';
import {routeLogbook} from '../functions/_lib/logbook.js';
import {onRequest} from '../functions/api/admin/[[path]].js';
const fixture={id:'flight-test',date:'2025-01-01',duration:1.5,airplaneSEL:1.5,PIC:1.5,aircraftModel:'C172',aircraftIdentifierRaw:'N12345',routeRaw:'AAA-BBB',remarksPartial:'=1+2'};
const payload={schema:'jerry-logbook-draft-v1',entries:[{...fixture,status:'verified'}],carryover:{total:10,airplaneSEL:10},endorsements:[]};
test('legacy import preserves recorded values without approval states',()=>{let x=normalizeImport(payload);assert.equal('status' in x.entries[0],false);assert.equal(totals(x.entries,x.carryover).duration.career,11.5);assert.equal(totals(x.entries,x.carryover).night.career,null);assert.equal(aircraftBreakdown(x.entries)[0].hours,1.5);assert.match(flightsCsv(x.entries),/"'=1\+2"/);});
test('reject invalid values, impossible dates and duplicate IDs without approval gates',()=>{assert.throws(()=>normalizeFlight({...fixture,duration:-1}));assert.throws(()=>normalizeFlight({...fixture,date:'2025-02-30'}));assert.throws(()=>normalizeImport({...payload,entries:[fixture,fixture]}));assert.throws(()=>normalizeCarryover({checkpoint:{total:50,through:'2025-02-30'}}));assert.equal(normalizeFlight({...fixture,status:'verified'}).status,undefined);assert.deepEqual(normalizeFlight({...fixture,reviewFlags:['Source note']}).sourceNotes,['Source note']);});
test('dated career totals count only future flights, preserving unknown categories',()=>{
 const carry=normalizeCarryover({total:50,PIC:40,actualInstrument:5,checkpoint:{through:'2025-07-05',total:100,PIC:90}});
 const entries=[{...fixture,date:'2025-07-05',duration:2,PIC:2},{...fixture,date:'2025-07-06',duration:3,PIC:3},{...fixture,date:null,dateProvisional:'2025-07-07?',duration:1,PIC:1},{...fixture,date:null,dateProvisional:'unknown',duration:10,PIC:10}];
 const t=totals(entries,carry);assert.equal(t.duration.career,104);assert.equal(t.PIC.career,94);assert.equal(t.duration.period,16);assert.equal(t.actualInstrument.career,5);assert.equal(t.night.career,null);
});

const url='https://jerry-marotta-aviation.pages.dev/api/admin/logbook', email='test@example.com';
function req(method,body,origin=new URL(url).origin){return new Request(url,{method,headers:{Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});}
function d1(){const raw=new DatabaseSync(':memory:');raw.exec('CREATE TABLE audit_log (email TEXT,action TEXT,entity TEXT,entity_id TEXT,summary TEXT)');function prep(sql,args=[]){return {bind(...a){return prep(sql,a);},async all(){return {results:raw.prepare(sql).all(...args)};},async run(){return {meta:{changes:Number(raw.prepare(sql).run(...args).changes)}};}};}return {raw,prepare:prep,async batch(xs){raw.exec('BEGIN');try{let out=[];for(const x of xs)out.push(await x.run());raw.exec('COMMIT');return out;}catch(e){raw.exec('ROLLBACK');throw e;}}};}
test('Access fails closed before database access',async()=>{const db={prepare(){throw Error('must never call');}};const r=await onRequest({request:req('GET'),env:{DB:db,ACCESS_TEAM_DOMAIN:'example.com',ACCESS_AUD:'aud',ADMIN_EMAILS:email},params:{path:['logbook']}});assert.equal(r.status,401);});
test('auth route data operations: same-origin, idempotency, update revision and audit',async()=>{const db=d1();await assert.rejects(()=>routeLogbook('POST','import',req('POST',payload,'https://wrong.example'),db,email),e=>e.status===403);
let r=await routeLogbook('POST','import',req('POST',payload),db,email);assert.equal((await r.json()).inserted,3);
r=await routeLogbook('POST','import',req('POST',payload),db,email);assert.equal((await r.json()).inserted,0);
r=await routeLogbook('GET',undefined,req('GET'),db,email);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal((await r.json()).records.length,4);
const b={kind:'flight',id:fixture.id,payload:{...fixture,status:'verified'},expectedRevision:1};
r=await routeLogbook('PUT',undefined,req('PUT',b),db,email);assert.equal(r.status,200);
await assert.rejects(()=>routeLogbook('PUT',undefined,req('PUT',b),db,email),e=>e.status===409);
assert.equal(db.raw.prepare("SELECT count(*) AS n FROM audit_log WHERE action='update'").get().n,1);
});

test('aircraft registry creates, edits, removes and backs up types separately from flight time',async()=>{
 const db=d1(), model={kind:'aircraft',id:'aircraft-1',payload:{model:'Cessna 172'}};
 await assert.rejects(()=>routeLogbook('POST',undefined,req('POST',model,'https://wrong.example'),db,email),e=>e.status===403);
 await routeLogbook('POST',undefined,req('POST',model),db,email);
 await assert.rejects(()=>routeLogbook('POST',undefined,req('POST',{...model,id:'aircraft-2',payload:{model:' c172 '}}),db,email),e=>e.status===409);
 await assert.rejects(()=>routeLogbook('POST',undefined,req('POST',{...model,id:'aircraft-2',payload:{model:'   '}}),db,email),e=>e.status===400);
 const backup={...payload,aircraftTypes:[{id:'aircraft-1',model:'Cessna 172'},{id:'aircraft-2',model:'Cessna 182'}]};
 const imp=await routeLogbook('POST','import',req('POST',backup),db,email);assert.equal((await imp.json()).inserted,4);
 const edited={...model,payload:{model:'Cessna 172S'},expectedRevision:1};
 await routeLogbook('PUT',undefined,req('PUT',edited),db,email);
 await assert.rejects(()=>routeLogbook('PUT',undefined,req('PUT',edited),db,email),e=>e.status===409);
 const r=await routeLogbook('GET',undefined,req('GET'),db,email);const records=(await r.json()).records;
 assert.equal(records.find(x=>x.id==='aircraft-1').payload.model,'Cessna 172S');assert.equal(records.filter(x=>x.kind==='aircraft').length,2);
 await routeLogbook('DELETE',undefined,req('DELETE',{kind:'aircraft',id:'aircraft-1',expectedRevision:2}),db,email);
 const finish=await routeLogbook('GET',undefined,req('GET'),db,email);assert.equal((await finish.json()).records.filter(x=>x.kind==='aircraft').length,1);
 assert.equal(db.raw.prepare("SELECT count(*) AS n FROM logbook_records WHERE kind='flight'").get().n,1);
});

test('legacy database is upgraded in place; current totals and provenance retained',async()=>{
 const db=d1();await routeLogbook('GET',undefined,req('GET'),db,email);
 db.raw.prepare("INSERT INTO logbook_records (kind,id,payload) VALUES (?,?,?)").run('carryover','career',JSON.stringify({total:8088,PIC:8044.9,airplaneSEL:8088,status:'as_written_unreconciled',notes:['source note']}));
 db.raw.prepare("INSERT INTO logbook_records (kind,id,payload) VALUES (?,?,?)").run('flight',fixture.id,JSON.stringify({...fixture,status:'draft_needs_review',reviewFlags:['original source note']}));
 let r=await routeLogbook('GET',undefined,req('GET'),db,email), records=(await r.json()).records;
 const flight=records.find(x=>x.kind==='flight'),carry=records.find(x=>x.kind==='carryover');
 assert.equal(flight.payload.status,undefined);assert.equal(flight.payload.reviewFlags,undefined);assert.deepEqual(flight.payload.sourceNotes,['original source note']);
 assert.equal(carry.payload.checkpoint.total,8235.3);assert.equal(carry.payload.total,8088);assert.deepEqual(carry.payload.notes,['source note']);
 assert.equal(totals([flight.payload],carry.payload).duration.career,8235.3);
 r=await routeLogbook('GET',undefined,req('GET'),db,email);assert.equal((await r.json()).records.find(x=>x.kind==='carryover').revision,carry.revision);
});
test('qualifications create and update with revision; public fields constrained',async()=>{
 const db=d1(),q={kind:'qualifications',id:'pilot',payload:{certificates:['CFII'],medical:'Second class',flightReview:'2025-07-05',extra:'secret'}};
 const r=await routeLogbook('GET',undefined,req('GET'),db,email);assert.equal((await r.json()).records.find(x=>x.kind==='qualifications').revision,null);
 await routeLogbook('POST',undefined,req('POST',q),db,email);
 await assert.rejects(()=>routeLogbook('PUT',undefined,req('PUT',{...q,expectedRevision:1,payload:{...q.payload,medical:'invalid'}}),db,email),e=>e.status===400);
 await routeLogbook('PUT',undefined,req('PUT',{...q,expectedRevision:1,payload:{...q.payload,certificates:['Gold Seal CFI','CFII']}}),db,email);
 await assert.rejects(()=>routeLogbook('PUT',undefined,req('PUT',{...q,expectedRevision:1}),db,email),e=>e.status===409);
 const d=await routeLogbook('GET',undefined,req('GET'),db,email),profile=(await d.json()).records.find(x=>x.kind==='qualifications');
 assert.deepEqual(profile.payload,{certificates:['Gold Seal CFI','CFII'],medical:'Second class',flightReview:'2025-07-05'});
});
test('new manual flights require the actual logbook fields, not an approval state',async()=>{
 const db=d1(),b={kind:'flight',id:fixture.id,payload:{...fixture,routeRaw:''}};
 await assert.rejects(()=>routeLogbook('POST',undefined,req('POST',b),db,email),e=>e.status===400);
 const res=await routeLogbook('POST',undefined,req('POST',{...b,payload:fixture}),db,email);assert.equal(res.status,201);
});
