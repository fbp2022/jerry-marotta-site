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
  return json(publicLogbook(rows),200,headers);
 }catch{
  return json({error:'Flight experience is temporarily unavailable.'},503,headers);
 }
}
