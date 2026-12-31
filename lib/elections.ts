import {balance,businessDay,check,dateValid,text,uid,type Member,type Role,type State} from './domain.ts';
import {allow,managers} from './permissions.ts';
import {openBlocks,rolesFrozen,seatOf} from './emergency.ts';
import {announce,currentInterim,endInterims,everyone,interimSeat,onCouncil,openInterims,signatory,works} from './interim.ts';

// Votes take place in the assembly. The app records candidates and results, has them certified by
// two people who did not stand, and changes an office only once its handover is signed.
type Named={id:string;name:string};
export type Office={role:Role;candidates:Named[];votes?:Record<string,number>;winnerId?:string};
export type Election={id:string;date:string;place:string;offices:Office[];status:'planned'|'results'|'certified'|'cancelled';voters?:number;reference?:string;createdBy:string;at:string;recordedBy?:string;recordedAt?:string;certifications:{memberId:string;name:string;at:string}[];remark?:string};
export type Handover={id:string;electionId:string;role:Role;outgoing?:Named;incoming:Named;at:string;status:'open'|'done'|'replaced';doneAt?:string;balances?:Record<string,number>;
 signatures:{memberId:string;name:string;as:'outgoing'|'incoming'|'absence';at:string;note:string}[]};
export const CERTIFICATIONS=2,ABSENCE_WITNESSES=2;
export const elective:readonly Role[]=['president','financial_secretary','investment_director','treasurer','secretary','censor','auditor'];
export const accounts=['tontine','savings','gold','interest_pending','association','death','membership_paid'] as const;
export const officeNames:Record<Role,[string,string]>={president:['Présidence','President'],financial_secretary:['Secrétaire financier','Financial secretary'],investment_director:['Directeur des projets','Project director'],treasurer:['Trésorerie','Treasurer'],secretary:['Secrétariat','Secretary'],censor:['Censeur','Attendance officer'],auditor:['Contrôle des comptes','Auditor'],member:['Membre','Member']};
const named=(m:Member):Named=>({id:m.id,name:m.name});

export function mayCertify(s:State,m:Member,e:Election){
 return works(m)&&(m.role==='president'||m.role==='investment_director'||onCouncil(s,m))&&m.id!==e.recordedBy&&
  !e.offices.some(o=>o.candidates.some(c=>c.id===m.id));
}
// In which capacity this person may still sign a handover.
export function handoverPart(s:State,m:Member,h:Handover,now?:string):'incoming'|'outgoing'|'absence'|undefined{
 if(h.status!=='open'||!works(m)||h.signatures.some(v=>v.memberId===m.id))return;
 if(m.id===h.incoming.id)return 'incoming';
 if(!h.outgoing||h.signatures.some(v=>v.as==='outgoing'))return;
 const interim=h.role==='financial_secretary'?currentInterim(s,now):undefined;
 if(m.id===h.outgoing.id||interim?.origin==='college'&&interim.memberId===m.id)return 'outgoing';
 return m.role==='president'||m.role==='investment_director'||onCouncil(s,m)?'absence':undefined;
}
export function pendingSignatures(s:State,m:Member,now=new Date().toISOString()){
 return {
  blocks:openBlocks(s,now).filter(b=>{const seat=seatOf(s,m,b.targetId,now);return seat&&!b.signatures.some(v=>v.memberId===m.id||v.seat===seat);}).length,
  interims:openInterims(s,now).filter(i=>{const seat=interimSeat(s,m,i.memberId);return seat&&!i.signatures.some(v=>v.memberId===m.id)&&i.signatures.filter(v=>v.seat===seat).length<(seat==='council'?3:1);}).length,
  results:(s.elections||[]).filter(e=>e.status==='results'&&mayCertify(s,m,e)&&!e.certifications.some(v=>v.memberId===m.id)).length,
  handovers:(s.handovers||[]).filter(h=>['incoming','outgoing'].includes(handoverPart(s,m,h,now)||'')).length,
  council:m.role==='president'&&s.council?.proposed?1:0
 };
}

