// Employer-facing summary. Individual flight records, dates, routes, identifiers,
// sources, endorsements and audit history are never returned by the public API.
import {HOURS,totals,listAircraftTypes,DEFAULT_QUALIFICATIONS,normalizeQualifications} from '../../js/logbook-core.js';
import {effectiveCarryover} from './career-checkpoint.js';
const numeric=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
export function publicLogbook(records){
 const flights=records.filter(r=>r.kind==='flight').map(r=>r.payload);
 const carryover=effectiveCarryover(records.find(r=>r.kind==='carryover')?.payload||null);
 const calculated=totals(flights,carryover);
 const qualifications=normalizeQualifications(records.find(r=>r.kind==='qualifications')?.payload||DEFAULT_QUALIFICATIONS);
 const categoryDiscrepancy=calculated.airplaneSEL.career!=null&&calculated.airplaneMEL.career!=null&&calculated.duration.career!=null&&calculated.airplaneSEL.career+calculated.airplaneMEL.career>calculated.duration.career+.001;
 return {version:2,categoryDiscrepancy,totals:HOURS.map(([key,label])=>({key,label,career:numeric(calculated[key].career)})),aircraftTypes:listAircraftTypes(flights,records.filter(r=>r.kind==='aircraft').map(r=>r.payload)),qualifications};
}
