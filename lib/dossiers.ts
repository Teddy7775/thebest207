import {check,text,uid,businessDay} from './domain.ts';
import type {Member,Role,State} from './domain.ts';
import {executeSeizure,type DefaultCase} from './defaults.ts';

// Internal correspondence of the three main managers. Messages and decisions are only
// ever added: there is no action that edits or deletes them.
export type DossierFile={id:string;name:string;type:string;size:number;sha256:string};
export type Seizure={source:'gold'|'tontine';amount:number};
export type Decision={status:'pending'|'adopted'|'rejected';by?:string;at?:string;seizure?:Seizure};
export type DossierMessage={id:string;at:string;by:string;text:string;files:DossierFile[];decision?:Decision};
export type Dossier={id:string;subject:string;memberId?:string;defaultId?:string;createdBy:string;createdAt:string;closedAt?:string;closedBy?:string;messages:DossierMessage[]};
export const MAX_FILES=3,MAX_FILE_BYTES=5*1024*1024;

const officers:Role[]=['president','financial_secretary'];
const writers:Role[]=[...officers,'investment_director'];
// The member concerned never reads the file, whatever their office.
export const canReadDossier=(m:Member,d:Pick<Dossier,'memberId'|'defaultId'>)=>
 writers.includes(m.role)&&d.memberId!==m.id;
export const canWriteDossier=(m:Member,d:Pick<Dossier,'memberId'|'defaultId'>)=>canReadDossier(m,d);
// Joint decision: the project director (fund manager) and one finance officer.
// When the file is about the project director, both finance officers sign.
export const jointPair=(first:Member|undefined,second:Member,concerned?:Member)=>!!first&&first.id!==second.id&&
 [first,second].filter(m=>m.role==='investment_director').length===(concerned?.role==='investment_director'?0:1)&&[first,second].some(m=>officers.includes(m.role))&&[first,second].every(m=>writers.includes(m.role)&&m.id!==concerned?.id);
const concernedBy=(s:State,m:DossierMessage)=>{const id=(s.dossiers||[]).find(d=>d.messages.some(v=>v.id===m.id))?.memberId;return s.members.find(v=>v.id===id);};
export const canDecide=(s:State,actor:Member,m:DossierMessage)=>m.decision?.status==='pending'&&jointPair(s.members.find(v=>v.id===m.by),actor,concernedBy(s,m));

