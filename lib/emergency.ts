import {check,text,uid,type Member,type State} from './domain.ts';
import {currentInterim,endInterims,onCouncil,openInterims,person,signatory} from './interim.ts';

// An account is blocked, or unblocked, only once three different people have signed:
// president, project director and one steering-committee member. The person targeted never
// signs; when that is the president or the director, the financial secretary takes the seat.
export type Seat='president'|'director'|'committee';
export type BlockRequest={id:string;kind:'block'|'unblock';targetId:string;reason:string;at:string;until:string;by:string;signatures:{memberId:string;seat:Seat;at:string}[];status:'open'|'done'|'withdrawn'};
export const seats:Seat[]=['president','director','committee'];
export const seatNames:Record<Seat,[string,string]>={president:['Présidente','President'],director:['Directeur des projets','Project director'],committee:['Membre du comité directeur','Steering committee member']};
const HOURS=72;

export const blockOpen=(b:BlockRequest,now:string)=>b.status==='open'&&now<b.until;
export const openBlocks=(s:State,now=new Date().toISOString())=>(s.blocks||[]).filter(b=>blockOpen(b,now));
export function seatOf(s:State,m:Member,targetId:string,now?:string):Seat|undefined{
 const target=person(s,targetId),interim=currentInterim(s,now);
 if(!target||m.id===targetId||!m.active||m.accessSuspended)return;
 if(m.role==='president')return 'president';
 if(m.role==='investment_director')return 'director';
 const acting=interim?.memberId===m.id;
 if(acting||m.role==='financial_secretary'&&interim?.origin!=='college')return target.role==='president'?'president':target.role==='investment_director'?'director':undefined;
 if(m.role!=='financial_secretary'&&onCouncil(s,m))return 'committee';
}
export function suspendAccount(s:State,m:Member,by:string,now:string){
 m.accessSuspended=true;
 for(const g of s.grants||[])if((g.memberId===m.id||g.by===m.id)&&!g.revokedAt&&g.until>now){g.revokedAt=now;g.revokedBy=by;}
 endInterims(s,i=>i.memberId===m.id||i.origin==='delegation'&&i.by===m.id,now);
 for(const r of s.adminAccessRequests||[])if(r.memberId===m.id&&r.status==='pending'){r.status='rejected';r.decidedBy=by;}
 for(const r of s.admissions||[])if(r.existingCode&&r.existingCode===m.memberCode&&r.status==='pending'){r.status='rejected';r.decidedBy=by;r.decidedAt=now;r.decision='Suspension';}
}
// Roles stay as they are while signatures are being collected, so nobody can change the signatories.
export function rolesFrozen(s:State,now:string){
 check(!openBlocks(s,now).length&&!openInterims(s,now).length,'Une procédure de sécurité est en cours : fonctions et suspensions sont figées.','A security procedure is in progress: roles and suspensions are frozen.',409);
}
function sign(s:State,actor:Member,b:BlockRequest,now:string){
 const seat=seatOf(s,actor,b.targetId,now);
 check(seat,'Votre fonction ne permet pas de signer cette demande.','Your role cannot sign this request.',403);
 b.signatures=b.signatures.filter(v=>{const m=s.members.find(m=>m.id===v.memberId);return !!m&&seatOf(s,m,b.targetId,now)===v.seat;});
 check(!b.signatures.some(v=>v.memberId===actor.id||v.seat===seat),'Cette signature est déjà enregistrée.','This signature is already recorded.',409);
 b.signatures.push({memberId:actor.id,seat,at:now});
 if(!seats.every(x=>b.signatures.some(v=>v.seat===x)))return;
 const target=s.members.find(m=>m.id===b.targetId)!;
 if(b.kind==='block')suspendAccount(s,target,actor.id,now);else target.accessSuspended=false;
 b.status='done';
}
export function applyEmergency(s:State,actor:Member,action:string,p:{id?:string;memberId?:string;kind?:string;reason?:string;confirm?:boolean},now:string){
 check(p.confirm===true,'Confirmation requise.','Confirmation required.');
 if(action==='requestBlock'){
  const target=s.members.find(m=>m.id===p.memberId);
  check(target?.active,'Membre introuvable ou inactif.','Member not found or inactive.');
  check((p.kind==='block'||p.kind==='unblock')&&!!target.accessSuspended===(p.kind==='unblock'),'État du compte modifié.','Account status changed.',409);
  check(!openBlocks(s,now).some(b=>b.targetId===target.id),'Une demande est déjà en attente de signatures.','A request is already awaiting signatures.',409);
  const reason=text(p.reason,500);check(reason.length>=8,'Précisez le motif (8 caractères minimum).','Give the reason (8 characters minimum).');
  const b:BlockRequest={id:uid(),kind:p.kind,targetId:target.id,reason,at:now,until:new Date(Date.parse(now)+HOURS*36e5).toISOString(),by:actor.id,signatures:[],status:'open'};
  sign(s,actor,b,now);(s.blocks??=[]).push(b);
  return {id:b.id,kind:b.kind,targetId:b.targetId,reason};
 }
 const b=s.blocks?.find(b=>b.id===p.id);
 check(b&&blockOpen(b,now)&&b.targetId!==actor.id,'Demande absente, expirée ou déjà traitée.','Request missing, expired or already processed.',404);
 if(action==='withdrawBlock'){check(b.by===actor.id,'Seule la personne à l’origine de la demande peut la retirer.','Only the person who opened the request can withdraw it.',403);b.status='withdrawn';}
 else sign(s,actor,b,now);
 return {id:b.id,kind:b.kind,targetId:b.targetId,status:b.status};
}
// The person targeted is not warned while signatures are being collected.
export function hideOpenBlocks(s:State,actor:Member){
 const hidden=new Set((s.blocks||[]).filter(b=>b.targetId===actor.id&&b.status!=='done').map(b=>b.id));
 s.blocks=signatory(s,actor)?(s.blocks||[]).filter(b=>!hidden.has(b.id)):[];
 if(hidden.size)s.audit=s.audit.filter(a=>!['requestBlock','signBlock','withdrawBlock'].includes(a.action)||![...hidden].some(id=>a.detail.includes(id)));
 return s;
}
