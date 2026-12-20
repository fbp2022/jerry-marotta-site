// Public read-only flight experience; all writes remain under /api/admin/logbook.
import {json,publicCors} from '../_lib/util.js';
import {publicLogbook} from '../_lib/public-logbook.js';
export function onRequestOptions({request}){
 return new Response(null,{status:204,headers:publicCors(request)});
}
export async function onRequestGet({request,env}){
 const headers={...publicCors(request),'cache-control':'no-store'};
 if(!env.DB)return json({error:'Flight experience is temporarily unavailable.'},503,headers);
 try{
  const result=await env.DB.prepare("SELECT kind,payload FROM logbook_records WHERE kind IN ('flight','carryover')").all();
  const rows=result.results.map(r=>({kind:r.kind,payload:JSON.parse(r.payload)}));
  // A new deployment can serve existing records before the first authenticated admin access creates the registry.
  const tables=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('logbook_aircraft_types','logbook_qualifications')").all();
  if(tables.results.some(t=>t.name==='logbook_aircraft_types')){
   const types=await env.DB.prepare('SELECT model FROM logbook_aircraft_types ORDER BY model COLLATE NOCASE').all();
   rows.push(...types.results.map(r=>({kind:'aircraft',payload:{model:r.model}})));
  }
  if(tables.results.some(t=>t.name==='logbook_qualifications')){
   const profile=await env.DB.prepare("SELECT payload FROM logbook_qualifications WHERE id='pilot'").all();
   if(profile.results.length)rows.push({kind:'qualifications',payload:JSON.parse(profile.results[0].payload)});
  }
  return json(publicLogbook(rows),200,headers);
 }catch{
  return json({error:'Flight experience is temporarily unavailable.'},503,headers);
 }
}
