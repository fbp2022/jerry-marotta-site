import {loadPublicLogbook,fmt,total,aircraftTypes,qualificationLabels,experienceLabel} from './public-logbook-data-v2.js?v=3';
const $=id=>document.getElementById(id);
const el=(name,content,cls)=>{const n=document.createElement(name);if(content!=null)n.textContent=content;if(cls)n.className=cls;return n;};
const stats=[['duration','Total flight time'],['PIC','Pilot in command'],['instructionGiven','Flight instruction given'],['crossCountry','Cross-country']];
function render(data){
 $('pub-stats').replaceChildren(...stats.map(([k,label])=>{
  const block=el('div',null,'pub-stat');block.append(el('span',label),el('strong',fmt(total(data,k))),el('small','hours'));return block;
 }));
 $('experience-body').replaceChildren(...data.totals.filter(t=>t.career!=null).map(t=>{const row=el('tr');row.append(el('td',experienceLabel(t,data)),el('td',fmt(t.career)));return row;}));
 const types=aircraftTypes(data);
 $('public-aircraft-types').replaceChildren(...types.map(model=>el('li',model)));
 $('aircraft-list-panel').hidden=!types.length;
 const qualifications=qualificationLabels(data);
 $('public-qualifications').replaceChildren(...qualifications.map(name=>el('li',name)));
 $('qualifications-panel').hidden=!qualifications.length;
 $('public-content').hidden=false;
 $('load-status').hidden=true;
}
$('print').onclick=()=>window.print();
loadPublicLogbook().then(render).catch(()=>{$('load-status').textContent='Flight experience is temporarily unavailable. Please refresh the page or contact Jerry.';});
