import {check,text,uid,businessDay,type Member,type State} from './domain.ts';
import {canSignIn} from './access-control.ts';
import {nextCode} from './admissions.ts';

// Present only while the community has never had a president. `by` is the financial
// secretary who initialized the space; nobody else may designate, and only once accepted
// by the designated person does the record disappear for good.
export type Presidency={by:string;email?:string;name?:string;memberCode?:string;at?:string};
const address=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function profile(s:State,code?:string){
 if(!code)return;
 const found=s.members.filter(m=>m.memberCode===code),m=found[0];
 check(found.length===1&&canSignIn(m)&&!m.userId&&m.id!==s.presidency?.by,'Dossier introuvable, inactif ou déjà lié à un compte.','Profile not found, inactive or already linked to an account.');
 return m;
}
// For a space opened with a president and nobody able to operate it: the sole account
// becomes financial secretary and designates the president afterwards.
export function assumeFinance(s:State,actor:Member,p:{confirm?:boolean}){
 check(actor.role==='president'&&!s.members.some(m=>m.role==='financial_secretary'||m.id!==actor.id&&m.userId),'Un secrétaire financier ou un autre compte existe déjà.','A financial secretary or another account already exists.',403);
 check(p.confirm===true,'Confirmation requise.','Confirmation required.');
 actor.role='financial_secretary';s.presidency={by:actor.id};
}
export function designatePresident(s:State,actor:Member,p:{email?:string;name?:string;memberCode?:string;confirm?:boolean},now:string){
 check(s.presidency&&!s.members.some(m=>m.role==='president'),'La présidence est déjà attribuée.','The presidency is already assigned.',403);
 check(s.presidency.by===actor.id,'Désignation réservée au responsable de l’initialisation.','Only the person who initialized the space can designate.',403);
 check(p.confirm===true,'Confirmez la désignation.','Confirm the designation.');
 const email=text(p.email,254).toLowerCase(),name=text(p.name,100),code=String(p.memberCode||'').trim().toUpperCase()||undefined;
 check(address.test(email),'Adresse e-mail invalide.','Invalid email address.');
 check(email!==actor.email.toLowerCase(),'La présidence doit revenir à une autre personne.','The president must be another person.',403);
 const m=profile(s,code);
 check(!s.members.some(x=>x.id!==m?.id&&x.email.toLowerCase()===email),'Adresse déjà inscrite : indiquez l’identifiant de ce dossier.','Email already registered: enter that profile’s ID.');
 s.presidency={by:actor.id,email,name,memberCode:code,at:now};
}
// The caller must pass an account whose address was proven by a sign-in code.
export function invitedAsPresident(s:State,user:{userId:string;email:string}){
 return !!s.presidency?.email&&s.presidency.email===user.email.toLowerCase()&&
  !s.members.some(m=>m.role==='president'||m.userId===user.userId);
}
export function acceptPresidency(original:State,user:{userId:string;email:string},now=new Date().toISOString()):State{
 const s=structuredClone(original);
 check(!!user.userId&&invitedAsPresident(s,user),'Aucune désignation pour ce compte.','No designation for this account.',403);
 const invite=s.presidency!,email=invite.email!;
 let m=profile(s,invite.memberCode);
 check(!s.members.some(x=>x.id!==m?.id&&x.email.toLowerCase()===email),'Cette adresse est déjà rattachée à un autre dossier.','This email already belongs to another profile.',409);
 if(!m){
  check(s.members.length<250,'Limite de membres atteinte.','Member limit reached.');
  const c=s.cycles.find(c=>c.status!=='closed');
  if(c&&!c.participants)c.participants=s.members.filter(m=>m.active).map(m=>({memberId:m.id,shares:m.shares,groups:[...m.groups]}));
  m={id:uid(),memberCode:nextCode(s),name:invite.name!,email,role:'president',shares:1,groups:[1],active:true,completedCycles:0,joined:businessDay(now,s.settings.timezone),docs:false,consent:false};
  s.members.push(m);
 }
 m.email=email;m.userId=user.userId;m.role='president';m.accessVerified=true;
 for(const r of s.admissions||[])if(r.userId===user.userId&&r.status==='pending'){r.status='rejected';r.decision='Présidence acceptée';r.decidedBy=m.id;r.decidedAt=now;}
 delete s.presidency;
 s.audit.push({id:uid(),at:now,actor:m.id,action:'acceptPresidency',detail:JSON.stringify({memberId:m.id,designatedBy:invite.by})});
 return s;
}