function announce(s:State,actor:Member,now:string,d:Dossier){
 const to=s.members.filter(m=>m.active&&m.id!==actor.id&&canReadDossier(m,d)).map(m=>m.id);
 // No subject or name here: the secretary's office can list every notice.
 if(to.length)s.notices.push({id:uid(),to,category:'personal',subject:'Dossiers de gestion : nouveau message / Management files: new message',body:'Ouvrez « Dossiers de gestion » pour le lire. / Open “Management files” to read it.',channel:'inapp',status:'published',at:now,scheduledFor:businessDay(now,s.settings.timezone),readBy:[]});
}
export function addMessage(s:State,actor:Member,now:string,d:Dossier,body:string,decision?:Decision){
 check(d.messages.length<500,'Dossier plein : ouvrez-en un nouveau.','File full: open a new one.');
 const m:DossierMessage={id:uid(),at:now,by:actor.id,text:body,files:[],...(decision?{decision}:{})};
 d.messages.push(m);announce(s,actor,now,d);return m;
}
export function defaultDossier(s:State,actor:Member,now:string,c:DefaultCase){
 const list=s.dossiers??=[],found=list.find(d=>d.defaultId===c.id);
 if(found){if(found.closedAt){delete found.closedAt;delete found.closedBy;}return found;}
 const d:Dossier={id:uid(),subject:c.kind==='loan'?'Défaut · prêt / Default · loan':'Défaut · cotisations / Default · contributions',memberId:c.memberId,defaultId:c.id,createdBy:actor.id,createdAt:now,messages:[]};
 list.push(d);return d;
}
export function applyDossierAction(s:State,actor:Member,action:string,p:any,now:string){
 const list=s.dossiers??=[];
 if(action==='openDossier'){
  const memberId=p.memberId||undefined;
  check(!memberId||s.members.some(m=>m.id===memberId),'Membre inconnu.','Unknown member.');
  const d:Dossier={id:uid(),subject:text(p.subject,150),memberId,createdBy:actor.id,createdAt:now,messages:[]};
  check(canWriteDossier(actor,d),'Accès réservé aux trois gestionnaires principaux.','Committee and project director only.',403);
  addMessage(s,actor,now,d,text(p.text,4000));list.push(d);return;
 }
 const d=list.find(d=>d.id===p.id);
 check(d&&canWriteDossier(actor,d),'Dossier introuvable.','File not found.',404);
 if(action==='closeDossier'){
  check(typeof p.closed==='boolean'&&!!d.closedAt!==p.closed,'État du dossier modifié.','File status changed.',409);
  check(!p.closed||!d.messages.some(m=>m.decision?.status==='pending'),'Une décision attend encore une réponse.','A decision is still pending.');
  if(p.closed){d.closedAt=now;d.closedBy=actor.id;}else{delete d.closedAt;delete d.closedBy;}
  return;
 }
 check(!d.closedAt,'Dossier classé : rouvrez-le d’abord.','File closed: reopen it first.');
 if(action==='postDossier'){
  addMessage(s,actor,now,d,text(p.text,4000),p.decision?{status:'pending'}:undefined);return;
 }
 const m=d.messages.find(m=>m.id===p.messageId);
 check(action==='decideDossier'&&m?.decision?.status==='pending'&&typeof p.approve==='boolean'&&p.confirm===true,'Décision en attente requise.','A pending decision is required.',409);
 // The author may withdraw a proposal; anything else needs the other signature.
 check(jointPair(s.members.find(v=>v.id===m.by),actor,concernedBy(s,m))||!p.approve&&m.by===actor.id,'La décision exige deux personnes : le gestionnaire des fonds et la présidence ou le secrétaire financier.','A decision requires two people: the project director and a finance officer.',403);
 if(p.approve&&m.decision.seizure)executeSeizure(s,actor,now,d.defaultId!,m.decision.seizure);
 Object.assign(m.decision,{status:p.approve?'adopted':'rejected',by:actor.id,at:now});
 announce(s,actor,now,d);
}
// Only the upload route calls this, with details measured on the server.
export function attachFiles(s:State,actorId:string,now:string,files:DossierFile[]){
 const m=(s.dossiers||[]).flatMap(d=>d.messages).find(m=>m.by===actorId&&m.at===now&&!m.decision?.seizure);
 check(m&&files.length<=MAX_FILES,'Message introuvable.','Message not found.');m.files=files;
}
const signatures:[string,(b:Uint8Array)=>boolean][]=[
 ['application/pdf',b=>b[0]===0x25&&b[1]===0x50&&b[2]===0x44&&b[3]===0x46],
 ['image/jpeg',b=>b[0]===0xff&&b[1]===0xd8&&b[2]===0xff],
 ['image/png',b=>b[0]===0x89&&b[1]===0x50&&b[2]===0x4e&&b[3]===0x47],
];
const office:Record<string,string>={docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
// The type comes from the content, never from what the browser declares.
export function fileType(name:string,bytes:Uint8Array){
 const ext=name.split('.').pop()?.toLowerCase()||'',zip=bytes[0]===0x50&&bytes[1]===0x4b&&bytes[2]===3&&bytes[3]===4;
 return signatures.find(([,test])=>test(bytes))?.[0]||(zip?office[ext]:undefined);
}
export const safeName=(name:string)=>name.replace(/[\u0000-\u001f\u007f"\\/:*?<>|]/g,'_').trim().slice(-120)||'piece';
