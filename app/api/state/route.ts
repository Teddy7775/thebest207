import {signedMember} from '@/lib/admissions';
import {refreshCurrentCycle} from '@/lib/sources/refresh';
import {incorporateCurrentCycle} from '@/lib/sources/current-cycle';
import { sourceArchive } from '@/lib/sources/archive';
import { importSources } from '@/lib/sources/import';
import { encodeState } from '@/lib/codec';
import {journalWrites,runtime, authenticated, readState, context, db, body, json, fail, saveState, responseState, bucket, backup } from '@/lib/server';
import {movedOffices} from '@/lib/managers';
import {trustedEmail} from '@/lib/access-control';
import {emailLogin,endAllSessions,sendMail} from '@/lib/session';
import { emptyState, uid, today, applyAction, check, compactState } from '@/lib/domain';
export const dynamic='force-dynamic';
async function stamp(id:string,version:number){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([id,version,today(),(await sourceArchive()).tontineUpdate?.sha256,'ledger-v20'])));
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
function allowBootstrap(id:string){
 check(!!id&&runtime().THEBEST_SETUP_USER_ID===id,'Initialisation réservée au propriétaire configuré.','Only the configured owner can initialize.',403);
}
export async function GET(req:Request){try{
 const user=await authenticated(),hint=req.headers.get('X-Community-Stamp');
 if(hint){
  const row=await db().prepare('SELECT version FROM communities WHERE id = ?').bind('thebest237').first<{version:number}>();
  if(row&&hint===await stamp(user.userId,row.version))return json({unchanged:true});
 }
 const data=await readState();if(!data){if(runtime().THEBEST_SETUP_USER_ID!==user.userId)return json({configurationRequired:true,setupId:user.userId});return json({setupRequired:true,user:{name:user.displayName,email:user.email}});}const known=signedMember(data.state,user);if(!known)return json({admissionRequired:true,user:{name:user.fullName,email:user.email}});return json({...await responseState(data.state,data.version,known),stamp:await stamp(user.userId,data.version),day:today()});}catch(e){return fail(e);}}
export async function POST(req:Request){try{
 const user=await authenticated(),input=await body(req);check(typeof input.action==='string','Action requise.','Action required.');
 if(input.action==='initialize'){
  allowBootstrap(user.userId);
  check(!await readState(),'Communauté déjà initialisée.','Community already initialized.',409);let s=emptyState();s.members.push({id:uid(),name:user.fullName||'Présidence TheBest237',email:user.email.toLowerCase(),userId:user.userId,role:'president',shares:1,groups:[1],active:true,completedCycles:0,joined:'',docs:false,consent:false});
  const archive=await sourceArchive();
  if(archive.version) s=incorporateCurrentCycle(importSources(s,archive,s.members[0].id),archive,s.members[0].id);
  else s.members[0].memberCode='TB237-00001';
  const result=await db().prepare('INSERT OR IGNORE INTO communities (id,owner,state,version,updated_at) VALUES (?,?,?,?,?)').bind('thebest237',user.userId,await encodeState(s),0,new Date().toISOString()).run();check(result.meta.changes===1,'Communauté déjà initialisée.','Community already initialized.',409);return json(await responseState(s,0,s.members[0]));
 }
 const ctx=await context();check(typeof input.requestId==='string'&&/^[\w-]{16,80}$/.test(input.requestId),'Identifiant d’opération invalide.','Invalid operation identifier.');
 if(ctx.state.processed.includes(input.requestId))return json(await responseState(ctx.state,ctx.version,ctx.actor));
 check(input.version===ctx.version,'Les données ont changé. Rechargez avant de réessayer.','Data changed. Refresh before retrying.',409);
 let s,notify='';if(input.action==='importSources'){check(ctx.actor.role==='president','Présidence requise.','President required.',403);s=incorporateCurrentCycle(importSources(ctx.state,await sourceArchive(),ctx.actor.id),await sourceArchive(),ctx.actor.id);}else if(input.action==='refreshCurrentCycle'){check(ctx.actor.role==='president','Présidence requise.','President required.',403);s=refreshCurrentCycle(ctx.state,await sourceArchive(),ctx.actor.id);}else s=applyAction(ctx.state,ctx.actor.id,input.action,input.payload||{});const linked=s.members.find(m=>m.id===ctx.actor.id)!;
 if(input.action==='secureAccount'){
  const before=ctx.state.members.find(m=>m.id===input.payload?.id),after=s.members.find(m=>m.id===before?.id);
  if(before&&after&&(after.accessSuspended||after.email!==before.email)){
   await endAllSessions(before.email);
   if(emailLogin()&&before.email&&trustedEmail(before)&&after.email!==before.email)notify=before.email;
  }
 }
 // New officers get their own access; former ones lose theirs at once, on every device.
 if(['proposeManagers','decideManagers'].includes(input.action))for(const m of movedOffices(ctx.state,s))await endAllSessions(m.email);
 s.processed.push(input.requestId); // Kept durably; replay cannot create a duplicate financial operation.
 if(input.action==='closeCycle'){
  const cycle=s.cycles.find(c=>c.id===ctx.state.cycles.find(c=>c.status!=='closed')?.id)!;
  // D1 batch is atomic. A guarded archive insert precedes the guarded state write.
  const writes=await journalWrites(s,ctx.version);const archiveKey='cycles/'+cycle.id+'/'+uid()+'.json';await bucket().put(archiveKey,JSON.stringify(s),{httpMetadata:{contentType:'application/json'}});s=compactState(s);const encoded=await encodeState(s);check(encoded.length<1800000,'Archive volumineuse.','Archive too large.',413);
  const res=await db().batch([
   ...writes,
   db().prepare('INSERT INTO archives (id,cycle,content,created_at) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM communities WHERE id = ? AND version = ?)').bind(cycle.id,cycle.name,JSON.stringify({blob:archiveKey}),new Date().toISOString(),'thebest237',ctx.version),
   db().prepare('UPDATE communities SET state = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?').bind(encoded,new Date().toISOString(),'thebest237',ctx.version)
  ]);if(res.at(-1)!.meta.changes!==1)await bucket().delete(archiveKey);check(res.at(-1)!.meta.changes===1,'Modification simultanée : rechargez.','Concurrent edit: refresh.',409);
 }else await saveState(s,ctx.version);
 if(input.action==='closeSession'){
  const c=s.cycles.find(c=>c.sessions.some(x=>x.id===input.payload?.id)),x=c?.sessions.find(x=>x.id===input.payload.id);
  // The meeting is already saved: a storage failure must not report it as failed.
  // The journal page shows the last copy, so a missing one stays visible.
  if(c&&x)await backup(s,c.id,x.date,ctx.version+1).catch(()=>console.error('thebest237: backup failed'));
 }
 if(notify)await sendMail({to:notify,subject:'THEBEST237 : adresse de connexion modifiée / sign-in address changed',text:'Cette adresse ne permet plus de se connecter à votre espace THEBEST237 : le bureau l’a remplacée. Si vous n’avez rien demandé, prévenez tout de suite un autre membre du bureau.\n\nThis address no longer opens your THEBEST237 account: the committee replaced it. If you did not ask for this, tell another committee officer right away.'},'email-change-'+input.requestId);
 return json(await responseState(s,ctx.version+1,linked));
 }catch(e){return fail(e);}}
