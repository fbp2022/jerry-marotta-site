import {loadPublicLogbook,fmt,total,reviewText,aircraftTypes} from './public-logbook-data-v2.js';
document.querySelector('[data-print]')?.addEventListener('click',()=>window.print());
const fields=[['duration','Total recorded flight'],['instructionGiven','Flight instruction given'],['PIC','Pilot in command'],['crossCountry','Cross-country'],['airplaneMEL','Multi-engine'],['highPerformance','High performance'],['complex','Complex'],['actualInstrument','Actual instrument'],['simulatedInstrument','Simulated instrument'],['night','Night'],['simulatorFTD','Simulator / FTD'],['turbine','Turbine']];
const status=document.querySelector('#resume-hours-status');
if(new URLSearchParams(location.search).get('cms-edit')==='1'){
 status.textContent='Live totals are generated automatically from flight records in the admin logbook.';
}else{
 loadPublicLogbook().then(d=>{
  status.textContent=reviewText(d);
  const group=document.querySelector('#resume-hours');
  for(const [key,label] of fields){
   const cell=document.createElement('div'),n=document.createElement('strong'),l=document.createElement('span'),value=total(d,key);
   n.textContent=value===null?'Not recorded':fmt(value)+' h';l.textContent=label+(key==='airplaneMEL'&&d.categoryDiscrepancy?' (as recorded)':'');cell.append(n,l);group.append(cell);
  }
  group.hidden=false;
  const types=aircraftTypes(d), list=document.querySelector('#resume-aircraft-types');
  list.replaceChildren(...types.map(model=>{const li=document.createElement('li');li.textContent=model;return li;}));
  document.querySelector('#resume-aircraft-section').hidden=!types.length;
 }).catch(()=>{status.textContent='The flight logbook is temporarily unavailable. Please open the full logbook or contact Jerry for current recorded hours.';});
}
