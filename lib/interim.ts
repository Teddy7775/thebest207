import {businessDay,check,dateValid,text,uid,type Member,type State} from './domain.ts';
import {allow,managers} from './permissions.ts';
import {rolesFrozen} from './emergency.ts';

// The steering committee is made of the founders. It is not an office: a founder may also be an
// officer or an ordinary member. The financial secretary records the list, the president confirms
// it, and a founder whose address changes afterwards must be confirmed again.
type Seated={id:string;email?:string};
export type Council={current?:{members:Seated[];reference:string;at:string;by:string};proposed?:{members:Seated[];reference:string;at:string;by:string}};
export type InterimSeat='president'|'director'|'council';
// `delegation`: chosen by the financial secretary, with an end time.
// `college`: five signatures when they are unreachable, until the elected successor takes over.
export type Interim={id:string;origin:'delegation'|'college';memberId:string;name:string;from:string;until?:string;voteBy?:string;reason:string;by:string;at:string;expires?:string;
 signatures:{memberId:string;name:string;seat:InterimSeat;at:string}[];status:'open'|'active'|'ended'|'withdrawn';endedAt?:string};
export const COUNCIL_SIGNATURES=3,INTERIM_MAX_DAYS=92;
const HOURS=72;

export const works=(m?:Member)=>!!m?.active&&!m.accessSuspended;
// Screens of people who cannot read the member list receive a short directory instead.
export const person=(s:State,id?:string)=>s.directory?.find(m=>m.id===id)||s.members.find(m=>m.id===id);
export const onCouncil=(s:State,m:Member)=>!!s.council?.current?.members.some(v=>v.id===m.id&&(v.email===undefined||v.email===m.email.toLowerCase()));
export function currentInterim(s:State,now=new Date().toISOString()){
 return (s.interims||[]).find(i=>{
  const holder=person(s,i.memberId),giver=person(s,i.by);
  return i.status==='active'&&i.from<=now&&(!i.until||now<i.until)&&works(holder)&&holder!.role!=='financial_secretary'&&
   (i.origin==='college'||works(giver)&&giver!.role==='financial_secretary');
 });
}
// Whoever stands in reads what the financial secretary reads. The stored role never changes.
export function viewer(s:State,m:Member,now?:string):Member{
 return currentInterim(s,now)?.memberId===m.id?{...m,role:'financial_secretary'}:m;
}
export const openInterims=(s:State,now=new Date().toISOString())=>(s.interims||[]).filter(i=>i.status==='open'&&now<i.expires!);
export const signatory=(s:State,m:Member)=>works(m)&&(managers.includes(m.role)||onCouncil(s,m));
export function interimSeat(s:State,m:Member,candidateId:string):InterimSeat|undefined{
 if(!works(m)||m.id===candidateId||m.role==='financial_secretary')return;
 return m.role==='president'?'president':m.role==='investment_director'?'director':onCouncil(s,m)?'council':undefined;
}
export function announce(s:State,to:string[],subject:string,body:string,now:string){
 if(to.length)s.notices.push({id:uid(),to,category:'announcement',subject,body,channel:'inapp',status:'published',at:now,scheduledFor:businessDay(now,s.settings.timezone),readBy:[]});
}
export const everyone=(s:State)=>s.members.filter(m=>m.active).map(m=>m.id);
const motive=(v:unknown)=>{const r=text(v as string,500);check(r.length>=8,'Précisez le motif (8 caractères minimum).','Give the reason (8 characters minimum).');return r;};
const close=(i:Interim,now:string)=>{i.status='ended';i.endedAt=now;};
export function endInterims(s:State,which:(i:Interim)=>boolean,now:string){
 for(const i of s.interims||[])if(['open','active'].includes(i.status)&&which(i))close(i,now);
}

export function applyCouncil(s:State,actor:Member,action:string,p:{members?:unknown;reference?:string;at?:string;approve?:boolean;confirm?:boolean},now:string){
 check(p.confirm===true,'Confirmation requise.','Confirmation required.');
 rolesFrozen(s,now);
 const council=s.council??={};
 if(action==='proposeCouncil'){
  allow(s,actor,'mandates',now);
  const ids=p.members;
  check(Array.isArray(ids)&&ids.length>0&&ids.length<=60&&new Set(ids).size===ids.length,'Choisissez les membres du comité directeur.','Choose the steering committee members.');
  const members=ids.map(id=>{const m=s.members.find(m=>m.id===id);check(m?.active&&m.email,'Chaque membre du comité doit être actif et avoir une adresse e-mail.','Every committee member must be active and have an email address.');return {id:m.id,email:m.email.toLowerCase()};});
  council.proposed={members,reference:motive(p.reference),at:now,by:actor.id};
  return;
 }
 check(actor.role==='president','Seule la présidente confirme la liste du comité directeur.','Only the president confirms the steering committee list.',403);
 const list=council.proposed;
 check(list&&list.at===p.at,'Cette liste a changé. Rechargez avant de décider.','This list changed. Refresh before deciding.',409);
 check(typeof p.approve==='boolean','Décision requise.','Decision required.');
 if(p.approve){
  check(list.members.every(v=>s.members.some(m=>m.id===v.id&&m.active&&m.email.toLowerCase()===v.email)),'Une adresse a changé depuis la proposition : demandez une nouvelle liste.','An address changed since the proposal: ask for a new list.',409);
  council.current={...list,by:actor.id,at:now};
 }
 delete council.proposed;
}

