import {balance,businessDay,check,dateValid,text,uid,type Member,type Role,type State} from './domain.ts';
import {allow,can,managers} from './permissions.ts';
import {openBlocks,rolesFrozen,seatOf} from './emergency.ts';
import {announce,currentInterim,endInterims,everyone,interimSeat,onCouncil,openInterims,signatory,works} from './interim.ts';

// People vote on paper in the assembly, in the app, or both during the same election. One roll says
// who voted and how, never what: ballots are kept apart, without a name or a time. Results are
// certified by two people who did not stand, and an office changes only at its signed handover.
type Named={id:string;name:string};
export type Office={role:Role;candidates:Named[];votes?:Record<string,number>;paper?:Record<string,number>;winnerId?:string};
export type Ballot={code:string;choices:Partial<Record<Role,string>>};
export type Vote={openedAt:string;openedBy:string;closesAt:string;closedAt?:string;closedBy?:string;roll:Record<string,''|'app'|'paper'>;ballots:Ballot[];turnout?:{app:number;paper:number;total:number}};
export type Election={id:string;date:string;place:string;offices:Office[];vote?:Vote;status:'planned'|'voting'|'results'|'certified'|'cancelled';voters?:number;reference?:string;createdBy:string;at:string;recordedBy?:string;recordedAt?:string;certifications:{memberId:string;name:string;at:string}[];remark?:string};
export type Handover={id:string;electionId:string;role:Role;outgoing?:Named;incoming:Named;at:string;status:'open'|'done'|'replaced';doneAt?:string;balances?:Record<string,number>;
 signatures:{memberId:string;name:string;as:'outgoing'|'incoming'|'absence';at:string;note:string}[]};
export const CERTIFICATIONS=2,ABSENCE_WITNESSES=2,VOTE_MAX_DAYS=31,PUBLISH_FROM=5;
export const elective:readonly Role[]=['president','financial_secretary','investment_director','treasurer','secretary','censor','auditor'];
export const accounts=['tontine','savings','gold','interest_pending','association','death','membership_paid'] as const;
export const officeNames:Record<Role,[string,string]>={president:['Présidence','President'],financial_secretary:['Secrétaire financier','Financial secretary'],investment_director:['Directeur des projets','Project director'],treasurer:['Trésorerie','Treasurer'],secretary:['Secrétariat','Secretary'],censor:['Censeur','Attendance officer'],auditor:['Contrôle des comptes','Auditor'],member:['Membre','Member']};
export const voteOpen=(e:Election,now=new Date().toISOString())=>e.status==='voting'&&!e.vote!.closedAt&&now<e.vote!.closesAt;
export const mustVote=(e:Election,id:string,now?:string)=>voteOpen(e,now)&&e.vote!.roll[id]==='';
export function turnout(v:Vote){
 const all=Object.values(v.roll);
 return v.turnout||{app:all.filter(x=>x==='app').length,paper:all.filter(x=>x==='paper').length,total:all.length};
}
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
  votes:(s.elections||[]).filter(e=>mustVote(e,m.id,now)).length,
  results:(s.elections||[]).filter(e=>e.status==='results'&&mayCertify(s,m,e)&&!e.certifications.some(v=>v.memberId===m.id)).length,
  handovers:(s.handovers||[]).filter(h=>['incoming','outgoing'].includes(handoverPart(s,m,h,now)||'')).length,
  council:m.role==='president'&&s.council?.proposed?1:0
 };
}

