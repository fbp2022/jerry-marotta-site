import {loadPublicLogbook,fmt,total,dateText,reviewText} from './public-logbook-data.js';
const $=id=>document.getElementById(id);
const el=(name,content,cls)=>{const n=document.createElement(name);if(content!=null)n.textContent=content;if(cls)n.className=cls;return n;};
const stats=[['duration','Recorded total'],['PIC','Pilot in command'],['instructionGiven','Flight instruction given'],['crossCountry','Cross-country']];
let data=null,filtered=[],page=0;
const pageSize=20;
function row(v){const r=el('tr');for(const item of v){const c=el('td',null);c.append(item instanceof Node?item:document.createTextNode(String(item??'—')));r.append(c);}return r;}
function drawRows(){
 const query=$('search').value.trim().toLowerCase(),model=$('aircraft-filter').value,review=$('review-filter').value;
 filtered=data.flights.filter(f=>(!query||[f.date,f.aircraftModel].join(' ').toLowerCase().includes(query))&&(!model||f.aircraftModel===model)&&(!review||f.status===review));
 const pages=Math.max(1,Math.ceil(filtered.length/pageSize));page=Math.min(page,pages-1);
 const body=$('public-flights').tBodies[0];
 body.replaceChildren(...filtered.slice(page*pageSize,(page+1)*pageSize).map(f=>row([f.date?dateText(f.date)+(f.dateProvisional?' (approx.)':''):'Unconfirmed',f.aircraftModel,fmt(f.duration),fmt(f.PIC),fmt(f.crossCountry),fmt(f.instructionGiven),fmt(f.actualInstrument),fmt(f.simulatedInstrument),el('span',f.status==='verified'?'Reviewed':'Preliminary',f.status==='verified'?'lb-status good':'lb-status')])));
 if(!filtered.length){const empty=row(['No flights match these filters.']);empty.firstChild.colSpan=9;body.append(empty);}
 const sum=filtered.reduce((a,f)=>a+(f.duration??0),0);
 $('results').textContent=filtered.length+' flights · '+fmt(sum)+' hours'+(filtered.length?' · Page '+(page+1)+' of '+pages:'');
 $('previous').disabled=page===0;$('next').disabled=page>=pages-1;
}
function render(){
 $('pub-stats').replaceChildren(...stats.map(([k,label])=>{
 const block=el('div',null,'pub-stat');block.append(el('span',label),el('strong',fmt(total(data,k))),el('small','hours'));return block;}));
 $('review-note').textContent=reviewText(data);
 $('coverage').textContent=data.coverage.first?'Individual entries: '+dateText(data.coverage.first)+' – '+dateText(data.coverage.last)+'. Historical carryover is recorded separately.':'No dated individual flights yet.';
 $('flight-count').textContent=data.review.total+' logged flights';
 $('experience-body').replaceChildren(...data.totals.map(t=>row([t.label,fmt(t.carryover),fmt(t.detailed),fmt(t.career)])));
 $('aircraft-list').replaceChildren(...data.aircraft.map(a=>{
   const block=el('div',null,'pub-aircraft'),top=el('div',null,'pub-aircraft-top'),meter=el('div',null,'pub-meter'),bar=el('div');
   top.append(el('strong',a.model),el('strong',fmt(a.hours)+' h'));meter.append(bar);bar.style.width=Math.max(0,Math.min(100,100*a.hours/Math.max(...data.aircraft.map(x=>x.hours||0),1)))+'%';
   block.append(top,meter,el('small',a.flights+' flights · PIC '+fmt(a.PIC)+' h · CFI '+fmt(a.instructionGiven)+' h'));return block;
 }));
 if(!data.aircraft.length)$('aircraft-list').append(el('p','No detailed aircraft records yet.'));
 $('aircraft-filter').replaceChildren(new Option('All aircraft',''),...data.aircraft.map(a=>new Option(a.model,a.model)));
 $('public-content').hidden=false;$('load-status').hidden=true;
 drawRows();
}
$('print').onclick=()=>window.print();
for(const id of ['search','aircraft-filter','review-filter'])$(id).addEventListener('input',()=>{page=0;drawRows();});
$('previous').onclick=()=>{page--;drawRows();};$('next').onclick=()=>{page++;drawRows();};
loadPublicLogbook().then(d=>{data=d;render();}).catch(()=>{$('load-status').textContent='Flight experience is temporarily unavailable. Please refresh the page or contact Jerry.';});