export function applyInterim(s:State,actor:Member,action:string,p:{id?:string;memberId?:string;from?:string;until?:string;voteBy?:string;reason?:string;confirm?:boolean},now:string){
 check(p.confirm===true,'Confirmation requise.','Confirmation required.');
 const list=s.interims??=[];
 const candidate=()=>{
  const m=s.members.find(m=>m.id===p.memberId);
  check(m&&works(m)&&m.userId&&m.id!==actor.id&&m.role!=='financial_secretary','Choisissez une autre personne active, dont le compte est relié.','Choose another active person with a linked account.');
  return m;
 };
 if(action==='grantInterim'){
  allow(s,actor,'mandates',now);rolesFrozen(s,now);
  const m=candidate();
  check(m.role!=='member'||onCouncil(s,m),'L’intérim revient à la présidente, à un membre du bureau ou du comité directeur.','The stand-in must be the president, an officer or a steering committee member.');
  check(!list.some(i=>i.status==='active'&&(!i.until||i.until>now)),'Un intérim est déjà en cours ou prévu.','A stand-in is already active or scheduled.',409);
  const day=(v?:string)=>{check(typeof v==='string'&&v.length<=40&&!isNaN(Date.parse(v)),'Date et heure invalides.','Invalid date and time.');return new Date(v).toISOString();};
  const from=p.from?day(p.from):now,until=day(p.until);
  check(until>from&&until>now,'La fin doit être postérieure au début et à maintenant.','The end must be after the start and after now.');
  check(Date.parse(until)-Date.parse(from)<=INTERIM_MAX_DAYS*864e5&&Date.parse(from)-Date.parse(now)<=366*864e5,'Durée limitée à '+INTERIM_MAX_DAYS+' jours.','Limited to '+INTERIM_MAX_DAYS+' days.');
  list.push({id:uid(),origin:'delegation',memberId:m.id,name:m.name,from,until,reason:motive(p.reason),by:actor.id,at:now,signatures:[],status:'active'});
  announce(s,s.members.filter(x=>x.id!==actor.id&&(x.id===m.id||signatory(s,x))).map(x=>x.id),'Intérim du secrétaire financier / Acting financial secretary',`${m.name} : ${from.slice(0,10)} → ${until.slice(0,10)}.`,now);
  return;
 }
 if(action==='requestInterim'){
  const m=candidate();
  check(interimSeat(s,actor,m.id),'Cette demande revient à la présidente, au directeur des projets ou au comité directeur.','This request belongs to the president, project director or steering committee.',403);
  check(!managers.includes(m.role),'La présidente et le directeur signent cette décision : choisissez une autre personne.','The president and the director sign this decision: choose someone else.');
  check(!openInterims(s,now).length&&currentInterim(s,now)?.origin!=='college','Une procédure d’intérim existe déjà.','A stand-in procedure already exists.',409);
  const day=businessDay(now,s.settings.timezone),limit=new Date(Date.parse(now)+366*864e5).toISOString().slice(0,10);
  check(!!p.voteBy&&dateValid(p.voteBy)&&p.voteBy>day&&p.voteBy<=limit,'Indiquez la date prévue du vote, dans l’année.','Give the planned election date, within a year.');
  const i:Interim={id:uid(),origin:'college',memberId:m.id,name:m.name,from:now,voteBy:p.voteBy,reason:motive(p.reason),by:actor.id,at:now,expires:new Date(Date.parse(now)+HOURS*36e5).toISOString(),signatures:[],status:'open'};
  list.push(i);sign(s,actor,i,now);
  return;
 }
 const i=list.find(i=>i.id===p.id);
 if(action==='endInterim'){
  check(i?.status==='active'&&(!i.until||i.until>now),'Intérim déjà terminé.','Stand-in already ended.',409);
  if(i.memberId!==actor.id){check(i.origin==='delegation','Cet intérim prend fin par la passation, ou si la personne le rend.','This stand-in ends with the handover, or if the holder gives it back.',403);allow(s,actor,'mandates',now);}
  close(i,now);return;
 }
 check(i?.status==='open'&&now<i.expires!,'Demande absente, expirée ou déjà traitée.','Request missing, expired or already processed.',404);
 if(action==='withdrawInterim'){check(i.by===actor.id,'Seule la personne à l’origine de la demande peut la retirer.','Only the person who opened the request can withdraw it.',403);i.status='withdrawn';}
 else sign(s,actor,i,now);
}
function sign(s:State,actor:Member,i:Interim,now:string){
 const seat=interimSeat(s,actor,i.memberId);
 check(seat,'Votre fonction ne permet pas de signer cette demande.','Your role cannot sign this request.',403);
 i.signatures=i.signatures.filter(v=>{const m=s.members.find(m=>m.id===v.memberId);return !!m&&interimSeat(s,m,i.memberId)===v.seat;});
 const count=(x:InterimSeat)=>i.signatures.filter(v=>v.seat===x).length;
 check(!i.signatures.some(v=>v.memberId===actor.id)&&count(seat)<(seat==='council'?COUNCIL_SIGNATURES:1),'Cette signature est déjà enregistrée.','This signature is already recorded.',409);
 i.signatures.push({memberId:actor.id,name:actor.name,seat,at:now});
 if(!count('president')||!count('director')||count('council')<COUNCIL_SIGNATURES)return;
 const holder=s.members.find(m=>m.id===i.memberId);
 check(works(holder)&&!managers.includes(holder!.role),'Cette personne n’est plus disponible.','This person is no longer available.',409);
 // The absent financial secretary's own delegations stop with their mandate.
 endInterims(s,x=>x.id!==i.id,now);
 for(const g of s.grants||[])if(!g.revokedAt&&g.until>now){g.revokedAt=now;g.revokedBy=actor.id;}
 i.status='active';i.from=now;
 announce(s,everyone(s),'Intérim du secrétaire financier / Acting financial secretary',`${i.name} assure l’intérim jusqu’à l’élection, prévue le ${i.voteBy}. / ${i.name} stands in until the election planned on ${i.voteBy}.`,now);
}