type Input={id?:string;date?:string;place?:string;offices?:{role:Role;candidates:string[]}[];voters?:number;reference?:string;votes?:Record<string,Record<string,number>>;recordedAt?:string;closesAt?:string;code?:string;choices?:Partial<Record<Role,string>>;memberId?:string;voted?:boolean;reason?:string;note?:string;absence?:boolean;confirm?:boolean};
export function applyElection(s:State,actor:Member,action:string,p:Input,now:string){
 check(p.confirm===true,'Confirmation requise.','Confirmation required.');
 const list=s.elections??=[],day=businessDay(now,s.settings.timezone);
 const long=(v:unknown,fr:string,en:string)=>{const r=text(v as string,500);check(r.length>=8,fr,en);return r;};
 if(action==='signHandover'){signHandover(s,actor,p,now);return;}
 const e=list.find(e=>e.id===p.id);
 if(action==='planElection'){
  allow(s,actor,'admin',now);
  check(!p.id||e?.status==='planned','Cette élection ne peut plus être modifiée.','This election can no longer be changed.',409);
  check(!list.some(x=>x.id!==p.id&&['planned','voting','results'].includes(x.status)),'Terminez d’abord l’élection en cours.','Finish the current election first.',409);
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
  check(['planned','voting','results'].includes(e.status),'Cette élection est terminée.','This election is finished.',409);
  // Once people have voted, whoever runs the election can no longer discard it alone.
  if(e.status==='planned')allow(s,actor,'admin',now);
  else check(mayCertify(s,actor,e),'Le vote a commencé : seule une personne non candidate (présidente, directeur ou comité directeur) peut annuler.','Voting has started: only a non-candidate (president, director or steering committee) can cancel.',403);
  e.remark=long(p.reason,'Précisez le motif (8 caractères minimum).','Give the reason (8 characters minimum).');e.status='cancelled';
  return;
 }
 if(action==='openVote'){
  allow(s,actor,'admin',now);
  check(e.status==='planned'&&!e.vote,'Le vote est déjà ouvert.','Voting is already open.',409);
  check(e.offices.every(o=>o.candidates.length>0),'Inscrivez au moins un candidat par fonction.','List at least one candidate per office.');
  check(typeof p.closesAt==='string'&&p.closesAt.length<=40&&!isNaN(Date.parse(p.closesAt)),'Date et heure invalides.','Invalid date and time.');
  const closesAt=new Date(p.closesAt).toISOString();
  check(closesAt>now&&Date.parse(closesAt)-Date.parse(now)<=VOTE_MAX_DAYS*864e5,'La clôture doit intervenir dans les 31 jours.','Voting must close within 31 days.');
  const voters=s.members.filter(works);
  e.vote={openedAt:now,openedBy:actor.id,closesAt,roll:Object.fromEntries(voters.map(m=>[m.id,''])),ballots:[]};e.status='voting';delete e.remark;
  announce(s,voters.map(m=>m.id),'Le vote est ouvert / Voting is open',`Votez dans l’application (Élections) ou en assemblée, une seule fois. / Vote in the app (Elections) or at the assembly, once only.`,now);
  return;
 }
 if(action==='castVote'){
  const v=e.vote;
  check(v&&voteOpen(e,now),'Le vote n’est pas ouvert.','Voting is not open.',409);
  check(v.roll[actor.id]!==undefined,'Vous n’êtes pas sur la liste des votants.','You are not on the voter roll.',403);
  check(v.roll[actor.id]==='','Vous avez déjà voté.','You have already voted.',409);
  check(typeof p.code==='string'&&/^[A-HJ-NP-Z2-9]{10}$/.test(p.code)&&!v.ballots.some(b=>b.code===p.code),'Code de bulletin invalide. Réessayez.','Invalid ballot code. Try again.');
  const choices:Ballot['choices']={};
  for(const o of e.offices){
   const choice=p.choices?.[o.role];
   check(choice===''||o.candidates.some(c=>c.id===choice),'Choisissez un candidat ou le vote blanc pour chaque fonction.','Choose a candidate or a blank vote for every office.');
   choices[o.role]=choice!;
  }
  v.roll[actor.id]='app';
  // Sorted by random code, so the order of the ballots says nothing about who voted when.
  v.ballots=[...v.ballots,{code:p.code,choices}].sort((a,b)=>a.code<b.code?-1:1);
  return;
 }
 if(action==='markPaper'){
  check(can(s,actor,'admin',now)||mayCertify(s,actor,e),'L’émargement revient au secrétaire financier ou à un signataire non candidat.','Marking the roll belongs to the financial secretary or a non-candidate signatory.',403);
  const v=e.vote,id=p.memberId||'';
  check(v&&e.status==='voting','La liste d’émargement n’est pas ouverte.','The voter roll is not open.',409);
  check(typeof p.voted==='boolean'&&v.roll[id]!==undefined,'Votant introuvable.','Voter not found.',404);
  check(v.roll[id]!=='app','Cette personne a déjà voté dans l’application : pas de bulletin papier.','This person already voted in the app: no paper ballot.',409);
  v.roll[id]=p.voted?'paper':'';
  return;
 }
 if(action==='closeVote'){
  check(voteOpen(e,now),'Le vote n’est pas ouvert.','Voting is not open.',409);
  check(mayCertify(s,actor,e),'Seule une personne non candidate (présidente, directeur ou comité directeur) peut clore le vote avant l’heure.','Only a non-candidate (president, director or steering committee) can close voting early.',403);
  e.vote!.closedAt=now;e.vote!.closedBy=actor.id;
  return;
 }
 if(action==='recordResults'){
  allow(s,actor,'admin',now);
  check(['planned','voting','results'].includes(e.status),'Résultats déjà certifiés.','Results already certified.',409);
  check(!voteOpen(e,now),'Le vote dans l’application est encore ouvert.','Voting in the app is still open.',409);
  const count=e.vote&&turnout(e.vote),voters=count?count.app+count.paper:p.voters!,paper=count?count.paper:voters;
  check(e.date<=day,'Le vote n’a pas encore eu lieu.','The vote has not taken place yet.');
  check(Number.isSafeInteger(voters)&&voters>0&&voters<=1000,'Indiquez le nombre de votants.','Enter the number of voters.');
  const winners:string[]=[];
  const results=e.offices.map(o=>{
   const title=officeNames[o.role],hand=Object.fromEntries(o.candidates.map(c=>[c.id,Number(p.votes?.[o.role]?.[c.id])])),written=Object.values(hand);
   check(written.every(n=>Number.isSafeInteger(n)&&n>=0)&&written.reduce((a,b)=>a+b,0)<=paper,'Voix invalides ou supérieures au nombre de votants en assemblée : '+title[0]+'.','Votes invalid or above the number of assembly voters: '+title[1]+'.');
   const votes=Object.fromEntries(o.candidates.map(c=>[c.id,hand[c.id]+(e.vote?.ballots||[]).filter(b=>b.choices[o.role]===c.id).length]));
   const counts=Object.values(votes),best=Math.max(0,...counts);
   check(counts.length>0,'Aucun candidat : '+title[0]+'.','No candidate: '+title[1]+'.');
   check(best>0&&counts.filter(n=>n===best).length===1,'Égalité ou aucune voix : '+title[0]+'. Organisez un nouveau tour, puis saisissez son résultat.','Tie or no vote: '+title[1]+'. Hold another round, then enter its result.');
   const winnerId=Object.keys(votes).find(id=>votes[id]===best)!;winners.push(winnerId);
   return {...o,votes,paper:e.vote?hand:undefined,winnerId};
  });
  check(new Set(winners).size===winners.length,'Une même personne ne peut pas occuper deux fonctions.','One person cannot hold two offices.');
  e.reference=long(p.reference,'Référence du procès-verbal requise.','Minutes reference required.');
  Object.assign(e,{offices:results,voters,status:'results',recordedBy:actor.id,recordedAt:now,certifications:[]});delete e.remark;
  return;
 }
 check(e.status==='results'&&e.recordedAt===p.recordedAt,'Ces résultats ont changé. Rechargez avant de décider.','These results changed. Refresh before deciding.',409);
 check(mayCertify(s,actor,e),'La certification revient à deux personnes non candidates : présidente, directeur des projets ou comité directeur, autres que la personne qui a saisi les résultats.','Certification requires two people who did not stand: president, project director or steering committee, other than whoever entered the results.',403);
 if(action==='rejectResults'){
  e.remark=long(p.reason,'Précisez le motif (8 caractères minimum).','Give the reason (8 characters minimum).');e.status=e.vote?'voting':'planned';e.certifications=[];
  for(const o of e.offices){delete o.votes;delete o.paper;delete o.winnerId;}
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
// Nobody sees a ballot before the paper count is recorded, not even in a full export.
export function hideBallots(s:State){
 for(const e of s.elections||[])if(e.vote){e.vote.turnout=turnout(e.vote);if(!['results','certified'].includes(e.status))e.vote.ballots=[];}
 return s;
}
// Everyone reads dates, candidates and certified results. The rest is for those who sign.
export function hideElectionDetails(s:State,actor:Member){
 hideBallots(s);
 if(signatory(s,actor))return;
 for(const e of s.elections||[]){
  for(const o of e.offices)delete o.paper;
  if(!e.vote)continue;
  const own=e.vote.roll[actor.id];e.vote.roll=own===undefined?{}:{[actor.id]:own};
  // Too few ballots would reveal individual choices.
  if(e.status!=='certified'||e.vote.ballots.length<PUBLISH_FROM)e.vote.ballots=[];
 }
 for(const e of s.elections||[]){
  if(e.status==='results'){e.status=e.vote?'voting':'planned';if(e.vote)e.vote.closedAt??=e.vote.closesAt;for(const o of e.offices){delete o.votes;delete o.winnerId;}delete e.voters;}
  delete e.remark;
 }
 for(const h of s.handovers||[])if(![h.incoming.id,h.outgoing?.id].includes(actor.id)){delete h.balances;for(const v of h.signatures)v.note='';}
}
