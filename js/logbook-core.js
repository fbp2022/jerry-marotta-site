// Shared validation and calculation for the private pilot logbook.
export const HOURS = [['duration','Total flight'],['airplaneSEL','Airplane SEL'],['airplaneMEL','Airplane MEL'],['PIC','Pilot in command'],['SIC','Second in command'],['crossCountry','Cross-country'],['night','Night'],['solo','Solo'],['instructionGiven','Flight instruction given'],['groundInstructionGiven','Ground instruction given'],['actualInstrument','Actual instrument'],['simulatedInstrument','Simulated instrument'],['simulatorFTD','Simulator / FTD'],['complex','Complex'],['highPerformance','High performance'],['turbine','Turbine'],['dualReceived','Flight instruction received'],['groundTrainingReceived','Ground training received']];
export const COUNTS = [['dayLandings','Day landings'],['nightLandings','Night landings'],['holds','Holds'],['navTrack','Navigation tracking'],['approachCount','Instrument approaches']];
const allFields = [...HOURS,...COUNTS];
export const idPattern=/^[a-zA-Z0-9-]{1,100}$/;
const clean=(x,max=500)=>typeof x==='string'?x.trim().slice(0,max):'';
const noteList=(x)=>Array.isArray(x)?x.slice(0,30).map(v=>clean(v,1000)).filter(Boolean):[];
const source=(x)=>typeof x==='object'&&x!==null?{file:clean(x.file,120),row:Number.isInteger(x.row)&&x.row>0?x.row:null}:null;
const round=n=>Math.round(n*10)/10;
export function validDate(s){
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  const d=new Date(s+'T00:00:00Z'); return !isNaN(d)&&d.toISOString().slice(0,10)===s;
}
function val(x,key,limit,count=false){
  if(x===null||x===undefined||x==='')return null;
  if(typeof x!=='number'||!Number.isFinite(x)||x<0||x>limit|| (count?!Number.isInteger(x):Math.abs(x*10-Math.round(x*10))>1e-6))throw new Error(key+' must be a nonnegative '+(count?'whole number':'number in tenths')+'.');
  return x;
}
export function normalizeFlight(raw){
  if(!raw||typeof raw!=='object'||!idPattern.test(raw.id||''))throw new Error('Invalid flight ID.');
  const out={id:raw.id,source:source(raw.source),date:validDate(raw.date)?raw.date:null,dateProvisional:clean(raw.dateProvisional,40),aircraftModel:clean(raw.aircraftModel,60),aircraftIdentifierRaw:clean(raw.aircraftIdentifierRaw,60),routeRaw:clean(raw.routeRaw,250),remarksPartial:clean(raw.remarksPartial,4000),approachDetails:clean(raw.approachDetails,1000),sourceNotes:noteList(raw.sourceNotes??raw.reviewFlags)};
  for(const [key] of allFields)out[key]=val(raw[key],key,COUNTS.some(([k])=>k===key)?999:48,COUNTS.some(([k])=>k===key));
  if(!(out.duration>0)||!out.aircraftModel)throw new Error('Flight duration and aircraft model are required.');
  if(raw.date&&!out.date)throw new Error('Invalid flight date.');
  return out;
}
export function normalizeCarryover(raw){
  if(!raw||typeof raw!=='object')throw new Error('Invalid carryover record.');
  const o={source:clean(raw.source,250),notes:noteList(raw.notes)};
  for(const [key] of allFields){const k=key==='duration'?'total':key;o[k]=val(raw[k],k,1000000,COUNTS.some(([x])=>x===key));}
  if(raw.checkpoint!=null)o.checkpoint=normalizeCheckpoint(raw.checkpoint);
  return o;
}
// An inclusive dated set of lifetime totals. Older detailed records remain
// available in the private logbook but must not contribute twice.
export function normalizeCheckpoint(raw){
  if(!validDate(raw?.through))throw new Error('Enter the date through which career totals are recorded.');
  const o={through:raw.through,source:clean(raw.source,250)};
  for(const [key] of allFields){const k=key==='duration'?'total':key;if(raw[k]!=null&&raw[k]!=='')o[k]=val(raw[k],k,1000000,COUNTS.some(([x])=>x===key));}
  if(o.total==null)throw new Error('Enter the total flight hours.');
  return o;
}
export const DEFAULT_QUALIFICATIONS=Object.freeze({
  certificates:['FAA Gold Seal Certified Flight Instructor (CFI)','Certified Flight Instructor – Instrument (CFII)','Instrument Ground Instructor (IGI)','FAA multi-engine rating'],
  medical:'',flightReview:''
});
export function normalizeQualifications(raw){
  const certificates=Array.isArray(raw?.certificates)?[...new Set(raw.certificates.map(x=>clean(x,150)).filter(Boolean))]:[];
  if(certificates.length>30)throw new Error('Enter up to 30 certificates or ratings.');
  const medical=clean(raw?.medical,80);
  if(medical&&!['First class','Second class','Third class','BasicMed'].includes(medical))throw new Error('Choose a medical qualification from the list.');
  const flightReview=raw?.flightReview||'';
  if(flightReview&&!validDate(flightReview))throw new Error('Invalid flight review date.');
  return {certificates,medical,flightReview,
    ...(medical&&raw?.publishMedical===true?{publishMedical:true}:{}),
    ...(flightReview&&raw?.publishFlightReview===true?{publishFlightReview:true}:{})};
}
export function normalizeEndorsement(raw){
  if(!raw||typeof raw!=='object'||!idPattern.test(raw.id||''))throw new Error('Invalid endorsement record.');
  if(raw.date&&!validDate(raw.date))throw new Error('Invalid endorsement date.');
  return {id:raw.id,date:raw.date||null,aircraft:clean(raw.aircraft,100),source:clean(raw.source,160),row:Number.isInteger(raw.row)?raw.row:null,remarks:clean(raw.remarks,1000)};
}
export function normalizeAudit(raw){
  return {sourceNote:clean(raw?.sourceNote,2000),draftWarnings:noteList(raw?.draftWarnings),pages:Array.isArray(raw?.audit)?raw.audit.slice(0,100).map(p=>({source:clean(p.source,120),page:Number.isInteger(p.page)?p.page:null,rowCount:Number.isInteger(p.rowCount)?p.rowCount:null,handwrittenPageTotals:pickNumbers(p.handwrittenPageTotals),calculated:pickNumbers(p.calculated),notices:noteList(p.notices)})):[]};
}
function pickNumbers(v){const out={};for(const [k,n] of Object.entries(v||{})){if(/^[A-Za-z]+$/.test(k)&& (n===null||typeof n==='number'&&Number.isFinite(n)))out[k]=n;}return out;}
// Aircraft experience is independent of logged hours and does not imply a rating.
export function aircraftTypeKey(model){
  const value=String(model||'').trim().replace(/\s+/g,' ').toUpperCase();
  const cessna=value.match(/^(?:CESSNA|C)[ -]*(\d{3}[A-Z0-9]*)$/);
  return cessna?'CESSNA '+cessna[1]:value;
}
export function normalizeAircraftType(raw){
  const model=typeof raw?.model==='string'?raw.model.trim().replace(/\s+/g,' '):'';
  if(!model||model.length>80||!/[a-z0-9]/i.test(model)||/[<>]/.test(model))throw new Error('Enter an aircraft make and model (up to 80 characters).');
  return {model};
}
export function listAircraftTypes(flights,manual=[]){
  const byKey=new Map();
  for(const model of [...flights.map(f=>f.aircraftModel),...manual.map(a=>a.model)]){
    if(typeof model==='string'&&model.trim()&&model!=='Unspecified')byKey.set(aircraftTypeKey(model),model.trim());
  }
  return [...byKey.values()].sort((a,b)=>a.localeCompare(b));
}
export function normalizeImport(raw){
  if(!['jerry-logbook-v2','jerry-logbook-draft-v1'].includes(raw?.schema))throw new Error('Select a compatible Jerry logbook JSON import.');
  if(!Array.isArray(raw.entries)||raw.entries.length>75)throw new Error('Import up to 75 flights at a time.');
  const entries=raw.entries.map(normalizeFlight);
  if(new Set(entries.map(x=>x.id)).size!==entries.length)throw new Error('Duplicate ID within import.');
  const endorsements=(Array.isArray(raw.endorsements)?raw.endorsements:[]).map((e,i)=>normalizeEndorsement({...e,id:e.id||'endorsement-'+(i+1)}));
  if(endorsements.length>15||new Set(endorsements.map(x=>x.id)).size!==endorsements.length)throw new Error('Invalid endorsements in import.');
  const aircraftTypes=(Array.isArray(raw.aircraftTypes)?raw.aircraftTypes:[]).map(a=>{if(!idPattern.test(a.id||''))throw new Error('Invalid aircraft type ID.');return {id:a.id,...normalizeAircraftType(a)};});
  if(aircraftTypes.length>100||new Set(aircraftTypes.map(a=>a.id)).size!==aircraftTypes.length||new Set(aircraftTypes.map(a=>aircraftTypeKey(a.model))).size!==aircraftTypes.length)throw new Error('Duplicate or too many aircraft types.');
  return {entries,aircraftTypes,qualifications:raw.qualifications?normalizeQualifications(raw.qualifications):null,carryover:raw.carryover?normalizeCarryover(raw.carryover):null,endorsements,audit:normalizeAudit(raw)};
}
export function totals(entries,carryover=null){
  const out={};
  for(const [key] of allFields){
    const known=entries.filter(x=>typeof x[key]==='number'), subtotal=round(known.reduce((n,x)=>n+x[key],0));
    const baseKey=key==='duration'?'total':key, checkpoint=carryover?.checkpoint;
    const checkpointValue=checkpoint?.[baseKey];
    const base=carryover?.[baseKey];
    const after=typeof checkpointValue==='number'&&validDate(checkpoint.through)?known.filter(f=>{
      const date=f.date||String(f.dateProvisional||'').replace(/\?$/,'');
      return validDate(date)&&date>checkpoint.through;
    }):null;
    const career=after?round(checkpointValue+after.reduce((n,f)=>n+f[key],0)):typeof base==='number'?round(base+subtotal):null;
    out[key]={period:known.length?subtotal:null,reportedRows:known.length,base:typeof base==='number'?base:null,career};

  }
  return out;
}
export function aircraftBreakdown(entries){
  const grouped=new Map();
  for(const f of entries){const model=f.aircraftModel||'Unspecified';if(!grouped.has(model))grouped.set(model,[]);grouped.get(model).push(f);}
  return [...grouped.entries()].map(([model,rows])=>({model,flights:rows.length,hours:totals(rows).duration.period,PIC:totals(rows).PIC.period,instructionGiven:totals(rows).instructionGiven.period})).sort((a,b)=>(b.hours||0)-(a.hours||0));
}
export function csvCell(value){
  let s=value==null?'':String(value);
  // Guard spreadsheet formula injection, including values beginning with whitespace.
  if(typeof value==='string'&&/^[\s]*[=+\-@]/.test(s))s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
}
export function flightsCsv(entries){
  const cols=['id','date','dateProvisional','aircraftModel','aircraftIdentifierRaw','routeRaw',...allFields.map(([k])=>k),'approachDetails','remarksPartial','sourceFile','sourceRow','sourceNotes'];
  return [cols.join(','),...entries.map(f=>cols.map(k=>csvCell(k==='sourceFile'?f.source?.file:k==='sourceRow'?f.source?.row:k==='sourceNotes'?f.sourceNotes?.join(' | '):f[k])).join(','))].join('\r\n');
}
