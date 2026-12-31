import {signedMember} from '@/lib/admissions';
import {refreshCurrentCycle} from '@/lib/sources/refresh';
import {incorporateCurrentCycle} from '@/lib/sources/current-cycle';
import { sourceArchive } from '@/lib/sources/archive';
import { importSources } from '@/lib/sources/import';
import { encodeState } from '@/lib/codec';
import {runtime, authenticated, readState, context, db, body, json, fail, saveState, responseState } from '@/lib/server';
import {first,run} from '@/lib/store';
import { emptyState, uid, today, applyAction, check, compactState, RuleError } from '@/lib/domain';
import {allow} from '@/lib/permissions';
export const dynamic='force-dynamic';
async function stamp(id:string,version:number){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([id,version,today(),(await sourceArchive()).tontineUpdate?.sha256,'ledger-v21'])));
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
function allowBootstrap(id:string){
 check(!!id&&runtime().THEBEST_SETUP_USER_ID===id,'Initialisation réservée au propriétaire configuré.','Only the configured owner can initialize.',403);
}
export async function GET(req:Request){try{
 const user=await authenticated(),hint=req.headers.get('X-Community-Stamp');
 if(hint){
  const row=await first<{version:number}>(await db(),'SELECT version FROM communities WHERE id = ?',['thebest237']);
  if(row&&hint===await stamp(user.userId,row.version))return json({unchanged:true});
 }
 const data=await readState();if(!data){if(runtime().THEBEST_SETUP_USER_ID!==user.userId)return json({configurationRequired:true,setupId:user.userId});return json({setupRequired:true,user:{name:user.displayName,email:user.email}});}const known=signedMember(data.state,user);if(!known)return json({admissionRequired:true,user:{name:user.fullName,email:user.email}});return json({...await responseState(data.state,data.version,known),stamp:await stamp(user.userId,data.version),day:today()});}catch(e){return fail(e);}}
export async function POST(req:Request){try{
 const user=await authenticated(),input=await body(req);check(typeof input.action==='string','Action requise.','Action required.');
 if(input.action==='initialize'){
  allowBootstrap(user.userId);
  check(!await readState(),'Communauté déjà initialisée.','Community already initialized.',409);let s=emptyState();s.members.push({id:uid(),name:user.fullName||'Secrétariat financier TheBest237',email:user.email.toLowerCase(),userId:user.userId,role:'financial_secretary',shares:1,groups:[1],active:true,completedCycles:0,joined:'',docs:false,consent:false});
  s.presidency={by:s.members[0].id};
  const archive=await sourceArchive();
  if(archive.version) s=incorporateCurrentCycle(importSources(s,archive,s.members[0].id),archive,s.members[0].id);
  else s.members[0].memberCode='TB237-00001';
  const created=await run(await db(),'INSERT IGNORE INTO communities (id,owner,state,version,updated_at) VALUES (?,?,?,?,?)',['thebest237',user.userId,await encodeState(s),0,new Date().toISOString()]);check(created===1,'Communauté déjà initialisée.','Community already initialized.',409);return json(await responseState(s,0,s.members[0]));
 }
 // Many people vote in the same minute and none of these saves depends on what the voter last saw,
 // so a concurrent save is replayed on the new version instead of being refused.
 if(['castVote','markPaper'].includes(input.action))for(let attempt=0;;attempt++){
  const c=await context();check(typeof input.requestId==='string'&&/^[\w-]{16,80}$/.test(input.requestId),'Identifiant d’opération invalide.','Invalid operation identifier.');
  if(c.state.processed.includes(input.requestId))return json(await responseState(c.state,c.version,c.actor));
  const next=applyAction(c.state,c.actor.id,input.action,input.payload||{});next.processed.push(input.requestId);
  try{await saveState(next,c.version);}catch(e){if(!(e instanceof RuleError)||e.status!==409||attempt>=40)throw e;await new Promise(r=>setTimeout(r,20+Math.random()*180));continue;}
  return json(await responseState(next,c.version+1,next.members.find(m=>m.id===c.actor.id)!));
 }
 const ctx=await context();check(typeof input.requestId==='string'&&/^[\w-]{16,80}$/.test(input.requestId),'Identifiant d’opération invalide.','Invalid operation identifier.');
 if(ctx.state.processed.includes(input.requestId))return json(await responseState(ctx.state,ctx.version,ctx.actor));
 check(input.version===ctx.version,'Les données ont changé. Rechargez avant de réessayer.','Data changed. Refresh before retrying.',409);
 let s;if(input.action==='importSources'){allow(ctx.state,ctx.actor,'admin');s=incorporateCurrentCycle(importSources(ctx.state,await sourceArchive(),ctx.actor.id),await sourceArchive(),ctx.actor.id);}else if(input.action==='refreshCurrentCycle'){allow(ctx.state,ctx.actor,'admin');s=refreshCurrentCycle(ctx.state,await sourceArchive(),ctx.actor.id);}else s=applyAction(ctx.state,ctx.actor.id,input.action,input.payload||{});const linked=s.members.find(m=>m.id===ctx.actor.id)!;
 s.processed.push(input.requestId); // Kept durably; replay cannot create a duplicate financial operation.
 if(input.action==='closeCycle'){
  const cycle=s.cycles.find(c=>c.id===ctx.state.cycles.find(c=>c.status!=='closed')?.id)!;
  // The full pre-compaction state is archived in the same transaction as the journal and the new state.
  const full=s;s=compactState(s);
  await saveState(s,ctx.version,{journal:full,archive:{id:cycle.id,cycle:cycle.name,content:await encodeState(full)}});
 }else await saveState(s,ctx.version);
 // A blocked account also loses every open session, so an unblock never revives a stolen one.
 for(const m of s.members)if(m.accessSuspended&&m.userId&&!ctx.state.members.find(x=>x.id===m.id)?.accessSuspended)await run(await db(),'DELETE FROM login_sessions WHERE user_id=?',[m.userId]);
 return json(await responseState(s,ctx.version+1,linked));
 }catch(e){return fail(e);}}
