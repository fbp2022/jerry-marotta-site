import {startReport,fmt,total,el} from './public-logbook-data-v2.js?v=4';

const fields=[
 ['duration','Total flight time'],['instructionGiven','Flight instruction given'],
 ['PIC','Pilot in command'],['crossCountry','Cross-country'],
 ['airplaneMEL','Multi-engine'],['highPerformance','High performance'],
 ['complex','Complex'],['actualInstrument','Actual instrument'],
 ['simulatedInstrument','Simulated instrument'],['night','Night'],
 ['turbine','Turbine'],['simulatorFTD','Simulator / FTD (excluded from flight time)']
];

startReport(data=>{
 const cells=[];
 for(const [key,label] of fields){
  const value=total(data,key);
  if(value==null)continue;
  const cell=el('div');
  cell.append(el('strong',fmt(value)+' h'),el('span',label));
  if(key==='simulatorFTD')cell.className='device-time';
  cells.push(cell);
 }
 document.getElementById('resume-hours').replaceChildren(...cells);
});
