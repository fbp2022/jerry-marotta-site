const origin=/^(?:[a-z0-9-]+\.)?jerry-marotta-aviation\.pages\.dev$/.test(location.hostname)?'':'https://jerry-marotta-aviation.pages.dev';
let pending;
export async function loadPublicLogbook(){
 if(!pending)pending=fetch(origin+'/api/logbook',{headers:{Accept:'application/json'},credentials:'omit',cache:'no-store'}).then(async response=>{
  if(!response.ok)throw new Error('Flight experience is temporarily unavailable.');
  const data=await response.json();
  if(![1,2].includes(data.version)||!Array.isArray(data.totals)||!Array.isArray(data.aircraftTypes))throw new Error('Flight experience is temporarily unavailable.');
  return data;
 });
 return pending;
}
export const fmt=n=>typeof n==='number'?n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}):'—';
export const total=(data,key)=>data.totals.find(t=>t.key===key)?.career??null;
export const aircraftTypes=data=>data.aircraftTypes||[];
export const defaultQualifications={certificates:['FAA Gold Seal Certified Flight Instructor (CFI)','Certified Flight Instructor – Instrument (CFII)','Instrument Ground Instructor (IGI)','FAA multi-engine rating'],medical:'',flightReview:''};
export function qualificationLabels(data){
 const q=data.qualifications||defaultQualifications, items=[...q.certificates];
 if(q.medical)items.push('Medical qualification: '+q.medical);
 if(q.flightReview)items.push('Last documented flight review: '+new Date(q.flightReview+'T12:00:00Z').toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}));
 return items;
}
export function experienceLabel(t,data){
 if(t.key==='airplaneSEL')return 'Single-engine airplane'+(data.categoryDiscrepancy?' (as logged)':'');
 if(t.key==='airplaneMEL')return 'Multi-engine airplane';
 return t.label;
}
