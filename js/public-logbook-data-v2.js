const origin=/^(?:[a-z0-9-]+\.)?jerry-marotta-aviation\.pages\.dev$/.test(location.hostname)?'':'https://jerry-marotta-aviation.pages.dev';
let pending;
export async function loadPublicLogbook(){
 if(!pending)pending=fetch(origin+'/api/logbook',{headers:{Accept:'application/json'},credentials:'omit',cache:'no-store'}).then(async response=>{
   if(!response.ok)throw new Error('Flight experience is temporarily unavailable.');
   const data=await response.json();
   if(data.version!==1||!Array.isArray(data.totals)||!Array.isArray(data.flights))throw new Error('Flight experience is temporarily unavailable.');
   return data;
 });
 return pending;
}
export const fmt=n=>typeof n==='number'?n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}):'—';
export function total(data,key){return data.totals.find(t=>t.key===key)?.career??null;}
export function dateText(date){
 if(!date)return 'Date not recorded';
 return new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
}
// A concise date and accuracy label replaces the lengthy public audit narrative.
export function reviewText(data){
 const dated=data.coverage.last?'Individual entries through '+dateText(data.coverage.last):'Recorded flight experience';
 return dated+(data.review.provisional?' · Pending reconciliation':' · Reviewed records');
}

// Compatibility while the public API and frontend deployments roll out.
export function aircraftTypes(data){
 return Array.isArray(data.aircraftTypes)?data.aircraftTypes:[...new Set(data.flights.map(f=>f.aircraftModel).filter(v=>v&&v!=='Unspecified'))].sort((a,b)=>a.localeCompare(b));
}
