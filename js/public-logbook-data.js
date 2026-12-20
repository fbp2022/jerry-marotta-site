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
export function reviewText(data){
 if(!data.review.provisional)return 'Records marked reviewed. Historical coverage and individual qualifications should be confirmed with Jerry.';
 return 'Preliminary totals from the recorded paper-logbook migration. '+data.review.verified+' of '+data.review.total+' detailed flights have been reviewed. '+(data.categoryDiscrepancy?'Historical single- and multi-engine totals do not reconcile with the original total; aircraft-category hours are shown as written. ':'')+'These figures are not a certified or complete current career statement.';
}