type Input={id?:string;date?:string;place?:string;offices?:{role:Role;candidates:string[]}[];voters?:number;reference?:string;votes?:Record<string,Record<string,number>>;recordedAt?:string;reason?:string;note?:string;absence?:boolean;confirm?:boolean};
export function applyElection(s:State,actor:Member,action:string,p:Input,now:string){
 check(p.confirm===true,'Confirmation requise.','Confirmation required.');
 const list=s.elections??=[],day=businessDay(now,s.settings.timezone);
 const long=(v:unknown,fr:string,en:string)=>{const r=text(v as string,500);check(r.length>=8,fr,en);return r;};
 if(action==='signHandover'){signHandover(s,actor,p,now);return;}
 const e=list.find(e=>e.id===p.id);
 if(action==='planElection'){
  allow(s,actor,'admin',now);
  check(!p.id||e?.status==='planned','Cette élection ne peut plus être modifiée.','This election can no longer be changed.',409);
  check(!list.some(x=>x.id!==p.id&&['planned','results'].includes(x.status)),'Terminez d’abord l’élection en cours.','Finish the current election first.',409);
  check(!!p.date&&dateValid(p.date),'Date invalide.','Invalid date.');
  check(Array.isArray(p.offices)&&p.offices.length>0&&new Set(p.offices.map(o=>o?.role)).size===p.offices.length&&p.offices.every(o=>elective.includes(o.role)&&Array.isArray(o.candidates)),'Choisissez au moins une fonction à élire.','Choose at least one office to elect.');
  const offices=p.offices.map(o=>{
   check(new Set(o.candidates).size===o.candidates.length,'Candidat en double.','Duplicate candidate.');
   return {role:o.role,candidates:o.candidates.map(id=>{const m=s.members.find(m=>m.id===id);check(works(m),'Un candidat est inactif ou suspendu.','A candidate is inactive or suspended.');return named(m!);})};
  });
  const plan={date:p.date,place:text(p.place,120),offices};
  if(e)Object.assign(e,plan);else list.push({id:uid(),...plan,status:'planned',createdBy:actor.id,at:now,certifications:[]});
  return;
 }
 check(e,'Élection introuvable.','Election not found.',404);
 if(action==='cancelElection'){
  allow(s,actor,'admin',now);
  check(['planned','results'].includes(e.status),'Cette élection est terminée.','This election is finished.',409);
  e.remark=long(p.reason,'Précisez le motif (8 caractères minimum).','Give the reason (8 characters minimum).');e.status='cancelled';
  return;
 }
 if(action==='recordResults'){
  allow(s,actor,'admin',now);
  check(['planned','results'].includes(e.status),'Résultats déjà certifiés.','Results already certified.',409);
  check(e.date<=day,'Le vote n’a pas encore eu lieu.','The vote has not taken place yet.');
  check(Number.isSafeInteger(p.voters)&&p.voters!>0&&p.voters!<=1000,'Indiquez le nombre de votants.','Enter the number of voters.');
  const winners:string[]=[];
  const results=e.offices.map(o=>{
   const title=officeNames[o.role],votes=Object.fromEntries(o.candidates.map(c=>[c.id,Number(p.votes?.[o.role]?.[c.id])]));
   const counts=Object.values(votes),best=Math.max(0,...counts);
   check(counts.length>0,'Aucun candidat : '+title[0]+'.','No candidate: '+title[1]+'.');
   check(counts.every(n=>Number.isSafeInteger(n)&&n>=0)&&counts.reduce((a,b)=>a+b,0)<=p.voters!,'Voix invalides ou supérieures au nombre de votants : '+title[0]+'.','Votes invalid or above the number of voters: '+title[1]+'.');
   check(best>0&&counts.filter(n=>n===best).length===1,'Égalité ou aucune voix : '+title[0]+'. Organisez un nouveau tour, puis saisissez son résultat.','Tie or no vote: '+title[1]+'. Hold another round, then enter its result.');
   const winnerId=Object.keys(votes).find(id=>votes[id]===best)!;winners.push(winnerId);
   return {...o,votes,winnerId};
  });
  check(new Set(winners).size===winners.length,'Une même personne ne peut pas occuper deux fonctions.','One person cannot hold two offices.');
  e.reference=long(p.reference,'Référence du procès-verbal requise.','Minutes reference required.');
  Object.assign(e,{offices:results,voters:p.voters,status:'results',recordedBy:actor.id,recordedAt:now,certifications:[]});delete e.remark;
  return;
 }
 check(e.status==='results'&&e.recordedAt===p.recordedAt,'Ces résultats ont changé. Rechargez avant de décider.','These results changed. Refresh before deciding.',409);
 check(mayCertify(s,actor,e),'La certification revient à deux personnes non candidates : présidente, directeur des projets ou comité directeur, autres que la personne qui a saisi les résultats.','Certification requires two people who did not stand: president, project director or steering committee, other than whoever entered the results.',403);
 if(action==='rejectResults'){
  e.remark=long(p.reason,'Précisez le motif (8 caractères minimum).','Give the reason (8 characters minimum).');e.status='planned';e.certifications=[];
  for(const o of e.offices){delete o.votes;delete o.winnerId;}
  return;
 }
 e.certifications=e.certifications.filter(v=>{const m=s.members.find(m=>m.id===v.memberId);return !!m&&mayCertify(s,m,e);});
 check(!e.certifications.some(v=>v.memberId===actor.id),'Cette signature est déjà enregistrée.','This signature is already recorded.',409);
 e.certifications.push({memberId:actor.id,name:actor.name,at:now});
 if(e.certifications.length<CERTIFICATIONS)return;
 e.status='certified';
 const handovers=s.handovers??=[];
 for(const o of e.offices){
  for(const h of handovers)if(h.role===o.role&&h.status==='open')h.status='replaced';
  const winner=s.members.find(m=>m.id===o.winnerId)!,holder=s.members.find(m=>m.role===o.role&&m.id!==winner.id);
  if(winner.role!==o.role)handovers.push({id:uid(),electionId:e.id,role:o.role,outgoing:holder&&named(holder),incoming:named(winner),at:now,status:'open',signatures:[]});
 }
 const line=(i:0|1)=>e.offices.map(o=>officeNames[o.role][i]+' : '+o.candidates.find(c=>c.id===o.winnerId)!.name).join(' ; ');
 announce(s,everyone(s),'Résultats des élections / Election results',`${line(0)}. / ${line(1)}.`,now);
}
function signHandover(s:State,actor:Member,p:Input,now:string){
 const h=s.handovers?.find(h=>h.id===p.id);
 check(h?.status==='open','Passation absente ou déjà terminée.','Handover missing or already completed.',404);
 const part=handoverPart(s,actor,h,now);
 check(part&&(part==='absence')===(p.absence===true),'Vous ne pouvez pas signer cette passation, ou vous l’avez déjà signée.','You cannot sign this handover, or already signed it.',403);
 const note=text(p.note,1000);check(note.length>=8,'Décrivez ce qui est remis ou constaté (8 caractères minimum).','Describe what is handed over or observed (8 characters minimum).');
 h.signatures.push({memberId:actor.id,name:actor.name,as:part,at:now,note});
 const count=(x:string)=>h.signatures.filter(v=>v.as===x).length;
 if(!count('incoming')||h.outgoing&&!count('outgoing')&&count('absence')<ABSENCE_WITNESSES)return;
 rolesFrozen(s,now);
 const next=s.members.find(m=>m.id===h.incoming.id);
 check(next&&works(next)&&next.userId,'Le compte de la personne élue doit être actif et relié.','The elected person’s account must be active and linked.',409);
 // Three managers, one person each: nobody else may keep the office that has just changed hands.
 for(const m of s.members)if(m.role===h.role&&m.id!==next.id&&(m.id===h.outgoing?.id||managers.includes(h.role)))m.role='member';
 next.role=h.role;h.status='done';h.doneAt=now;
 h.balances=Object.fromEntries(accounts.map(a=>[a,balance(s,a)]));
 if(h.role==='financial_secretary')endInterims(s,()=>true,now);
 if(h.role==='president')delete s.presidency;
 announce(s,everyone(s),'Passation effectuée / Handover completed',`${officeNames[h.role][0]} : ${next.name}. / ${officeNames[h.role][1]}: ${next.name}.`,now);
}
// Everyone reads dates, candidates and certified results. The rest is for those who sign.
export function hideElectionDetails(s:State,actor:Member){
 if(signatory(s,actor))return;
 for(const e of s.elections||[]){
  if(e.status==='results'){e.status='planned';for(const o of e.offices){delete o.votes;delete o.winnerId;}delete e.voters;}
  delete e.remark;
 }
 for(const h of s.handovers||[])if(![h.incoming.id,h.outgoing?.id].includes(actor.id)){delete h.balances;for(const v of h.signatures)v.note='';}
}
