// Explicit public projection: no source files, record IDs, full aircraft identifiers,
// student remarks, audit notes, endorsements, or unconfirmed routes leave the admin.
import {HOURS,validDate,totals,aircraftBreakdown,listAircraftTypes} from '../../js/logbook-core.js';
const numeric=(value)=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
const text=(value,max=60)=>typeof value==='string'?value.trim().slice(0,max):'';
const publicDate=f=>{
  if(validDate(f.date))return {date:f.date,dateProvisional:false};
  const candidate=text(f.dateProvisional,40).replace(/\?$/,'');
  return validDate(candidate)?{date:candidate,dateProvisional:true}:{date:null,dateProvisional:true};
};
export function publicLogbook(records){
  const flights=records.filter(r=>r.kind==='flight').map(r=>r.payload);
  const carryover=records.find(r=>r.kind==='carryover')?.payload||null;
  const verified=flights.filter(f=>f.status==='verified').length;
  const rows=flights.map(f=>{
    const out={...publicDate(f),aircraftModel:text(f.aircraftModel)||'Unspecified',status:f.status==='verified'?'verified':'draft_needs_review'};
    for(const [key] of HOURS)out[key]=numeric(f[key]);
    return out;
  }).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  // Explicit number-only carryover; the actual source and reconciliation notes stay private.
  const base=carryover?Object.fromEntries(HOURS.map(([k])=>[k==='duration'?'total':k,numeric(carryover[k==='duration'?'total':k])])):null;
  const calculated=totals(rows,base);
  const review={verified,total:rows.length,carryoverVerified:carryover?.status==='verified',
    provisional:!carryover||carryover.status!=='verified'||verified!==rows.length};
  const discrepancy=base?.airplaneSEL!=null&&base?.airplaneMEL!=null&&base?.total!=null&&base.airplaneSEL+base.airplaneMEL>base.total+.001;
  const dates=rows.map(f=>f.date).filter(Boolean).sort();
  return {version:1,review,coverage:{first:dates[0]||null,last:dates.at(-1)||null,undated:rows.filter(f=>!f.date).length},categoryDiscrepancy:!!discrepancy,
    totals:HOURS.map(([key,label])=>({key,label,carryover:calculated[key].base,detailed:calculated[key].period,career:calculated[key].career,recordedRows:calculated[key].reportedRows})),
    aircraftTypes:listAircraftTypes(rows,records.filter(r=>r.kind==='aircraft').map(r=>r.payload)),aircraft:aircraftBreakdown(rows),flights:rows};
}
