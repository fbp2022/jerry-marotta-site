// The HTML includes a complete, dated snapshot for offline and print use.
const host=location.hostname;
const origin=/^(?:[a-z0-9-]+\.)?jerry-marotta-aviation\.pages\.dev$/.test(host)?'':'https://jerry-marotta-aviation.pages.dev';
const required=['duration','PIC','instructionGiven','crossCountry'];
export const fmt=n=>n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});
export const total=(data,key)=>data.totals.find(t=>t.key===key)?.career??null;
export const el=(tag,text,cls)=>{
 const node=document.createElement(tag);
 if(text!=null)node.textContent=text;
 if(cls)node.className=cls;
 return node;
};
export function experienceLabel(t){
 if(t.key==='airplaneSEL')return 'Single-engine airplane';
 if(t.key==='airplaneMEL')return 'Multi-engine airplane';
 if(t.key==='simulatorFTD')return 'Simulator / FTD (excluded from flight time)';
 return t.label;
}
export function publicSummary(data){
 // Use the snapshot during a rolling deployment of the older API.
 if(data?.version!==2||!Object.hasOwn(data,'asOfMonth')||!Array.isArray(data.totals)
  ||!Array.isArray(data.aircraftTypes)||!Array.isArray(data.qualifications?.certificates)
  ||!data.totals.every(t=>typeof t?.key==='string'&&typeof t.label==='string'&&(t.career===null||Number.isFinite(t.career)&&t.career>=0))
  ||!required.every(k=>total(data,k)!=null))throw new Error('Incomplete flight report');
 const totals=data.totals.filter(t=>t.career!=null&&!(data.categoryDiscrepancy&&t.key==='airplaneSEL'));
 const q=data.qualifications,qualifications=[],training=[];
 for(const item of q.certificates){
  if(/aerobatic|tailwheel/i.test(item))training.push(item);
  else qualifications.push(item);
 }
 if(q.medical)qualifications.push('Medical class · '+q.medical);
 if(q.flightReview)qualifications.push('Last documented flight review · '+new Date(q.flightReview+'T12:00:00Z').toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}));
 const date=data.asOfMonth;
 const caption=/^\d{4}-(0[1-9]|1[0-2])$/.test(date)
  ?'Recorded through '+new Date(date+'-01T00:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})
  :'Recorded career totals';
 return {totals,qualifications,training,aircraftTypes:data.aircraftTypes,caption};
}
function list(id,items){
 const target=document.getElementById(id);
 const nodes=items.map(item=>el('li',item));
 target.replaceChildren(...nodes);
 target.closest('section').hidden=!nodes.length;
}
export async function startReport(render){
 const button=document.querySelector('[data-print]');
 const status=document.querySelector('[data-report-date]');
 if(new URLSearchParams(location.search).get('cms-edit')==='1')return;
 button.addEventListener('click',()=>window.print());
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),8000);
 try{
  const response=await fetch(origin+'/api/logbook',{headers:{Accept:'application/json'},credentials:'omit',cache:'no-store',signal:controller.signal});
  if(!response.ok)throw new Error('Report unavailable');
  const data=publicSummary(await response.json());
  render(data);
  list('report-certificates',data.qualifications);
  list('report-training',data.training);
  list('report-aircraft',data.aircraftTypes);
  status.textContent=data.caption;
 }catch{
  // The initial markup already contains the last published snapshot.
  status.textContent='Saved report · Recorded through July 2025';
 }finally{
  clearTimeout(timer);
  button.disabled=false;
 }
}
