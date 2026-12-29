import {linkedAccount,canSignIn,byEmail} from './access-control.ts';
import { type State,check,text,uid,type Member,businessDay,type Role } from './domain.ts';
export type Admission={id:string;userId:string;email:string;name:string;phone:string;memberCode:string;existingCode?:string;sponsorCode:string;status:'pending'|'approved'|'rejected';at:string;decision?:string;decidedBy?:string;decidedAt?:string};
export function signedMember(s:State,u:{userId:string}){
 const m=linkedAccount(s,u.userId);return canSignIn(m)?m:undefined;
}
export function nextCode(s:State){return 'TB237-'+String(Math.max(0,...s.members.map(m=>Number(m.memberCode?.split('-')[1]||0)),...(s.admissions||[]).filter(r=>!r.existingCode).map(r=>Number(r.memberCode.split('-')[1]||0)))+1).padStart(5,'0');}
export function submitAdmission(original:State,user:{userId:string;email:string},p:any,now=new Date().toISOString()){
 const s=structuredClone(original);check(!s.members.some(m=>m.userId===user.userId)&&!linkedAccount(s,user.userId),'Compte déjà rattaché à un membre.','Account is already linked to a member.',409);
 const existing=s.admissions?.find(r=>r.userId===user.userId&&r.status==='pending');if(existing)return s;
 check((s.admissions||[]).filter(r=>r.userId===user.userId).length<5,'Contactez le bureau pour reprendre votre dossier.','Contact the committee to reopen your application.',429);
 check(!p.mode||['new','existing'].includes(p.mode),'Mode invalide.','Invalid mode.');
 check(/^[+()0-9 .-]+$/.test(String(p.phone))&&String(p.phone).replace(/\D/g,'').length>=7&&String(p.phone).replace(/\D/g,'').length<=15,'Vérifiez le numéro de téléphone.','Check the phone number.');
 const code=String(p.existingCode||'').trim().toUpperCase();
 check(user.userId&&user.email,'Connexion personnelle requise.','Personal sign-in required.',401);
 check((p.mode!=='existing'&&!code)||/^TB237-\d{5,10}$/.test(code),'Identifiant membre invalide.','Invalid member identifier.');check(p.accept===true,'Acceptez le règlement et la vérification du bureau.','Accept the rules and committee verification.');
 const r:Admission={id:uid(),userId:user.userId,email:user.email.toLowerCase(),name:text(p.name,100),phone:text(p.phone,40),memberCode:code||nextCode(s),existingCode:code||undefined,sponsorCode:String(p.sponsorCode||'').trim().slice(0,30),status:'pending',at:now};
 s.admissions=s.admissions||[];s.admissions.push(r);s.audit.push({id:uid(),at:now,actor:'application',action:'admissionRequested',detail:JSON.stringify({id:r.id,memberCode:r.memberCode})});return s;
}
export function decideAdmission(original:State,actor:Member,p:any,now=new Date().toISOString()){
 const s=structuredClone(original);check(['president','financial_secretary'].includes(actor.role),'Présidence ou secrétariat financier requis.','President or financial secretary required.',403);const r=s.admissions?.find(r=>r.id===p.id);check(r&&r.status==='pending','Demande déjà traitée ou absente.','Application already processed or missing.');
 const reason=text(p.reason,1000);check(reason.length>=8,'Référence de contrôle requise.','Review reference required.');check(['approved','rejected'].includes(p.decision),'Décision invalide.','Invalid decision.');
 if(p.decision==='approved'){
  check(p.identityVerified===true,'Vérifiez l’identité du demandeur.','Verify the applicant’s identity.');check(actor.userId!==r.userId,'Validation indépendante obligatoire.','Independent approval required.',403);check(r.existingCode||s.members.length<250,'Limite de membres atteinte.','Member limit reached.');
  let m=r.existingCode?s.members.find(m=>m.memberCode===r.existingCode):undefined;
  check(!r.existingCode||m,'Identifiant existant introuvable.','Existing member identifier not found.');
  check(!s.members.some(x=>x.id!==m?.id&&(x.email.toLowerCase()===r.email||x.userId===r.userId)),'Cette identité est déjà rattachée.','This identity is already linked.');
  check(!m||canSignIn(m),'Dossier inactif : réactivation distincte requise.','Inactive profile: separate reactivation required.');
  check(!m||m.role!=='president'&&(m.role==='member'||actor.role==='president'),'La présidence doit vérifier le dossier d’un gestionnaire.','The president must verify a manager’s profile.',403);
  check(!m||m.accessVerified===true&&!!m.email&&m.email.toLowerCase()===r.email,'Vérifiez d’abord le courriel par un canal connu dans Sécurité des membres.','First verify the email via a known channel in Member security.',403);
  check(!m||s.members.filter(x=>x.memberCode===r.existingCode).length===1,'Identifiant ambigu.','Ambiguous identifier.',409);
  check(m||!s.members.some(x=>x.memberCode===r.memberCode),'Identifiant déjà utilisé.','Identifier in use.');
  if(m)check(!m.userId||m.userId===r.userId||byEmail(r.userId),'Ce dossier possède déjà un compte lié.','This profile already has a linked account.');
  if(!m){const c=s.cycles.find(c=>c.status!=='closed');if(c&&!c.participants)c.participants=s.members.filter(m=>m.active).map(m=>({memberId:m.id,shares:m.shares,groups:[...m.groups]}));m={id:uid(),memberCode:r.memberCode,name:r.name,email:r.email,phone:r.phone,userId:r.userId,role:'member',shares:.5,groups:[6],active:true,joined:businessDay(now,s.settings.timezone),completedCycles:0,docs:false,consent:false,accessVerified:true};s.members.push(m);}
  else {m.email=r.email;m.userId=m.userId||r.userId;m.phone=m.phone||r.phone;m.accessVerified=true;}
  r.memberCode=m.memberCode!;
 }
 r.status=p.decision;r.decision=reason;r.decidedBy=actor.id;r.decidedAt=now;s.audit.push({id:uid(),at:now,actor:actor.id,action:'admissionDecision',detail:JSON.stringify({id:r.id,decision:r.status,reason})});return s;
}
