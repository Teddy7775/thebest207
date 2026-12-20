import {queueReceipt} from './receipts.ts';
import {CHARTER} from '../charter.ts';
import { type State,type Member,check,cents,uid,activeCycle,paidContribution,balance,businessDay,cycleParticipants } from '../domain.ts';
import type { Payment } from './model';
export const payableKinds=['contribution','gold','membership','death','operating','bureau','age_budget','replenishment','savings','fine'] as const;
export const accountFor=(kind:string)=>kind==='contribution'?'tontine':kind==='gold'?'gold':kind==='savings'?'savings':['death','replenishment'].includes(kind)?'death':'association';
export function newPayment(s:State,actor:Member,input:any,provider:'stripe'|'paypal',test:boolean,now=new Date().toISOString()):Payment{
 check(/^[a-zA-Z0-9_-]{16,80}$/.test(input.id),'Identifiant d’opération invalide.','Invalid operation ID.');
 const member=cycleParticipants(s).find(m=>m.id===input.memberId)||s.members.find(m=>m.id===input.memberId&&m.active);check(member,'Membre introuvable.','Member not found.');
 check(member.id===actor.id||['president','treasurer','financial_secretary'].includes(actor.role),'Paiement pour ce membre refusé.','Payment for this member denied.',403);
 check(payableKinds.includes(input.kind),'Cette catégorie ne peut pas être payée ici.','This category cannot be paid here.');
 if(input.kind==='fine'){const f=s.fines.find(f=>f.id===input.fineId&&f.memberId===member.id&&!f.waived);check(f&&input.amount<=f.amount-f.paid,'Sanction introuvable ou montant supérieur au solde.','Penalty missing or amount exceeds balance.');}
 const amount=cents(input.amount);if(input.kind==='membership')check(amount<=CHARTER.membership-balance(s,'membership_paid',member.id),'Le droit d’adhésion restant est dépassé.','Remaining membership fee exceeded.');if(input.kind==='death')check(amount<=CHARTER.death-s.entries.filter(e=>e.memberId===member.id&&e.kind==='death').reduce((a,e)=>a+e.amount,0),'La dotation décès restante est dépassée.','Remaining death fund contribution exceeded.');check(amount<=10000000,'Maximum de 100 000 $ par opération.','Maximum $100,000 per transaction.');const cycle=activeCycle(s),session=cycle?.sessions.find(x=>x.id===input.sessionId);
 if(['operating','bureau'].includes(input.kind))check(cycle&&amount<=CHARTER[input.kind==='bureau'?'bureau':'operating']-s.entries.filter(e=>e.cycleId===cycle.id&&e.memberId===member.id&&e.kind===input.kind).reduce((a,e)=>a+e.amount,0),'Contribution annuelle restante dépassée.','Remaining annual contribution exceeded.');
 if(input.kind==='contribution'){check(cycleParticipants(s).some(m=>m.id===input.memberId),'Membre non reconduit dans ce cycle.','Member not renewed in this cycle.');
  check(cycle?.status==='active'&&session?.type==='ordinary'&&session.status==='planned','Séance ordinaire active requise.','Active ordinary meeting required.');
  check(amount<=cycle.amount*member.shares-paidContribution(s,session.id,member.id),'Le montant dépasse le solde de la cotisation.','Amount exceeds the contribution balance.');
 }
 if(input.kind==='gold'&&input.sessionId)check(amount+s.entries.filter(e=>e.memberId===member.id&&e.kind==='gold'&&(e.sessionId===input.sessionId||e.obligationSessionId===input.sessionId)).reduce((n,e)=>n+e.amount,0)<=s.settings.goldPerAge,'Montant GOLD de séance dépassé.','AGE GOLD amount exceeded.');
 if(input.kind==='gold'&&input.sessionId)check(cycle?.status==='active'&&session?.type==='age'&&session.status==='planned','AGE non clôturée requise.','Open AGE required.');
 check(!(s.payments||[]).some(p=>p.memberId===member.id&&p.kind===input.kind&&p.sessionId===(input.sessionId||undefined)&&['creating','pending'].includes(p.status)),'Un paiement similaire attend déjà confirmation. Actualisez son statut avant de recommencer.','A similar payment is pending. Refresh its status before starting another.',409);
 return {description:String(input.description||'').slice(0,250),fineId:input.kind==='fine'?input.fineId:undefined,sessionDate:session?.date,id:input.id,provider,memberId:member.id,kind:input.kind,account:accountFor(input.kind),amount,currency:'USD',cycleId:cycle?.id||'opening',sessionId:input.sessionId||undefined,createdBy:actor.id,createdAt:now,updatedAt:now,status:'creating',refunded:0,disputed:false,test};
}
export type Observation={providerId:string;captureId?:string;amount:number;currency:string;paid:boolean;test:boolean;refunded:number;disputed:boolean;cancelled?:boolean;fee?:number;review?:string};
function add(s:State,p:Payment,now:string,amount:number,kind:string,account=p.account){s.entries.push({id:uid(),at:now,date:businessDay(now,s.settings.timezone),cycleId:p.cycleId,memberId:p.memberId,obligationSessionId:p.sessionId,kind,account,amount,memo:`${p.provider} · ${p.id}`,actor:'payment-provider',relatedId:p.id});}
export function observePayment(original:State,id:string,o:Observation,now=new Date().toISOString()):State{
 const s=structuredClone(original),p=s.payments?.find(p=>p.id===id);check(p,'Paiement introuvable.','Payment not found.',404);
 const previousStatus=p.status,previousRefund=p.refunded;
 check(p.providerId===o.providerId&&p.amount===o.amount&&o.currency.toUpperCase()==='USD'&&p.test===o.test,'La réponse du prestataire ne correspond pas à la demande.','Provider response does not match the request.',409);
 check(Number.isSafeInteger(o.refunded)&&o.refunded>=0&&o.refunded<=p.amount,'Montant de remboursement incohérent.','Inconsistent refund amount.');
 if(o.captureId)p.captureId=o.captureId;p.updatedAt=now;p.error=o.review;if(o.fee!==undefined){check(Number.isSafeInteger(o.fee)&&o.fee>=0&&o.fee<=p.amount,'Frais incohérents.','Invalid fee.');p.fee=o.fee;}
 if(p.test){p.status=o.paid?'test_paid':o.cancelled?'cancelled':'pending';if(p.status!==previousStatus)p.alertVersion=(p.alertVersion||0)+1;return s;}
 if((o.paid||p.unallocated!==undefined)&&!p.credited&&p.sessionId&&['contribution','gold'].includes(p.kind)){
  const c=s.cycles.find(c=>c.id===p.cycleId),m=c?.participants?.find(v=>v.memberId===p.memberId)??s.members.find(v=>v.id===p.memberId);
  const due=p.kind==='gold'?s.settings.goldPerAge:Math.round((c?.amount||0)*(m?.shares||0));
  const posted=s.entries.filter(e=>e.memberId===p.memberId&&e.kind===p.kind&&(e.sessionId===p.sessionId||e.obligationSessionId===p.sessionId)).reduce((n,e)=>n+e.amount,0);
  if(p.unallocated!==undefined||posted+p.amount>due){
   const delta=p.amount-Math.max(o.refunded,p.refunded)-(p.unallocated||0);
   if(delta)add(s,p,now,delta,'unallocated','processor_review');
   p.unallocated=(p.unallocated||0)+delta;p.refunded=Math.max(o.refunded,p.refunded);
   p.error='Excédent à rapprocher / Excess under review';p.status=p.unallocated?'paid':'refunded';
   if(delta){p.alertVersion=(p.alertVersion||0)+1;s.audit.push({id:uid(),at:now,actor:'payment-provider',action:'paymentExcess',detail:JSON.stringify({id,delta})});}
   return s;
  }
 }
 if(o.paid&&!p.credited){
  // An actual provider capture credits the obligation once. The funds remain reserved until bank reconciliation.
  add(s,p,now,p.amount,p.kind);add(s,p,now,-p.amount,'processor_hold');
  if(p.kind==='membership')add(s,p,now,p.amount,'membership_tracking','membership_paid');
  p.credited=true;p.status='paid';if(p.kind==='fine'){const f=s.fines.find(f=>f.id===p.fineId);if(f)f.paid+=p.amount;}queueReceipt(s,p,now);
 }
 if(p.credited){
  const delta=Math.max(p.refunded,o.refunded)-p.refunded;
  if(delta){add(s,p,now,-delta,p.kind);if(!p.settled)add(s,p,now,delta,'processor_hold_release');if(p.kind==='membership')add(s,p,now,-delta,'membership_tracking','membership_paid');p.refunded+=delta;if(p.kind==='fine'){const f=s.fines.find(f=>f.id===p.fineId);if(f)f.paid=Math.max(0,f.paid-delta);}}
  // A dispute freezes the unrefunded funds. Closed reports stay immutable; adjustments use today's ledger.
  if(p.settled&&o.disputed&&!p.disputed)add(s,p,now,-(p.amount-p.refunded),'processor_dispute_hold');
  if(p.settled&&!o.disputed&&p.disputed){const held=-s.entries.filter(e=>e.relatedId===p.id&&['processor_dispute_hold','processor_dispute_release'].includes(e.kind)).reduce((a,e)=>a+e.amount,0);if(held)add(s,p,now,held,'processor_dispute_release');}
  p.disputed=o.disputed;p.status=o.disputed?'disputed':p.refunded?'refunded':'paid';
 }else if(o.cancelled)p.status='cancelled';else p.status='pending';
 if(p.status!==previousStatus||p.refunded!==previousRefund)p.alertVersion=(p.alertVersion||0)+1;
 s.audit.push({id:uid(),at:now,actor:'payment-provider',action:'paymentReconciled',detail:JSON.stringify({id:p.id,status:p.status,captureId:p.captureId,refunded:p.refunded,test:p.test})});return s;
}
export function settlePayment(original:State,actor:Member,id:string,reference:string,now=new Date().toISOString()):State{
 const s=structuredClone(original),p=s.payments?.find(p=>p.id===id);check(['president','treasurer','financial_secretary'].includes(actor.role),'Accès trésorerie requis.','Treasury access required.',403);
 check(p&&p.credited&&!p.test&&!p.settled&&!p.disputed&&!p.error,'Paiement non rapprochable.','Payment cannot be settled.');check(typeof reference==='string'&&reference.trim().length>=8&&reference.length<=250,'Référence du versement bancaire requise.','Bank settlement reference required.');
 check(p.fee!==undefined,'Les frais du prestataire doivent être confirmés.','Provider fees must be confirmed.');const released=p.amount-p.refunded;
 check(balance(s,'association')+(p.account==='association'?released:0)>=p.fee,'La caisse de gestion doit couvrir les frais du prestataire.','The management fund must cover the provider fees.');
 add(s,p,now,released,'processor_hold_release');if(p.fee)add(s,p,now,-p.fee,'processing_fee','association');p.settled=true;p.settlementRef=reference.trim();p.updatedAt=now;
 s.audit.push({id:uid(),at:now,actor:actor.id,action:'bankSettlement',detail:JSON.stringify({id,reference,fee:p.fee})});return s;
}
