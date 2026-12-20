import {loadPublicLogbook,fmt,total,aircraftTypes,qualificationLabels,experienceLabel} from './public-logbook-data-v2.js?v=3';
document.querySelector('[data-print]')?.addEventListener('click',()=>window.print());
const fields=[['duration','Total flight time'],['instructionGiven','Flight instruction given'],['PIC','Pilot in command'],['crossCountry','Cross-country'],['airplaneMEL','Multi-engine'],['highPerformance','High performance'],['complex','Complex'],['actualInstrument','Actual instrument'],['simulatedInstrument','Simulated instrument'],['night','Night'],['simulatorFTD','Simulator / FTD'],['turbine','Turbine']];
const status=document.querySelector('#resume-hours-status');
if(new URLSearchParams(location.search).get('cms-edit')==='1'){
 status.textContent='Flight experience and qualifications are managed in the pilot logbook.';
}else{
 loadPublicLogbook().then(d=>{
  status.hidden=true;
  const group=document.querySelector('#resume-hours');
  for(const [key,label] of fields){
   const value=total(d,key);if(value===null)continue;
   const cell=document.createElement('div'),n=document.createElement('strong'),l=document.createElement('span');
   n.textContent=fmt(value)+' h';l.textContent=label;cell.append(n,l);group.append(cell);
  }
  group.hidden=false;
  const qualifications=qualificationLabels(d);
  const q=document.querySelector('#resume-qualifications');
  q.replaceChildren(...qualifications.map(name=>{const li=document.createElement('li'),strong=document.createElement('strong');strong.textContent=name;li.append(strong);return li;}));
  const types=aircraftTypes(d), list=document.querySelector('#resume-aircraft-types');
  list.replaceChildren(...types.map(model=>{const li=document.createElement('li');li.textContent=model;return li;}));
  document.querySelector('#resume-aircraft-section').hidden=!types.length;
 }).catch(()=>{status.textContent='Flight experience is temporarily unavailable. Please refresh the page or contact Jerry.';});
}
