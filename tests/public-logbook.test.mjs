import test from 'node:test';
import assert from 'node:assert/strict';
import {publicLogbook} from '../functions/_lib/public-logbook.js';
import {onRequestGet, onRequestOptions} from '../functions/api/logbook.js';
const fixture=[{kind:'carryover',payload:{status:'as_written_unreconciled',total:100,airplaneSEL:100,airplaneMEL:12,PIC:90,notes:['private note'],source:'private-photo.jpg'}},{kind:'flight',payload:{id:'secret-id',status:'draft_needs_review',date:'2025-07-01',aircraftModel:'C172',duration:2,PIC:2,airplaneSEL:2,remarksPartial:'private student',aircraftIdentifierRaw:'N12345',routeRaw:'private route',source:{file:'private filename'},reviewFlags:['private flags']}},{kind:'endorsement',payload:{id:'private-endorsement',remarks:'private signer'}},{kind:'audit',payload:{source:'private audit'}}];
test('public projection has accurate numbers, coverage and explicit reconciliation warning',()=>{
 const d=publicLogbook(fixture);
 assert.equal(d.totals.find(x=>x.key==='duration').career,102);
 assert.equal(d.totals.find(x=>x.key==='turbine').career,null);
 assert.equal(d.totals.find(x=>x.key==='PIC').career,92);
 assert.equal(d.categoryDiscrepancy,true);
 assert.equal(d.review.provisional,true);
 assert.equal(d.flights.length,1);assert.equal(d.flights[0].status,'draft_needs_review');
 assert.equal(d.aircraft[0].hours,2);
 const s=JSON.stringify(d);
 for(const forbidden of ['secret-id','private','N12345','routeRaw','aircraftIdentifierRaw','remarksPartial','reviewFlags','endorsement'])assert.equal(s.includes(forbidden),false,forbidden);
});
test('public handler exposes safe JSON, rejects unavailable database, CORS permits website without credentials',async()=>{
 const req=new Request('https://jerry-marotta-aviation.pages.dev/api/logbook',{headers:{Origin:'https://jerrymarottaaviation.com'}});
 const DB={prepare(sql){if(sql.includes('sqlite_master'))return{async all(){return {results:[]}}};assert.match(sql,/WHERE kind IN \('flight','carryover'\)/);return{async all(){return {results:fixture.filter(x=>x.kind==='flight'||x.kind==='carryover').map(r=>({kind:r.kind,payload:JSON.stringify(r.payload)}))};}};}};
 const r=await onRequestGet({request:req,env:{DB}});
 assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),'https://jerrymarottaaviation.com');assert.equal(r.headers.get('access-control-allow-credentials'),null);
 assert.equal(r.headers.get('cache-control'),'no-store');assert.equal((await r.json()).flights.length,1);
 const fail=await onRequestGet({request:req,env:{}});assert.equal(fail.status,503);
 assert.equal(onRequestOptions({request:req}).status,204);
});
test('unconfirmed date remains marked preliminary, malformed text is not leaked',()=>{
 const d=publicLogbook([{kind:'flight',payload:{date:null,dateProvisional:'2025-01-01?',aircraftModel:'C182',duration:1}},{kind:'flight',payload:{date:null,dateProvisional:'private text',aircraftModel:'C182',duration:1}}]);
 assert.equal(d.flights[0].date,'2025-01-01');assert.equal(d.flights[0].dateProvisional,true);assert.equal(d.flights[1].date,null);assert.equal(d.coverage.undated,1);assert.equal(d.totals.find(x=>x.key==='duration').career,null);
});

test('manual aircraft types are published without hours, aliases are merged and totals remain unchanged',()=>{
 const d=publicLogbook([...fixture,{kind:'aircraft',payload:{model:'Cessna 172'}},{kind:'aircraft',payload:{model:'Test aircraft',private:'never publish'}}]);
 assert.deepEqual(d.aircraftTypes,['Cessna 172','Test aircraft']);
 assert.equal(d.totals.find(x=>x.key==='duration').career,102);
 assert.equal(d.flights.length,1);
 assert.equal(JSON.stringify(d).includes('never publish'),false);
});
test('public API reads separately entered aircraft without requiring a corresponding flight',async()=>{
 const req=new Request('https://jerry-marotta-aviation.pages.dev/api/logbook');
 const DB={prepare(sql){return{async all(){
  if(sql.includes('sqlite_master'))return {results:[{name:'logbook_aircraft_types'}]};
  if(sql.includes('FROM logbook_aircraft_types'))return {results:[{model:'Test aircraft'}]};
  return {results:fixture.filter(x=>x.kind==='flight'||x.kind==='carryover').map(r=>({kind:r.kind,payload:JSON.stringify(r.payload)}))};
 }};}};
 const r=await onRequestGet({request:req,env:{DB}});assert.equal(r.status,200);assert.deepEqual((await r.json()).aircraftTypes,['C172','Test aircraft']);
});
