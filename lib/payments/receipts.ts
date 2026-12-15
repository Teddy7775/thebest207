import type {State} from '../domain.ts';
import {businessDay} from '../domain.ts';
import type {Payment} from './model.ts';
export const purposeLabels:Record<string,[string,string]>={contribution:['Cotisation tontine','Tontine contribution'],gold:['Apport GOLD','GOLD deposit'],membership:['Adhésion','Membership'],death:['Fonds décès','Death fund'],operating:['Fonctionnement','Operating fund'],bureau:['Motivation bureau','Committee fund'],age_budget:['Organisation AGE','AGE organization'],replenishment:['Reconstitution du fonds','Fund replenishment'],savings:['Épargne','Savings'],fine:['Sanction','Penalty']};
export function receiptText(p:Payment,memberName:string,code:string){return `THEBEST237 — Confirmation de paiement / Payment confirmation\n\n${memberName} · ${code}\n${purposeLabels[p.kind]?.join(' / ')||p.kind}\nMontant / Amount: ${(p.amount/100).toFixed(2)} USD\nPrestataire / Provider: ${p.provider}\nRéférence / Reference: ${p.id}\nCycle: ${p.cycleId}\nDate: ${p.updatedAt.slice(0,10)}\n${p.sessionDate?'Séance / Meeting: '+p.sessionDate+'\n':''}${p.description?'Objet / Purpose: '+p.description+'\n':''}\nPaiement confirmé par le prestataire et affecté à votre dossier. / Provider-confirmed payment credited to your record.\n\nTHEBEST237    Together We thrive`;}
export function queueReceipt(s:State,p:Payment,now:string){
 if(p.test||!p.credited||p.receipt)return;
 const m=s.members.find(m=>m.id===p.memberId)!;
 p.receipt={status:'queued',attempts:0,subject:'THEBEST237 — Reçu / Receipt '+p.id.slice(0,8),text:receiptText(p,m.name,m.memberCode||m.id)};
 const id='receipt-'+p.id;if(!s.notices.some(n=>n.id===id))s.notices.push({id,to:[m.id],subject:p.receipt.subject,body:p.receipt.text,channel:'inapp',status:'published',at:now,scheduledFor:businessDay(now,s.settings.timezone),readBy:[]});
}
export function pendingAlert(p:Payment,actorId:string){return (p.alertVersion||0)>(p.reviewedBy?.[actorId]||0);}
