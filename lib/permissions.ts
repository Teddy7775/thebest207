import {check,text,uid,type Member,type Role,type State} from './domain.ts';
import {currentInterim} from './interim.ts';

// The single place that decides who may change what. Reading is broader than changing:
// the three managers read everything, but only the financial secretary holds every duty.
export const duties=['treasury','meetings','sanctions','members','cycles','market','messages'] as const;
export type Duty=typeof duties[number];
// `admin` is lent only with the whole office, during a stand-in. `mandates` (roles, temporary access,
// stand-in, steering committee list) is never lent. `countersign` accepts or refuses an outflow
// someone else prepared.
export type Right=Duty|'admin'|'mandates'|'countersign';
export type Grant={id:string;memberId:string;duties:Duty[];from:string;until:string;reason:string;by:string;at:string;revokedAt?:string;revokedBy?:string};
export const GRANT_MAX_DAYS=31;

const standing:Partial<Record<Role,readonly Right[]>>={
 financial_secretary:[...duties,'admin','mandates'],
 investment_director:['market','countersign'],
 president:['countersign']
};
export const managers:readonly string[]=['president','financial_secretary','investment_director'];
export const financeReaders:readonly string[]=[...managers,'treasurer','auditor'];
export const registrars:readonly string[]=[...managers,'secretary'];
export const planReaders:readonly string[]=[...managers,'treasurer','secretary'];
export const officers:readonly string[]=['treasurer','secretary','censor','auditor'];
// A temporary duty must never open data the person could not already read.
export const eligible:Record<Duty,readonly string[]>={
 treasury:financeReaders,market:financeReaders,meetings:[...managers,...officers],
 sanctions:[...financeReaders,'censor'],members:registrars,cycles:planReaders,messages:registrars
};
export const dutyNames:Record<Duty,[string,string]>={
 treasury:['Caisse : versements et préparation des sorties','Treasury: receipts and preparing disbursements'],
 meetings:['Séances : appel, présences, notes','Meetings: roll call, attendance, notes'],
 sanctions:['Sanctions','Penalties'],
 members:['Dossiers et inscriptions des membres','Member records and registrations'],
 cycles:['Cycles, calendrier et tirage','Cycles, calendar and draw'],
 market:['Money Market : prêts, remboursements, GOLD','Money Market: loans, repayments, GOLD'],
 messages:['Messages aux membres','Messages to members']
};
const working=(m?:Member)=>!!m?.active&&!m.accessSuspended;
export function grantActive(s:State,g:Grant,now:string){
 const giver=s.members.find(m=>m.id===g.by),holder=s.members.find(m=>m.id===g.memberId);
 return !g.revokedAt&&g.from<=now&&now<g.until&&working(giver)&&giver!.role==='financial_secretary'&&working(holder);
}
export function rights(s:State,actor:Member,now=new Date().toISOString()):Right[]{
 const m=s.members.find(m=>m.id===actor.id);
 if(!working(m))return [];
 const interim=currentInterim(s,now);
 // While five signatures have entrusted the office to someone else, its holder only reads.
 const list=new Set<Right>(m!.role==='financial_secretary'&&interim?.origin==='college'?[]:standing[m!.role]||[]);
 if(interim?.memberId===m!.id)for(const r of [...duties,'admin'] as const)list.add(r);
 for(const g of s.grants||[])if(g.memberId===m!.id&&grantActive(s,g,now))for(const d of g.duties)if(eligible[d]?.includes(m!.role))list.add(d);
 return [...list];
}
export function can(s:State,actor:Member,wanted:Right|Right[],now?:string){
 const held=rights(s,actor,now);
 return [wanted].flat().some(r=>held.includes(r));
}
export function allow(s:State,actor:Member,wanted:Right|Right[],now?:string){
 check(can(s,actor,wanted,now),'Votre rôle ne permet pas cette opération. Le secrétaire financier peut accorder un accès temporaire.','Your role cannot perform this action. The financial secretary can grant temporary access.',403);
}
// The next instant at which this person's temporary duties change, so the screen can refresh.
export function rightsChangeAt(s:State,actor:Member,now=new Date().toISOString()){
 return [...(s.grants||[]).filter(g=>g.memberId===actor.id&&!g.revokedAt),...(s.interims||[]).filter(i=>i.memberId===actor.id&&i.status==='active')]
  .flatMap(g=>[g.from,g.until]).filter((t):t is string=>!!t&&t>now).sort()[0];
}
// Screens receive the rights computed by the server and never deduce them from the role.
export const may=(actor:{role?:string;can?:readonly string[]}|null|undefined,...wanted:Right[])=>wanted.some(r=>!!actor?.can?.includes(r));

function instant(v:unknown){
 check(typeof v==='string'&&v.length<=40&&!isNaN(Date.parse(v)),'Date et heure invalides.','Invalid date and time.');
 return new Date(v as string).toISOString();
}
export function grantAccess(s:State,actor:Member,p:{memberId?:string;duties?:unknown;from?:string;until?:string;reason?:string;confirm?:boolean},now:string){
 allow(s,actor,'mandates',now);
 const m=s.members.find(m=>m.id===p.memberId);
 check(m&&working(m)&&m.id!==actor.id&&m.role!=='member','Choisissez un autre responsable actif.','Choose another active officer.');
 check(Array.isArray(p.duties)&&p.duties.length>0&&new Set(p.duties).size===p.duties.length&&p.duties.every(d=>duties.includes(d)),'Choisissez au moins un domaine.','Choose at least one area.');
 const denied=(p.duties as Duty[]).filter(d=>!eligible[d].includes(m.role));
 check(!denied.length,'Cette fonction ne consulte pas ces données : '+denied.map(d=>dutyNames[d][0]).join(', ')+'.','This role cannot read that data: '+denied.map(d=>dutyNames[d][1]).join(', ')+'.');
 const from=p.from?instant(p.from):now,until=instant(p.until);
 check(until>now&&until>from,'La fin doit être postérieure au début et à maintenant.','The end must be after the start and after now.');
 check(Date.parse(until)-Date.parse(from)<=GRANT_MAX_DAYS*864e5&&Date.parse(from)-Date.parse(now)<=366*864e5,'Durée limitée à '+GRANT_MAX_DAYS+' jours.','Limited to '+GRANT_MAX_DAYS+' days.');
 const reason=text(p.reason,500);check(reason.length>=8,'Précisez le motif (8 caractères minimum).','Give the reason (8 characters minimum).');
 check(p.confirm===true,'Confirmation requise.','Confirmation required.');
 (s.grants??=[]).push({id:uid(),memberId:m.id,duties:[...p.duties] as Duty[],from,until,reason,by:actor.id,at:now});
}
export function revokeAccess(s:State,actor:Member,p:{id?:string},now:string){
 const g=s.grants?.find(g=>g.id===p.id);
 check(g&&!g.revokedAt&&g.until>now,'Accès déjà terminé.','Access already ended.');
 // The holder may always give a duty back early.
 if(g.memberId!==actor.id)allow(s,actor,'mandates',now);
 g.revokedAt=now;g.revokedBy=actor.id;
}
