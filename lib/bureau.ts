import {check,text,uid,type Member,type Role,type State} from './domain.ts';
import {canSignIn,trustedEmail} from './access-control.ts';

// Only these three people run the association. Everyone else is a member and
// reaches their own file, never the books.
export const BUREAU=['president','financial_secretary','investment_director'] as const;
export type Office=typeof BUREAU[number];
export type Holders=Record<Office,string>;
export type Mandate={at:string;reference:string;holders:Holders;by:string;confirmedBy?:string};
export type Renewal={id:string;at:string;reference:string;holders:Holders;by:string};
export const inBureau=(m?:Pick<Member,'role'>)=>!!m&&(BUREAU as readonly Role[]).includes(m.role);

// Offices granted before this rule (treasurer, secretary, censor, auditor)
// carry no right any more. Applied each time the records are read.
export function retireOffices(s:State){
 for(const m of s.members)if(!inBureau(m))m.role='member';
 delete (s as {adminAccessRequests?:unknown}).adminAccessRequests;
 return s;
}
export const canHoldOffice=(m?:Member)=>canSignIn(m)&&trustedEmail(m!);
// Another officer who is able to sign in and confirm.
export const cosigners=(s:State,by:string)=>s.members.filter(m=>m.id!==by&&inBureau(m)&&canHoldOffice(m));

export function applyBureauAction(s:State,actor:Member,action:string,p:any,now:string){
 check(inBureau(actor),'Réservé au bureau.','Committee only.',403);
 if(action==='proposeBureau'){
  check(!s.renewal,'Un renouvellement attend déjà une réponse.','A renewal is already awaiting an answer.',409);
  const holders=Object.fromEntries(BUREAU.map(r=>[r,String(p.holders?.[r]||'')])) as Holders;
  const team=checkTeam(s,holders),reference=text(p.reference,500);
  check(team.some(([r,m])=>m.role!==r),'Ces personnes occupent déjà ces fonctions.','These people already hold these offices.');
  check(p.confirm===true&&reference.length>=8,'Confirmez et indiquez la référence du vote.','Confirm and provide the vote reference.');
  const renewal:Renewal={id:uid(),at:now,reference,holders,by:actor.id};
  // A single officer founds the first bureau. After that it takes two.
  if(cosigners(s,actor.id).length)s.renewal=renewal;else install(s,renewal,now);
  return;
 }
 const r=s.renewal;
 check(action==='decideBureau'&&r&&r.id===p.id&&typeof p.approve==='boolean'&&p.confirm===true,'Ce renouvellement n’est plus en attente.','This renewal is no longer pending.',409);
 check(!p.approve||r.by!==actor.id,'Une autre personne du bureau doit confirmer.','Another officer must confirm.',403);
 if(p.approve){checkTeam(s,r.holders);install(s,r,now,actor.id);}
 delete s.renewal;
}
function checkTeam(s:State,holders:Holders):[Office,Member][]{
 check(new Set(Object.values(holders)).size===BUREAU.length,'Choisissez trois personnes différentes.','Choose three different people.');
 return BUREAU.map(r=>{
  const m=s.members.find(m=>m.id===holders[r]);
  check(m&&canHoldOffice(m)&&s.members.filter(x=>x.email.toLowerCase()===m.email.toLowerCase()).length===1,
   'Chaque responsable doit être actif, avec sa propre adresse e-mail vérifiée dans Sécurité des membres.','Each officer must be active, with their own email address verified in Member security.');
  return [r,m];
 });
}
function install(s:State,r:Renewal,now:string,confirmedBy?:string){
 const moved:string[]=[];
 for(const m of s.members){
  const role=BUREAU.find(v=>r.holders[v]===m.id)||'member';
  if(m.role===role)continue;
  // The president's address was trusted through the office: keep it as a member.
  if(trustedEmail(m))m.accessVerified=true;
  m.role=role;moved.push(m.id);
 }
 (s.mandates??=[]).push({at:now,reference:r.reference,holders:r.holders,by:r.by,...(confirmedBy?{confirmedBy}:{})});
 s.notices.push({id:uid(),to:[...new Set([...moved,...Object.values(r.holders)])],subject:'Bureau renouvelé / Committee renewed',body:'Les accès ont changé avec le nouveau bureau. Chacun se connecte avec sa propre adresse. / Access changed with the new committee. Everyone signs in with their own address.',channel:'inapp',status:'published',at:now,scheduledFor:now.slice(0,10),readBy:[]});
}
// Everyone whose rights changed must sign in again.
export const movedOffices=(before:State,after:State)=>before.members.filter(m=>after.members.some(x=>x.id===m.id&&x.role!==m.role));
