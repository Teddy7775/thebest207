import {check,text,uid,type Member,type Role,type State} from './domain.ts';
import {MAIN,MAX_ADDED,isMain,readers,type Office} from './roles.ts';
import {canSignIn,trustedEmail} from './access-control.ts';

export type Holders=Record<Office,string>;
export type Mandate={at:string;reference:string;holders:Holders;added:string[];by:string;confirmedBy?:string};
export type Renewal={id:string;at:string;reference:string;holders:Holders;added:string[];by:string};

// Offices granted before this rule (treasurer, secretary, censor, auditor)
// carry no right any more. Applied each time the records are read.
export function retireOffices(s:State){
 for(const m of s.members)if(!readers.includes(m.role))m.role='member';
 delete (s as {adminAccessRequests?:unknown}).adminAccessRequests;
 return s;
}
export const canHoldOffice=(m?:Member)=>canSignIn(m)&&trustedEmail(m!);
// Another main manager who is able to sign in and confirm.
export const cosigners=(s:State,by:string)=>s.members.filter(m=>m.id!==by&&isMain(m)&&canHoldOffice(m));

export function applyManagerAction(s:State,actor:Member,action:string,p:any,now:string){
 check(isMain(actor),'Réservé aux trois gestionnaires principaux.','Reserved for the three main managers.',403);
 if(action==='proposeManagers'){
  check(!s.renewal,'Un changement attend déjà une réponse.','A change is already awaiting an answer.',409);
  const holders=Object.fromEntries(MAIN.map(r=>[r,String(p.holders?.[r]||'')])) as Holders;
  const added=Array.isArray(p.added)?p.added.map(String):[];
  checkTeam(s,holders,added);const reference=text(p.reference,500);
  check(s.members.some(m=>m.role!==assigned(holders,added,m.id)),'Ces personnes ont déjà ces accès.','These people already have this access.');
  check(p.confirm===true&&reference.length>=8,'Confirmez et indiquez la référence de la décision.','Confirm and provide the decision reference.');
  const renewal:Renewal={id:uid(),at:now,reference,holders,added,by:actor.id};
  // A single main manager founds the first team. After that it takes two.
  if(cosigners(s,actor.id).length)s.renewal=renewal;else install(s,renewal,now);
  return;
 }
 const r=s.renewal;
 check(action==='decideManagers'&&r&&r.id===p.id&&typeof p.approve==='boolean'&&p.confirm===true,'Ce changement n’est plus en attente.','This change is no longer pending.',409);
 check(!p.approve||r.by!==actor.id,'Un autre gestionnaire principal doit confirmer.','Another main manager must confirm.',403);
 if(p.approve){checkTeam(s,r.holders,r.added);install(s,r,now,actor.id);}
 delete s.renewal;
}
const assigned=(holders:Holders,added:string[],id:string):Role=>MAIN.find(r=>holders[r]===id)||(added.includes(id)?'manager':'member');
function checkTeam(s:State,holders:Holders,added:string[]){
 const ids=[...Object.values(holders),...added];
 check(added.length<=MAX_ADDED,'Deux gestionnaires supplémentaires au maximum.','Two additional managers at most.');
 check(new Set(ids).size===ids.length,'Chaque personne ne peut avoir qu’une seule fonction.','Each person can hold only one function.');
 for(const id of ids){
  const m=s.members.find(m=>m.id===id);
  check(m&&canHoldOffice(m)&&s.members.filter(x=>x.email.toLowerCase()===m.email.toLowerCase()).length===1,
   'Chaque gestionnaire doit être actif, avec sa propre adresse e-mail vérifiée dans Sécurité des membres.','Each manager must be active, with their own email address verified in Member security.');
 }
}
function install(s:State,r:Renewal,now:string,confirmedBy?:string){
 const moved:string[]=[];
 for(const m of s.members){
  const role=assigned(r.holders,r.added,m.id);
  if(m.role===role)continue;
  // The president's address was trusted through the office: keep it as a member.
  if(trustedEmail(m))m.accessVerified=true;
  m.role=role;moved.push(m.id);
 }
 (s.mandates??=[]).push({at:now,reference:r.reference,holders:r.holders,added:r.added,by:r.by,...(confirmedBy?{confirmedBy}:{})});
 s.notices.push({id:uid(),to:[...new Set([...moved,...Object.values(r.holders),...r.added])],subject:'Gestionnaires de l’application modifiés / App managers changed',body:'Les accès de gestion ont changé. Chacun se connecte avec sa propre adresse. / Management access has changed. Everyone signs in with their own address.',channel:'inapp',status:'published',at:now,scheduledFor:now.slice(0,10),readBy:[]});
}
// Everyone whose rights changed must sign in again.
export const movedOffices=(before:State,after:State)=>before.members.filter(m=>after.members.some(x=>x.id===m.id&&x.role!==m.role));
