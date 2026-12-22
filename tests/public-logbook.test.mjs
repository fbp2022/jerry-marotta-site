import test from 'node:test';
import assert from 'node:assert/strict';
import {publicLogbook} from '../functions/_lib/public-logbook.js';
import {onRequestGet, onRequestOptions} from '../functions/api/logbook.js';
const fixture=[{kind:'carryover',payload:{status:'as_written_unreconciled',total:100,airplaneSEL:100,airplaneMEL:12,PIC:90,notes:['private note'],source:'private-photo.jpg'}},{kind:'flight',payload:{id:'secret-id',status:'draft_needs_review',date:'2025-07-01',aircraftModel:'C172',duration:2,PIC:2,airplaneSEL:2,remarksPartial:'private student',aircraftIdentifierRaw:'N12345',routeRaw:'private route',source:{file:'private filename'},reviewFlags:['private flags']}},{kind:'endorsement',payload:{id:'private-endorsement',remarks:'private signer'}},{kind:'audit',payload:{source:'private audit'}}];
test('public projection has accurate career numbers and no individual flight or approval metadata',()=>{
 const d=publicLogbook(fixture);
 assert.equal(d.totals.find(x=>x.key==='duration').career,102);
 assert.equal(d.totals.find(x=>x.key==='turbine').career,null);
 assert.equal(d.totals.find(x=>x.key==='PIC').career,92);
 assert.equal(d.categoryDiscrepancy,true);
 assert.equal(d.version,2);assert.deepEqual(d.aircraftTypes,['C172']);
 for(const k of ['review','flights','aircraft','coverage'])assert.equal(k in d,false);
 const s=JSON.stringify(d);
 for(const forbidden of ['secret-id','private','N12345','routeRaw','aircraftIdentifierRaw','remarksPartial','reviewFlags','endorsement','2025-07-01','draft_needs_review','carryover','recordedRows','detailed'])assert.equal(s.includes(forbidden),false,forbidden);
});
test('public handler exposes safe JSON, rejects unavailable database, CORS permits website without credentials',async()=>{
 const req=new Request('https://jerry-marotta-aviation.pages.dev/api/logbook',{headers:{Origin:'https://jerrymarottaaviation.com'}});
 const DB={prepare(sql){if(sql.includes('sqlite_master'))return{async all(){return {results:[]}}};assert.match(sql,/WHERE kind IN \('flight','carryover'\)/);return{async all(){return {results:fixture.filter(x=>x.kind==='flight'||x.kind==='carryover').map(r=>({kind:r.kind,payload:JSON.stringify(r.payload)}))};}};}};
 const r=await onRequestGet({request:req,env:{DB}});
 assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),'https://jerrymarottaaviation.com');assert.equal(r.headers.get('access-control-allow-credentials'),null);
 assert.equal(r.headers.get('cache-control'),'no-store');assert.equal('flights' in await r.json(),false);
 const fail=await onRequestGet({request:req,env:{}});assert.equal(fail.status,503);
 assert.equal(onRequestOptions({request:req}).status,204);
});
test('latest paper career totals supersede overlapping old digital rows; later flights add normally',()=>{
 const d=publicLogbook([{kind:'carryover',payload:{total:8088,PIC:8044.9,actualInstrument:272.6,airplaneMEL:12}},{kind:'flight',payload:{date:'2025-07-05',aircraftModel:'C172',duration:1.5,PIC:1.5}},{kind:'flight',payload:{date:'2025-07-06',aircraftModel:'C182',duration:2,PIC:2,highPerformance:2}}]);
 const t=k=>d.totals.find(x=>x.key===k).career;
 assert.equal(t('duration'),8237.3);assert.equal(t('PIC'),8194.3);assert.equal(t('crossCountry'),7414.4);assert.equal(t('instructionGiven'),7940);assert.equal(t('highPerformance'),619.2);assert.equal(t('actualInstrument'),272.6);assert.equal(t('airplaneMEL'),12);
 assert.equal(JSON.stringify(d).includes('2025-07-05'),false);
});
test('manual aircraft types are published without hours, aliases are merged and totals remain unchanged',()=>{
 const d=publicLogbook([...fixture,{kind:'aircraft',payload:{model:'Cessna 172'}},{kind:'aircraft',payload:{model:'Test aircraft',private:'never publish'}}]);
 assert.deepEqual(d.aircraftTypes,['Cessna 172','Test aircraft']);
 assert.equal(d.totals.find(x=>x.key==='duration').career,102);
 assert.equal('flights' in d,false);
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

test('public profile is an allowlisted qualification summary, not a full private record',()=>{
 const d=publicLogbook([...fixture,{kind:'qualifications',payload:{certificates:['CFII'],medical:'Second class',flightReview:'2025-07-05',certificateNumber:'secret number'}}]);
 assert.deepEqual(d.qualifications,{certificates:['CFII'],medical:'',flightReview:''});
 assert.equal(JSON.stringify(d).includes('secret number'),false);
});
test('marketing content feed uses the same career totals and ignores old manual flight hour facts',async()=>{
 const {onRequestGet:contentGet}=await import('../functions/api/content.js');
 const req=new Request('https://jerry-marotta-aviation.pages.dev/api/content');
 const DB={prepare(sql){return {async all(){assert.match(sql,/logbook_records/);return {results:[{kind:'carryover',payload:JSON.stringify({total:8088,PIC:8044.9})}]};}};},async batch(){return [{results:[{key:'fact:flight_hours',value:'8,500'},{key:'fact:years',value:'35'}]},{results:[]},{results:[]}];}};
 const result=await contentGet({request:req,env:{DB}}),d=await result.json();
 assert.equal(d.facts.flight_hours,'8,200');assert.equal(d.facts.years,'35');
});


test('the public report omits an overlapping single-engine figure and retains a reconciled split',()=>{
 const data=publicLogbook(fixture);
 assert.equal(data.totals.find(t=>t.key==='airplaneSEL').career,null);
 assert.equal(data.totals.find(t=>t.key==='airplaneMEL').career,12);
 assert.equal(fixture[0].payload.airplaneSEL,100);
 const reconciled=structuredClone(fixture);
 reconciled[0].payload.airplaneSEL=88;
 const next=publicLogbook(reconciled);
 assert.equal(next.categoryDiscrepancy,false);
 assert.equal(next.totals.find(t=>t.key==='airplaneSEL').career,90);
});
test('legacy simulated hours remain private until the dated checkpoint supplies that field',()=>{
 const carry={kind:'carryover',payload:{total:8088,PIC:8044.9,simulatedInstrument:1141.9}};
 const t=d=>d.totals.find(row=>row.key==='simulatedInstrument').career;
 const data=publicLogbook([carry]);
 assert.equal(data.asOfMonth,'2025-07');
 assert.equal(t(data),null);
 assert.equal(carry.payload.simulatedInstrument,1141.9);
 const checkpoint={through:'2025-07-05',total:8235.3,simulatedInstrument:100};
 const rows=[{kind:'carryover',payload:{...carry.payload,checkpoint}},
  {kind:'flight',payload:{date:'2025-07-05',duration:1,simulatedInstrument:1}},
  {kind:'flight',payload:{date:'2025-08-12',duration:2,simulatedInstrument:1.5}}];
 const next=publicLogbook(rows);
 assert.equal(t(next),101.5);
 assert.equal(next.asOfMonth,'2025-08');
 assert.ok(!JSON.stringify(next).includes('2025-08-12'));
});
test('medical class and last review require separate explicit publication choices',()=>{
 const show=options=>publicLogbook([{kind:'qualifications',payload:{certificates:['CFII'],medical:'First class',flightReview:'2025-07-05',...options}}]).qualifications;
 assert.deepEqual(show({publishMedical:true}),{certificates:['CFII'],medical:'First class',flightReview:''});
 assert.deepEqual(show({publishFlightReview:true,publishMedical:'false'}),{certificates:['CFII'],medical:'',flightReview:'2025-07-05'});
});
