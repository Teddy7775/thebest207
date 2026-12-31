import {signedMember,submitAdmission,decideAdmission} from '@/lib/admissions';
import {acceptPresidency,invitedAsPresident} from '@/lib/presidency';
import {authenticated,readState,json,fail,body,saveState} from '@/lib/server';
import {check} from '@/lib/domain';
import {can,registrars} from '@/lib/permissions';
import {viewer} from '@/lib/interim';
import {canManageIdentity} from '@/lib/access-control';
export const dynamic='force-dynamic';
export async function GET(){try{
 const u=await authenticated(),data=await readState();
 check(data,'La communauté n’est pas encore ouverte.','The community is not open yet.',409);
 const {state,version}=data,signed=signedMember(state,u),actor=signed&&viewer(state,signed),office=!!actor&&registrars.includes(actor.role),decides=!!actor&&can(state,actor,'members');
 if(!actor&&state.members.some(m=>m.userId===u.userId))return json({blocked:true,requests:[]});
 const requests=(state.admissions||[]).filter(r=>office||r.userId===u.userId).map(r=>{
  const summary={memberCode:r.memberCode,status:r.status,existingCode:r.existingCode,at:r.at};
  if(!office)return summary;
  if(r.status!=='pending')return {...summary,id:r.id,name:r.name};
  const m=r.existingCode?state.members.find(m=>m.memberCode===r.existingCode):undefined;
  const ready=!r.existingCode||!!m&&m.active&&!m.accessSuspended&&!m.userId&&m.accessVerified===true&&m.email.toLowerCase()===r.email&&
    canManageIdentity(actor!,m,decides);
  return {...summary,id:r.id,name:r.name,phone:r.phone,email:r.email,sponsorCode:r.sponsorCode,registeredName:m?.name,ready};
 });
 return json({user:{email:u.email,name:u.fullName||''},office,decides,invited:invitedAsPresident(state,u),requests,memberCode:actor?.memberCode,version:office?version:undefined});
}catch(e){return fail(e);}}
export async function POST(req:Request){try{
 const u=await authenticated(),p=await body(req),data=await readState();
 check(data,'Espace non initialisé.','Community not initialized.',409);
 const {state,version}=data;
 if(p.action==='submit'){
  const next=submitAdmission(state,u,p);
  if(next.admissions?.length!==state.admissions?.length)await saveState(next,version);
 }else if(p.action==='acceptPresidency'){
  check(p.confirm===true,'Confirmez l’acceptation.','Confirm acceptance.');
  await saveState(acceptPresidency(state,u),version);
 }else{
  check(p.action==='decide','Action inconnue.','Unknown action.');
  const actor=signedMember(state,u);
  check(actor,'Accès bureau requis.','Committee access required.',403);
  check(p.version===version,'Actualisez et vérifiez à nouveau le dossier.','Refresh and review this record again.',409);
  await saveState(decideAdmission(state,viewer(state,actor),p),version);
 }
 return json({ok:true});
}catch(e){return fail(e);}}
