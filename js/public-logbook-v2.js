import {startReport,fmt,total,el,experienceLabel} from './public-logbook-data-v2.js?v=4';

const stats=[['duration','Total flight time'],['PIC','Pilot in command'],['instructionGiven','Flight instruction given'],['crossCountry','Cross-country']];
startReport(data=>{
 const cards=stats.map(([key,label])=>{
  const card=el('div',null,'pub-stat');
  card.append(el('span',label),el('strong',fmt(total(data,key))),el('small','hours'));
  return card;
 });
 const rows=data.totals.map(t=>{
  const row=el('tr'),heading=el('th',experienceLabel(t));
  heading.scope='row';
  row.append(heading,el('td',fmt(t.career)));
  return row;
 });
 document.getElementById('pub-stats').replaceChildren(...cards);
 document.getElementById('experience-body').replaceChildren(...rows);
});
