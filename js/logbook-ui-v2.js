import {HOURS,COUNTS,totals,aircraftBreakdown,flightsCsv,normalizeImport,normalizeFlight,normalizeCarryover,normalizeAircraftType,aircraftTypeKey,listAircraftTypes} from './logbook-core-v2.js';
const $=id=>document.getElementById(id);
const secure=/^(?:[a-z0-9-]+\.)?jerry-marotta-aviation\.pages\.dev$/.test(location.hostname);
const edit=new URLSearchParams(location.search).get('mode')==='edit';
if(!secure)location.replace('https://jerry-marotta-aviation.pages.dev/admin/logbook/?mode='+(edit?'edit':'view'));
else init();
function init(){
const fields=[...HOURS,...COUNTS], fmt=n=>typeof n==='number'?n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}):'—';
let records=[],rows=[],selected=[],carry=null,endorsements=[],audit=null,active=null,dirty=false,busy=false;
const el=(t,txt,cls)=>{let n=document.createElement(t);if(txt!==undefined&&txt!==null)n.textContent=txt;if(cls)n.className=cls;return n;};
const btn=(txt,fn,cls='btn')=>{const b=el('button',txt,cls);b.type='button';b.onclick=fn;return b;};
const link=(txt,url,cls='btn')=>{const a=el('a',txt,cls);a.href=url;return a;};
const set=(node,...children)=>node.replaceChildren(...children);
function message(s='',error=false){$('message').textContent=s;$('message').classList.toggle('error',error);}
async function api(method='GET',path='',body){
 const opt={method,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}};
 if(body!==undefined){opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(body);}
 const response=await fetch('/api/admin/logbook'+path,opt);
 if(!(response.headers.get('content-type')||'').includes('json'))throw new Error('Secure sign-in required. Reload to sign in again.');
 const json=await response.json();if(!response.ok)throw new Error(json.error||'Request failed.');return json;
}
function table(headers,items,nums=[]){
 const t=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');
 headers.forEach((h,i)=>tr.append(el('th',h,nums.includes(i)?'num':null)));head.append(tr);t.append(head);
 for(const item of items){const r=el('tr');item.forEach((cell,i)=>{const td=el('td',null,nums.includes(i)?'num':null);td.append(cell instanceof Node?cell:document.createTextNode(String(cell??'—')));r.append(td);});body.append(r);}
 t.append(body);return t;
}
function badge(status){return el('span',status==='verified'?'Verified':'Needs review',status==='verified'?'lb-status good':'lb-status');}
function stat(label,value,note){const c=el('div',null,'lb-stat');c.append(el('span',label),el('strong',value),el('small',note));return c;}
function render(){
 rows=records.filter(r=>r.kind==='flight').sort((a,b)=>(a.payload.date||a.payload.dateProvisional||'').localeCompare(b.payload.date||b.payload.dateProvisional||'')||a.id.localeCompare(b.id));
 carry=records.find(r=>r.kind==='carryover')||null;endorsements=records.filter(r=>r.kind==='endorsement');
 audit=records.find(r=>r.kind==='audit')?.payload||null;
 const flights=rows.map(x=>x.payload), t=totals(flights,carry?.payload),verified=rows.filter(x=>x.payload.status==='verified').length;
 const cards=el('div',null,'lb-cards');
 cards.append(stat('Career total (recorded)',fmt(t.duration.career),carry?.payload.status==='verified'&&verified===rows.length?'Based on verified records':'Provisional, carryover + rows'),
 stat('Detailed flight time',fmt(t.duration.period),rows.length+' individual flights'),
 stat('Flight instruction given',fmt(t.instructionGiven.career),'Career total where documented'),
 stat('Records reviewed',verified+' / '+rows.length,(rows.length-verified)+' flight records need review'));
 const warn=el('div',null,'lb-review');warn.append(el('strong',rows.length||carry?'Flight record status':'No flight records yet'),el('div',rows.length||carry?'Career figures are provisional until historical carryover and all contributing records are verified. Missing categories and aircraft-type history are not treated as zero. Do not use preliminary hours as a certified employment or currency statement.':'Use Manage logbook to enter carryover experience and import the photographed flights.'));
 set($('summary'),cards,warn);
 const breakdown=HOURS.map(([k,label])=>[label,fmt(t[k].base),fmt(t[k].period),fmt(t[k].career)]);
 set($('experience'),table(['Category','Carryover','Detailed','Career*'],breakdown,[1,2,3]));
 const ac=aircraftBreakdown(flights);
 const prior=$('filter-aircraft').value;set($('filter-aircraft'),new Option('All aircraft',''),...ac.map(a=>new Option(a.model,a.model)));$('filter-aircraft').value=ac.some(a=>a.model===prior)?prior:'';
 renderAircraftTypes(flights);renderFlights();renderEndorsements();renderAudit();
}
function renderAircraftTypes(flights){
 const manual=records.filter(r=>r.kind==='aircraft'), byKey=new Map(manual.map(r=>[aircraftTypeKey(r.payload.model),r]));
 const types=listAircraftTypes(flights,manual.map(r=>r.payload));
 $('new-aircraft').hidden=!edit;
 const list=el('ul',null,'lb-aircraft-list');
 for(const model of types){
  const item=el('li'),name=el('strong',model),entry=byKey.get(aircraftTypeKey(model));
  item.append(name);
  if(edit){
   const actions=el('div',null,'lb-aircraft-actions');
   if(entry)actions.append(btn('Edit',()=>openRecord(entry)),btn('Remove',async()=>{
    if(!confirm('Remove '+model+' from the manually entered aircraft list? Aircraft mentioned in a flight record will still appear.'))return;
    try{await api('DELETE','',{kind:'aircraft',id:entry.id,expectedRevision:entry.revision});await refresh();message('Aircraft type removed.');}catch(e){message(e.message,true);}
   }));
   else actions.append(btn('Set display name',()=>openRecord({kind:'aircraft',id:newId('aircraft'),payload:{model},revision:null})));
   item.append(actions);
  }
  list.append(item);
 }
 set($('aircraft-types'),types.length?list:el('p','No aircraft types recorded yet.','muted'));
}
function renderFlights(){
 const q=$('filter-search').value.trim().toLowerCase(),a=$('filter-aircraft').value,s=$('filter-status').value,start=$('filter-start').value,end=$('filter-end').value;
 selected=rows.filter(r=>{const f=r.payload,d=f.date||'';return (!q||[f.aircraftModel,f.aircraftIdentifierRaw,f.routeRaw,f.remarksPartial,f.source?.file,f.dateProvisional,f.date].join(' ').toLowerCase().includes(q))&&(!a||f.aircraftModel===a)&&(!s||f.status===s)&&(!start||d&&d>=start)&&(!end||d&&d<=end);});
 $('filtered-summary').textContent=selected.length+' displayed flights · '+fmt(totals(selected.map(r=>r.payload)).duration.period)+' hours'+(start||end?' · Records without a confirmed date are excluded from date filtering.':'');
 const body=$('flight-table').tBodies[0];set(body,...selected.map(r=>{const f=r.payload,tr=el('tr');const vals=[f.date||f.dateProvisional||'Unknown',f.aircraftModel+(f.aircraftIdentifierRaw?' · '+f.aircraftIdentifierRaw:''),f.routeRaw||'—',fmt(f.duration),fmt(f.PIC),fmt(f.instructionGiven),fmt(f.simulatedInstrument),badge(f.status),btn(edit?'Edit':'Details',()=>openRecord(r),'btn')];vals.forEach((x,i)=>{const td=el('td',null,i===2?'route':i>=3&&i<=6?'num':null);td.append(x instanceof Node?x:document.createTextNode(x));tr.append(td);});return tr;}));
 if(!selected.length){const r=el('tr'),td=el('td','No entries match these filters.','muted');td.colSpan=9;r.append(td);body.append(r);}
 $('export-csv').disabled=!selected.length;
}
function renderEndorsements(){
 const list=endorsements.slice().sort((a,b)=>String(a.payload.date).localeCompare(String(b.payload.date)));
 set($('endorsements'),list.length?table(['Date','Aircraft','Source','Status','Record'],list.map(r=>[r.payload.date||'Unknown',r.payload.aircraft||'Unknown',r.payload.source||'—',r.payload.status,btn(edit?'Edit':'Details',()=>openRecord(r))])):el('p','No endorsements recorded.','muted'));
}
function renderAudit(){
 const a=$('audit'),parts=[];
 if(carry){parts.push(el('h3','Historical carryover'),el('p',carry.payload.source||'No source recorded.','muted'));for(const n of carry.payload.notes||[])parts.push(el('p',n,'lb-flag'));}
 if(audit){if(audit.sourceNote)parts.push(el('p',audit.sourceNote));if(audit.pages?.length){parts.push(table(['Source','Rows','Written flight hours','Row sum','Difference'],audit.pages.map(p=>[p.source,p.rowCount,fmt(p.handwrittenPageTotals?.total),fmt(p.calculated?.duration),typeof p.handwrittenPageTotals?.total==='number'&&typeof p.calculated?.duration==='number'?fmt(Math.round((p.calculated.duration-p.handwrittenPageTotals.total)*10)/10):'Not recorded']),[1,2,3,4]));}for(const n of audit.draftWarnings||[])parts.push(el('p',n,'lb-flag'));}
 set(a,...(parts.length?parts:[el('p','Source reconciliation will appear when a draft is imported.','muted')]));
}
function newId(prefix){return prefix+'-'+crypto.randomUUID();}
function field(parent,key,label,value,type='text',opts=null){
 const wrap=el('label',null,'lb-field');wrap.append(el('span',label));const i=el(opts?'select':type==='textarea'?'textarea':'input');i.name=key;
 if(opts){opts.forEach(([v,l])=>i.append(new Option(l,v)));i.value=value??opts[0][0];}
 else{if(type!=='textarea')i.type=type;i.value=value??'';if(type==='number'){i.min='0';i.step=COUNTS.some(([k])=>k===key)?'1':'0.1';}}
 if(!edit){if(opts)i.disabled=true;else i.readOnly=true;}wrap.append(i);parent.append(wrap);return i;
}
function openRecord(r,kind='flight'){
 active=r||{kind,id:kind==='carryover'?'career':newId(kind),payload:{status:kind==='carryover'?'as_written_unreconciled':kind==='flight'?'draft_needs_review':'needs_review'},revision:null};
 const o=active.payload,k=active.kind,g=el('div',null,'lb-form-grid');
 $('dialog-title').textContent=k==='flight'?'Flight record':k==='carryover'?'Historical career carryover':k==='aircraft'?'Aircraft type':'Endorsement record';
 if(k==='flight'){
  field(g,'date','Confirmed date',o.date,'date');field(g,'dateProvisional','Source / provisional date',o.dateProvisional);field(g,'aircraftModel','Aircraft make / model',o.aircraftModel);
  field(g,'aircraftIdentifierRaw','Aircraft identifier',o.aircraftIdentifierRaw);field(g,'routeRaw','Route as logged',o.routeRaw);field(g,'status','Review status',o.status,'text',[['draft_needs_review','Needs review'],['verified','Verified']]);
  const hd=el('h3','Flight experience');g.append(hd);fields.forEach(([key,label])=>field(g,key,label,o[key],'number'));
  field(g,'approachDetails','Approach details',o.approachDetails,'textarea');field(g,'remarksPartial','Remarks',o.remarksPartial,'textarea');field(g,'sourceFile','Source image file',o.source?.file);field(g,'sourceRow','Source row',o.source?.row,'number');field(g,'reviewFlags','Open review flags (one per line; clear only after review)',o.reviewFlags?.join('\n'),'textarea');
 }else if(k==='aircraft'){
  const input=field(g,'model','Aircraft make / model',o.model);
  input.required=true;input.maxLength=80;input.placeholder='e.g. Cessna 172';
  const help=el('p','Only the aircraft name is saved. No flight hours are required.','muted');help.style.gridColumn='1 / -1';g.append(help);
 }else if(k==='carryover'){
  field(g,'status','Review status',o.status,'text',[['as_written_unreconciled','As written / unreconciled'],['verified','Verified']]);field(g,'source','Carryover source',o.source);
  fields.forEach(([key,label])=>field(g,key==='duration'?'total':key,label,o[key==='duration'?'total':key],'number'));
  field(g,'notes','Reconciliation notes (one per line)',o.notes?.join('\n'),'textarea');
 }else{
  field(g,'date','Date',o.date,'date');field(g,'aircraft','Aircraft',o.aircraft);field(g,'status','Status',o.status);field(g,'source','Source image file',o.source);field(g,'row','Source row',o.row,'number');field(g,'remarks','Remarks',o.remarks,'textarea');
 }
 set($('record-fields'),g);$('record-error').textContent='';$('save-record').hidden=!edit;dirty=false;$('record-dialog').showModal();$('record-fields').scrollTop=0;
}
function formValue(name){const f=$('record-form').elements.namedItem(name);return f?.value??'';}
function numeric(name){const v=formValue(name);return v===''?null:Number(v);}
function makePayload(){
 const k=active.kind,p={...active.payload};
 if(k==='aircraft')return normalizeAircraftType({model:formValue('model')});
 if(k==='flight'){
  Object.assign(p,{id:active.id,date:formValue('date')||null,dateProvisional:formValue('dateProvisional'),aircraftModel:formValue('aircraftModel'),aircraftIdentifierRaw:formValue('aircraftIdentifierRaw'),routeRaw:formValue('routeRaw'),status:formValue('status'),approachDetails:formValue('approachDetails'),remarksPartial:formValue('remarksPartial'),source:{file:formValue('sourceFile'),row:numeric('sourceRow')},reviewFlags:formValue('reviewFlags').split('\n').filter(x=>x.trim())});
  fields.forEach(([key])=>p[key]=numeric(key));return normalizeFlight(p);
 }else if(k==='carryover'){
  Object.assign(p,{status:formValue('status'),source:formValue('source'),notes:formValue('notes').split('\n').filter(x=>x.trim())});fields.forEach(([key])=>{const n=key==='duration'?'total':key;p[n]=numeric(n);});return normalizeCarryover(p);
 }
 return {...p,id:active.id,date:formValue('date')||null,aircraft:formValue('aircraft'),status:formValue('status'),source:formValue('source'),row:numeric('row'),remarks:formValue('remarks')};
}
async function refresh(){const d=await api();records=d.records;render();$('protected-content').hidden=false;message();}
function close(){if(busy)return;if(!dirty||confirm('Discard unsaved changes?')){$('record-dialog').close();dirty=false;}}
$('record-dialog').addEventListener('cancel',e=>{e.preventDefault();close();});$('close-dialog').onclick=close;$('cancel-record').onclick=close;
$('record-form').addEventListener('input',()=>{if(edit)dirty=true;});
$('record-form').onsubmit=async e=>{
 e.preventDefault();if(!edit||busy)return;busy=true;$('save-record').disabled=true;$('record-error').textContent='';
 try{const data=makePayload();await api(active.revision?'PUT':'POST','',{kind:active.kind,id:active.id,payload:data,expectedRevision:active.revision});dirty=false;$('record-dialog').close();await refresh();message('Record saved.');}catch(err){$('record-error').textContent=err.message;message(err.message,true);}finally{busy=false;$('save-record').disabled=false;}
};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('export-csv').onclick=()=>download('Jerry_Marotta_Flight_Records.csv',flightsCsv(selected.map(r=>r.payload)),'text/csv;charset=utf-8');
$('backup-json').onclick=()=>download('Jerry_Marotta_Logbook_Backup.json',JSON.stringify({schema:'jerry-logbook-draft-v1',entries:rows.map(r=>r.payload),carryover:carry?.payload||null,endorsements:endorsements.map(r=>r.payload),aircraftTypes:records.filter(r=>r.kind==='aircraft').map(r=>({id:r.id,...r.payload})),sourceNote:audit?.sourceNote||'',audit:audit?.pages||[],draftWarnings:audit?.draftWarnings||[]},null,2),'application/json');
for(const id of ['filter-search','filter-aircraft','filter-status','filter-start','filter-end'])$(id).addEventListener('input',renderFlights);
$('clear-filters').onclick=()=>{for(const id of ['filter-search','filter-aircraft','filter-status','filter-start','filter-end'])$(id).value='';renderFlights();};
$('new-aircraft').onclick=()=>openRecord(null,'aircraft');$('new-flight').onclick=()=>openRecord(null,'flight');$('carryover-edit').onclick=()=>openRecord(carry,'carryover');$('new-endorsement').onclick=()=>openRecord(null,'endorsement');
function previewImport(raw){
 const box=$('import-preview');box.hidden=false;
 try{const p=normalizeImport(raw);
 const details=el('p',p.entries.length+' flights · '+fmt(totals(p.entries).duration.period)+' hours · '+p.endorsements.length+' endorsements · '+p.aircraftTypes.length+' aircraft types. Existing IDs will not be overwritten.');
 const go=btn('Import as draft',async()=>{go.disabled=true;try{const result=await api('POST','/import',raw);box.hidden=true;$('import-file').value='';$('import-text').value='';await refresh();message('Import complete: '+result.inserted+' new records, '+result.existing+' existing records preserved.');}catch(e){message(e.message,true);go.disabled=false;}},'btn primary');
 set(box,details,go,btn('Cancel',()=>{box.hidden=true;$('import-file').value='';}));}catch(e){set(box,el('p',e.message,'lb-error'));$('import-file').value='';}
}
function parseDraft(text){try{if(text.length>512000)throw new Error('Import exceeds 512 KB.');previewImport(JSON.parse(text));}catch(e){$('import-preview').hidden=false;set($('import-preview'),el('p',e.message,'lb-error'));}}
$('import-file').onchange=async()=>{const file=$('import-file').files[0];if(!edit||!file)return;try{if(file.size>512000)throw new Error('Import exceeds 512 KB.');parseDraft(await file.text());}catch(e){message(e.message,true);}};
$('preview-text').onclick=()=>{if(edit)parseDraft($('import-text').value);};
$('management').hidden=!edit;$('lb-title').textContent=edit?'Manage digital logbook':'Digital flight logbook';$(edit?'edit-link':'view-link').setAttribute('aria-current','page');
set($('top-actions'),link(edit?'View experience report':'Manage logbook','?mode='+(edit?'view':'edit')),btn('Print experience report',()=>window.print(),'btn primary'));
refresh().catch(e=>message(e.message,true));
}
