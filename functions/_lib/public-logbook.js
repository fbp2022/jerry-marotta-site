// Employer-facing summary only. Never return the underlying flight records.
import {HOURS,totals,listAircraftTypes,DEFAULT_QUALIFICATIONS,normalizeQualifications,validDate} from '../../js/logbook-core.js';
import {effectiveCarryover,LATEST_CHECKPOINT} from './career-checkpoint.js';

function reportingMonth(flights,checkpoint){
 let through=checkpoint?.through;
 if(!validDate(through))return null;
 for(const f of flights){
  const date=f.date||String(f.dateProvisional||'').replace(/\?$/,'');
  if(f.duration>0&&validDate(date)&&date>through)through=date;
 }
 return through.slice(0,7);
}

export function publicLogbook(records){
 const flights=records.filter(r=>r.kind==='flight').map(r=>r.payload);
 const carryover=effectiveCarryover(records.find(r=>r.kind==='carryover')?.payload||null);
 const checkpoint=carryover?.checkpoint;
 const calculated=totals(flights,carryover);
 const sel=calculated.airplaneSEL.career,mel=calculated.airplaneMEL.career;
 const duration=calculated.duration.career;
 const categoryDiscrepancy=sel!=null&&mel!=null&&duration!=null&&sel+mel>duration+.001;
 // The historical simulated-instrument rows disagree with the paper subtotals.
 // Resume publication when a reconciled value is entered in the dated checkpoint.
 const unresolvedInstrument=checkpoint?.through===LATEST_CHECKPOINT.through
  &&checkpoint.total===LATEST_CHECKPOINT.total&&checkpoint.simulatedInstrument==null
  &&carryover.simulatedInstrument===1141.9;
 const summary=HOURS.map(([key,label])=>{
  const value=calculated[key].career;
  const withheld=(key==='airplaneSEL'&&categoryDiscrepancy)||(key==='simulatedInstrument'&&unresolvedInstrument);
  return {key,label,career:!withheld&&Number.isFinite(value)&&value>=0?value:null};
 });
 const profile=normalizeQualifications(records.find(r=>r.kind==='qualifications')?.payload||DEFAULT_QUALIFICATIONS);
 const qualifications={
  // The precise model in this legacy training entry still needs confirmation.
  certificates:profile.certificates.map(name=>name==='Aerobatic flight training (Citabria)'?'Aerobatic flight training':name),
  medical:profile.publishMedical?profile.medical:'',
  flightReview:profile.publishFlightReview?profile.flightReview:''
 };
 const aircraftTypes=listAircraftTypes(flights,records.filter(r=>r.kind==='aircraft').map(r=>r.payload));
 return {version:2,asOfMonth:reportingMonth(flights,checkpoint),categoryDiscrepancy,totals:summary,
  aircraftTypes:aircraftTypes.filter(name=>name!=='Citabria (tailwheel)'),qualifications};
}
