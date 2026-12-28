import {canManageIdentity,directoryEntry,changeLoginEmail} from '@/lib/access-control';
import {endAllSessions} from '@/lib/session';
import {goldHolding} from '@/lib/gold-operations';
import {correctSource,correctedRecords} from '@/lib/sources/corrections';
import {creditAssessment,proposedCreditPolicy} from '@/lib/credit';
import { context,json,fail,body,saveState } from '@/lib/server';
import {personalTontine} from '@/lib/tontine';
import { check,dateValid,uid,businessDay } from '@/lib/domain';
import { sourceArchive } from '@/lib/sources/archive';
import {turns} from '@/lib/beneficiary-order';
export const dynamic='force-dynamic';
export async function GET(req:Request){try{
 const c=await context(),u=new URL(req.url),id=u.searchParams.get('id')||c.actor.memberCode||c.actor.id;
 check(['president','treasurer','auditor','financial_secretary','investment_director'].includes(c.actor.role)||[c.actor.id,c.actor.memberCode].includes(id),'Dossier non accessible.','Profile unavailable.',403);
 const m=c.state.members.find(m=>[m.id,m.memberCode].includes(id));check(m,'Identifiant inconnu.','Unknown identifier.',404);
 check(m.id===c.actor.id||['president','treasurer','auditor','financial_secretary','investment_director'].includes(c.actor.role),'Ce dossier est réservé au membre et aux responsables financiers.','This profile is restricted to the member and finance officers.',403);
 const a=await sourceArchive();const sourceMember=a.members.find(p=>p.key===m.sourceKey);
 const records=sourceMember?correctedRecords(a.records.filter(r=>r.memberKey===sourceMember.key),c.state.sourceCorrections):[];
 const issues=sourceMember?a.issues.filter(i=>i.memberKey===sourceMember.key).map(i=>({...i,extra:c.actor.role==='president'&&i.kind!=='email_collision'?i.extra:undefined})):[];
 const assessment=creditAssessment(c.state,m.id);if(!['president','treasurer','auditor','financial_secretary','investment_director'].includes(c.actor.role))assessment.fundLimit=null;
 const payload={tontine:personalTontine(c.state,m.id,businessDay(undefined,c.state.settings.timezone)),order:c.state.cycles.filter(cy=>cy.status!=='closed').flatMap(cy=>turns(cy).filter(v=>v.memberId===m.id)),goldCurrent:{asOf:new Date().toISOString().slice(0,10),holding:goldHolding(c.state,m.id,new Date().toISOString().slice(0,10)),bases:(c.state.goldBases||[]).filter(v=>v.memberId===m.id),distributions:(c.state.goldSettlements||[]).map(v=>({id:v.id,date:v.date,amount:v.allocations.find(w=>w.id===m.id)?.amount||0,reference:v.reference})).filter(v=>v.amount)},currency:'USD',amountUnit:'cents',credit:{assessment,policy:c.state.creditPolicy||proposedCreditPolicy,intentions:(c.state.loanIntentions||[]).filter(i=>i.memberId===m.id).map(i=>({...i,assessment:{...i.assessment,fundLimit:assessment.fundLimit===null?null:i.assessment.fundLimit}}))},member:directoryEntry(m,c.actor),canVerify:canManageIdentity(c.actor,m),source:sourceMember?{firstSeen:sourceMember.firstSeen,sources:sourceMember.sources,aliases:sourceMember.aliases}:null,records,issues,cycles:a.cycles.map(x=>({id:x.id,start:x.start,end:x.end,contribution:x.contribution,sessions:x.sessions.map(({rankSlots,date,type})=>({rankSlots,date,type}))})),corrections:(c.state.sourceCorrections||[]).filter(v=>v.memberId===m.id),operational:c.state.cycles.map(cy=>({id:cy.id,name:cy.name,importAsOf:cy.takeover?.asOf,amount:cy.amount,goldPerAge:c.state.settings.goldPerAge,shares:cy.participants?.find(p=>p.memberId===m.id)?.shares??m.shares,enrolled:cy.participants?cy.participants.some(p=>p.memberId===m.id):m.active,sessions:cy.sessions.map(x=>({id:x.id,date:x.date,type:x.type,status:x.status}))})),sourceAsOf:a.retrievedAt,entries:c.state.entries.filter(e=>e.memberId===m.id),loans:c.state.loans.filter(l=>l.memberId===m.id).map(l=>({...l,weights:[]})),fines:c.state.fines.filter(f=>f.memberId===m.id),benefits:c.state.cycles.flatMap(cy=>cy.sessions.flatMap(s=>s.beneficiaries.filter(b=>b.memberId===m.id).map(b=>({cycle:cy.name,date:s.date,...b})))),generatedAt:new Date().toISOString()};
 if(u.searchParams.get('export')==='json')return new Response(JSON.stringify(payload,null,2),{headers:{'Content-Type':'application/json','Content-Disposition':`attachment; filename="TheBest237-${m.memberCode||m.id}.json"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 return json(payload);
 }catch(e){return fail(e);}}
export async function POST(req:Request){try{
 const p=await body(req),c=await context();if(p.action==='correctSource'){check(p.version===c.version,'Rechargez avant de corriger.','Refresh before correcting.',409);const a=await sourceArchive(),record=a.records.find(r=>r.id===p.recordId);check(record,'Écriture source introuvable.','Source record missing.',404);const next=correctSource(c.state,c.actor.id,record,p);if(record.category==='payout')next.sourcePayouts=correctedRecords(a.records,next.sourceCorrections).filter(r=>r.category==='payout'&&r.memberKey&&r.date&&r.amount&&r.amount>0).flatMap(r=>{const member=next.members.find(m=>m.sourceKey===r.memberKey);return member?[{memberId:member.id,cycleId:r.source,date:r.date!,amount:r.amount!}]:[];});await saveState(next,c.version);return json({ok:true});}check(['president','treasurer','secretary','financial_secretary'].includes(c.actor.role),'Accès bureau requis.','Committee access required.',403);check(p.version===c.version,'Rechargez avant de modifier.','Refresh before editing.',409);
 const m=c.state.members.find(m=>m.id===p.id);check(m,'Membre introuvable.','Member not found.',404);
 check(canManageIdentity(c.actor,m)&&!m.accessSuspended,'Vérification indépendante du bureau requise.','Independent verification required.',403);
 check(typeof p.reason==='string'&&p.reason.trim().length>=8&&p.reason.length<=500,'Indiquez la référence de vérification.','Provide a verification reference.');
 check(!p.joined||dateValid(p.joined)&&p.joined<=new Date().toISOString().slice(0,10),'Date d’entrée invalide.','Invalid joining date.');
 const email=String(p.email||'').trim().toLowerCase();check(!email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Email invalide.','Invalid email.');
 check(!email||!c.state.members.some(x=>x.id!==m.id&&x.email===email),'Adresse déjà affectée à un autre membre.','Email assigned to another member.');
 if(m.userId)check(email===m.email&&p.verified===true,'Un compte déjà lié nécessite une procédure de transfert dédiée.','A linked account needs a dedicated transfer procedure.');
 changeLoginEmail(c.state,c.actor,m,email,new Date().toISOString(),uid());if(email!==m.email.toLowerCase())await endAllSessions(m.email);
 m.joined=p.joined||'';m.phone=String(p.phone||'').slice(0,40);m.email=email;m.accessVerified=!!p.verified&&!!email;
 c.state.audit.push({id:uid(),at:new Date().toISOString(),actor:c.actor.id,action:'verifyIdentity',detail:JSON.stringify({memberId:m.id,reason:p.reason,verified:m.accessVerified})});await saveState(c.state,c.version);return json({ok:true});
 }catch(e){return fail(e);}}
