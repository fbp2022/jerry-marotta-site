import {json,readJson,HttpError} from './util.js';
import {normalizeFlight,normalizeCarryover,normalizeEndorsement,normalizeImport,normalizeAircraftType,aircraftTypeKey,idPattern} from '../../js/logbook-core.js';
const SCHEMA = "CREATE TABLE IF NOT EXISTS logbook_records (kind TEXT NOT NULL CHECK (kind IN ('flight','carryover','endorsement','audit')), id TEXT NOT NULL, payload TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(kind,id))";
const AIRCRAFT_SCHEMA = "CREATE TABLE IF NOT EXISTS logbook_aircraft_types (id TEXT PRIMARY KEY, model TEXT NOT NULL, model_key TEXT NOT NULL UNIQUE, revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)";
const INSERT_AIRCRAFT="INSERT OR IGNORE INTO logbook_aircraft_types (id,model,model_key) VALUES (?,?,?)";
const INSERT='INSERT OR IGNORE INTO logbook_records (kind,id,payload) VALUES (?,?,?)';
function audit(db,email,action,id,summary,onlyIfChanged=false){
  return db.prepare("INSERT INTO audit_log (email,action,entity,entity_id,summary) SELECT ?,?,'logbook',?,?" + (onlyIfChanged?' WHERE changes()=1':'')).bind(email,action,id,summary);
}
function checked(fn){try{return fn();}catch(e){throw new HttpError(400,e.message);}}
export async function routeLogbook(method,id,request,db,email){
  if(method!=='GET'&&request.headers.get('Origin')!==new URL(request.url).origin)throw new HttpError(403,'Cross-origin logbook request blocked');
  // Idempotent initialization supports existing installations before the
  // additive migration is manually applied. This runs only after Access auth.
  await db.prepare(SCHEMA).run();
  await db.prepare(AIRCRAFT_SCHEMA).run();
  if(method==='GET'&&!id){
    const res=await db.prepare('SELECT kind,id,payload,revision,updated_at FROM logbook_records ORDER BY kind,id').all();
    const types=await db.prepare('SELECT id,model,revision,updated_at FROM logbook_aircraft_types ORDER BY model COLLATE NOCASE').all();
    return json({records:[...res.results.map(r=>({kind:r.kind,id:r.id,payload:JSON.parse(r.payload),revision:r.revision,updatedAt:r.updated_at})),...types.results.map(r=>({kind:'aircraft',id:r.id,payload:{model:r.model},revision:r.revision,updatedAt:r.updated_at}))]});
  }
  if(method==='POST'&&id==='import'){
    const body=await readJson(request);
    const parsed=checked(()=>normalizeImport(body));
    const records=[...parsed.entries.map(o=>['flight',o.id,o]),...parsed.endorsements.map(o=>['endorsement',o.id,o]),...(parsed.carryover?[['carryover','career',parsed.carryover]]:[]),['audit','import',parsed.audit]];
    const statements=records.map(([kind,key,payload])=>db.prepare(INSERT).bind(kind,key,JSON.stringify(payload)));
    for(const a of parsed.aircraftTypes)statements.push(db.prepare(INSERT_AIRCRAFT).bind(a.id,a.model,aircraftTypeKey(a.model)));
    const count=statements.length;
    statements.push(audit(db,email,'import',null,'Private logbook import attempted; '+count+' records, existing IDs preserved'));
    const result=await db.batch(statements);
    const inserted=result.slice(0,-1).reduce((n,r)=>n+(r.meta.changes||0),0);
    return json({ok:true,inserted,existing:count-inserted},201);
  }
  if((method==='POST'||method==='PUT'||method==='DELETE')&&!id){

    const body=await readJson(request);const {kind,id:key,payload,expectedRevision}=body;
    if(kind==='aircraft'){
      if(!idPattern.test(key||''))throw new HttpError(400,'Invalid aircraft ID.');
      if(method!=='POST'&&(!Number.isInteger(expectedRevision)||expectedRevision<1))throw new HttpError(400,'Expected revision is required.');
      let statement;
      if(method==='DELETE')statement=db.prepare('DELETE FROM logbook_aircraft_types WHERE id=? AND revision=?').bind(key,expectedRevision);
      else{
        const {model}=checked(()=>normalizeAircraftType(payload)), modelKey=aircraftTypeKey(model);
        statement=method==='POST'?db.prepare(INSERT_AIRCRAFT).bind(key,model,modelKey):
          db.prepare('UPDATE OR IGNORE logbook_aircraft_types SET model=?,model_key=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?').bind(model,modelKey,key,expectedRevision);
      }
      const action=method==='POST'?'create':method==='PUT'?'update':'delete';
      const result=await db.batch([statement,audit(db,email,action,key,'Aircraft type '+action,true)]);
      if(!result[0].meta.changes)throw new HttpError(409,'Aircraft already exists or the record changed. Refresh before trying again.');
      return json({ok:true},method==='POST'?201:200);
    }
    if(method==='DELETE')throw new HttpError(404,'Unknown logbook endpoint');
    if(!idPattern.test(key||'')||!['flight','carryover','endorsement'].includes(kind)||(kind==='carryover'&&key!=='career'))throw new HttpError(400,'Invalid record.');
    const normalized=checked(()=>kind==='flight'?normalizeFlight({...payload,id:key}):kind==='carryover'?normalizeCarryover(payload):normalizeEndorsement({...payload,id:key}));
    if(method==='POST'){
      const result=await db.batch([db.prepare(INSERT).bind(kind,key,JSON.stringify(normalized)),audit(db,email,'create',key,kind+' record created',true)]);
      if(!result[0].meta.changes)throw new HttpError(409,'Record already exists; refresh before editing.');
      return json({ok:true},201);
    }
    if(!Number.isInteger(expectedRevision)||expectedRevision<1)throw new HttpError(400,'Expected revision is required.');
    const result=await db.batch([db.prepare('UPDATE logbook_records SET payload=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE kind=? AND id=? AND revision=?').bind(JSON.stringify(normalized),kind,key,expectedRevision),audit(db,email,'update',key,kind+' record updated',true)]);
    if(!result[0].meta.changes)throw new HttpError(409,'Record changed elsewhere; refresh and review before saving.');
    return json({ok:true});
  }
  throw new HttpError(404,'Unknown logbook endpoint');
}
