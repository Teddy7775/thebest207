import type {Member,State} from './domain.ts';
import {financeReaders,managers,registrars} from './permissions.ts';
import {hideOpenBlocks} from './emergency.ts';
import {hideElectionDetails} from './elections.ts';
import {onCouncil,signatory} from './interim.ts';
import type {Payment} from './payments/model.ts';

export function linkedAccount(s:State,userId:string){
 if(!userId)return;
 const matches=s.members.filter(m=>m.userId===userId);
 if(matches.length===1)return matches[0];
}
export function canSignIn(m?:Member){
 return !!m?.active&&!m.accessSuspended;
}
// `members`: whether the actor currently holds the member-records duty, standing or temporary.
export function canManageIdentity(actor:Member,target:Member,members:boolean){
 return members&&actor.id!==target.id&&target.role!=='president'&&(actor.role==='financial_secretary'||target.role==='member');
}
export function directoryEntry(m:Member,viewer:Member){
 const {userId,sourceEmail,accessSuspended,...entry}=m;
 const registrar=registrars.includes(viewer.role);
 const contact=registrar||viewer.id===m.id;
 return {...entry,email:contact?entry.email:'',phone:contact?entry.phone:undefined,
  accountLinked:registrar?!!userId:undefined,accessSuspended:registrar?!!accessSuspended:undefined};
}
export function paymentView(p:Payment,actor:Member):Payment{
 const {receipt,reviewedBy,checkoutUrl,error,...record}=p;
 return {...record,checkoutUrl:p.memberId===actor.id||p.createdBy===actor.id?checkoutUrl:undefined,
  reviewedBy:reviewedBy?{[actor.id]:reviewedBy[actor.id]}:undefined,
  receipt:receipt?{subject:receipt.subject,text:receipt.text,status:receipt.status,attempts:receipt.attempts}:undefined};
}
// Founders may be ordinary members: they receive names and offices, enough to sign, and nothing else.
function hideMandates(s:State,actor:Member){
 const signs=signatory(s,actor),current=s.council?.current;
 hideElectionDetails(s,actor);
 if(signs)s.directory=s.members.filter(m=>m.active).map(m=>({id:m.id,name:m.name,role:m.role,active:true,accessSuspended:!!m.accessSuspended,accountLinked:!!m.userId}) as Member);
 else s.interims=(s.interims||[]).filter(i=>i.status==='active').map(i=>({...i,reason:i.memberId===actor.id?i.reason:'',signatures:[]}));
 if(s.council)s.council={
  current:current&&{...current,members:current.members.filter(v=>{const m=s.members.find(m=>m.id===v.id);return !!m&&onCouncil(s,m);}).map(v=>({id:v.id}))},
  proposed:managers.includes(actor.role)&&s.council.proposed?{...s.council.proposed,members:s.council.proposed.members.map(v=>({id:v.id}))}:undefined};
}
// Apply before any role-specific early return, including the current-cycle sandbox.
export function stripPrivateFields(s:State,actor:Member){
 const registrar=registrars.includes(actor.role);
 hideOpenBlocks(s,actor); // Reads audit details, so it comes before they are removed.
 hideMandates(s,actor);
 if(!managers.includes(actor.role))s.grants=(s.grants||[]).filter(g=>g.memberId===actor.id);
 s.members=s.members.map(m=>directoryEntry(m,actor));
 s.admissions=registrar?(s.admissions||[]).filter(a=>a.status==='pending').map(a=>({
  id:a.id,status:a.status,at:a.at,memberCode:a.memberCode,userId:'',email:'',name:'',phone:'',sponsorCode:''
 })):[];
 s.processed=[];
 if(s.presidency?.by!==actor.id)delete s.presidency;
 s.audit=s.audit.map(a=>({...a,actor:a.action==='admissionRequested'?'application':a.actor,
  detail:managers.includes(actor.role)?a.detail:'{}'}));
 if(!registrar)s.notices=s.notices.filter(n=>n.to.includes(actor.id)).map(n=>({...n,to:[actor.id],readBy:(n.readBy||[]).filter(id=>id===actor.id)}));
 s.payments=(s.payments||[]).map(p=>paymentView(p,actor));
 return s;
}
export function canExport(role:string,csv:boolean){
 return managers.includes(role)||csv&&financeReaders.includes(role);
}
