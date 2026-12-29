import {isMain,readers,recorders} from './roles.ts';
import {check,type Member,type State} from './domain.ts';
import type {Payment} from './payments/model.ts';

const MAIL='mail:';
// The committee confirmed that this address belongs to this person. The
// president's own comes from the account that opened the community.
export const trustedEmail=(m:Member)=>!!m.email&&(m.accessVerified===true||m.role==='president'&&!!m.userId&&m.accessVerified!==false);
// Two records with one address open nothing: the committee must sort it out.
export function memberByEmail(s:State,email:string){
 const matches=s.members.filter(m=>m.email.toLowerCase()===email.toLowerCase());
 return matches.length===1&&trustedEmail(matches[0])?matches[0]:undefined;
}
// Signed in by email code, the address on record is the link: once the
// committee changes it, the former address opens nothing.
export function linkedAccount(s:State,userId:string){
 if(!userId)return;
 if(userId.startsWith(MAIL))return memberByEmail(s,userId.slice(MAIL.length));
 const matches=s.members.filter(m=>m.userId===userId);
 if(matches.length===1)return matches[0];
}
export const byEmail=(userId:string)=>userId.startsWith(MAIL);
// Whoever controls the address signs in as the member. Replacing a confirmed
// one is for the president alone, and the other managers are told.
export function changeLoginEmail(s:State,actor:Member,m:Member,email:string,at:string,id:string){
 if(!trustedEmail(m)||m.email.toLowerCase()===email)return;
 check(actor.role==='president','Seule la présidence remplace une adresse déjà vérifiée.','Only the president can replace a verified address.',403);
 s.notices.push({id,to:s.members.filter(x=>x.active&&x.id!==m.id&&x.role!=='member').map(x=>x.id),subject:'Adresse de connexion modifiée / Sign-in address changed',body:`L’adresse de connexion de ${m.name} a été remplacée par ${actor.name}. Vérifiez auprès de cette personne par votre canal habituel. / ${actor.name} replaced the sign-in address of ${m.name}. Check with them through your usual channel.`,channel:'inapp',status:'published',at,scheduledFor:at.slice(0,10),readBy:[]});
}
export function canSignIn(m?:Member){
 return !!m?.active&&!m.accessSuspended;
}
export function canManageIdentity(actor:Member,target:Member){
 return actor.id!==target.id&&target.role!=='president'&&
 (actor.role==='president'||actor.role==='financial_secretary'&&target.role==='member');
}
export function directoryEntry(m:Member,viewer:Member){
 const {userId,sourceEmail,accessSuspended,...entry}=m;
 const registrar=['president','financial_secretary'].includes(viewer.role);
 const managerReady=isMain(viewer)?canSignIn(m)&&trustedEmail(m):undefined;
 const contact=registrar||viewer.id===m.id;
 return {...entry,email:contact?entry.email:'',phone:contact?entry.phone:undefined,
  managerReady,accountLinked:registrar?!!userId:undefined,accessSuspended:registrar?!!accessSuspended:undefined};
}
export function paymentView(p:Payment,actor:Member):Payment{
 const {receipt,reviewedBy,checkoutUrl,error,...record}=p;
 return {...record,checkoutUrl:p.memberId===actor.id||p.createdBy===actor.id?checkoutUrl:undefined,
  reviewedBy:reviewedBy?{[actor.id]:reviewedBy[actor.id]}:undefined,
  receipt:receipt?{subject:receipt.subject,text:receipt.text,status:receipt.status,attempts:receipt.attempts}:undefined};
}
// Apply before any role-specific early return, including the current-cycle sandbox.
export function stripPrivateFields(s:State,actor:Member){
 const registrar=['president','financial_secretary'].includes(actor.role);
 s.members=s.members.map(m=>directoryEntry(m,actor));
 s.admissions=registrar?(s.admissions||[]).filter(a=>a.status==='pending').map(a=>({
  id:a.id,status:a.status,at:a.at,memberCode:a.memberCode,userId:'',email:'',name:'',phone:'',sponsorCode:''
 })):[];
 s.processed=[];
 s.audit=s.audit.map(a=>({...a,actor:a.action==='admissionRequested'?'application':a.actor,
  detail:actor.role==='president'?a.detail:'{}'}));
 if(!recorders.includes(actor.role))s.notices=s.notices.filter(n=>n.to.includes(actor.id)).map(n=>({...n,to:[actor.id],readBy:(n.readBy||[]).filter(id=>id===actor.id)}));
 s.payments=(s.payments||[]).map(p=>paymentView(p,actor));
 return s;
}
export function canExport(role:string,csv:boolean){
 return role==='president'||csv&&(readers as string[]).includes(role);
}
