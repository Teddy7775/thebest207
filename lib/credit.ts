import { type State,type Member,activeCycle,creditedTo,nextDue,balance,businessDay,check,text,uid,applyAction } from './domain.ts';

export type CreditPolicy={id:string;goldPercent:number;tontinePercent:number;validDays:number;cashReserve:number;adoptedAt:string;adoptedBy:string;reference:string};
export type CreditVerification={id:string;memberId:string;cycleId:string;at:string;by:string;reference:string;goldOwned:number;goldBlocked:number;externalDebt:number;legacyArrears:number;futureTontineNet:number;hasBenefited:boolean;expected:number;onTime:number;entryIds:string[]};
export type LoanIntention={id:string;memberId:string;amount:number;interestMode?:'withheld'|'added';purpose:string;repaymentPlan:string;at:string;status:'submitted'|'information'|'forwarded'|'declined'|'withdrawn';assessment:CreditAssessment;decision?:string;decidedAt?:string;decidedBy?:string;loanId?:string};
import {marketLiquidity} from './gold-operations.ts';
export type CreditAssessment={at:string;cycleId:string;verifiedAt:string|null;policyAdopted:boolean;goldOwned:number|null;goldBlocked:number|null;goldAvailable:number|null;hasBenefited:boolean;tontineEligible:number|null;existingDebt:number|null;arrears:number|null;expected:number|null;onTime:number|null;fidelity:number|null;coveredAmount:number|null;collateralLimit:number|null;fundLimit:number|null;estimatedPrincipal:number|null;capacity:number;due:string|null;blockers:string[]};
export const proposedCreditPolicy:CreditPolicy={id:'proposal',goldPercent:80,tontinePercent:50,validDays:30,cashReserve:0,adoptedAt:'',adoptedBy:'',reference:''};
export const creditMessages:Record<string,[string,string]>={
 policy:['La politique de couverture doit être adoptée par le bureau.','The committee must adopt the coverage policy.'],
 verification:['Les avoirs et toutes les cotisations doivent être vérifiés pour ce cycle.','Holdings and all contributions must be verified for this cycle.'],
 stale:['La vérification financière doit être actualisée.','The financial verification needs updating.'],
 history:['Historique de cotisations insuffisant pour calculer la régularité.','Insufficient contribution history to calculate payment reliability.'],
 arrears:['Des cotisations ou sanctions restent échues et impayées.','Contributions or penalties are overdue.'],
 loan:['Un prêt ou une demande de prêt est déjà en cours.','A loan or loan request is already outstanding.'],
 cycle:['Un cycle actif et sa prochaine AGE sont nécessaires au déblocage.','An active cycle and its next AGE are required for disbursement.'],
 funds:['Les liquidités disponibles du Money Market ne permettent pas ce prêt.','Available Money Market cash does not support this loan.'],
 collateral:['La couverture disponible ne permet pas un nouveau prêt.','Available security does not cover a new loan.'],
 inactive:['Le dossier doit être actif.','The membership must be active.']
};
const moneyValue=(v:unknown)=>{check(typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=100000000,'Montant invalide (centimes entiers positifs ou nuls).','Invalid amount (nonnegative integer cents).');return v;};
export const creditScope=(s:State)=>activeCycle(s)?.id||s.sourceCycleId||'';
export function principalWithin(cover:number){return Math.max(0,Math.floor(cover));}

export function creditAssessment(s:State,memberId:string,now=new Date().toISOString(),excludeLoanId?:string):CreditAssessment{
 const day=businessDay(now,s.settings.timezone),cycle=activeCycle(s),scope=creditScope(s),m=s.members.find(m=>m.id===memberId),policy=s.creditPolicy||proposedCreditPolicy,v=s.creditVerifications?.find(v=>v.memberId===memberId&&v.cycleId===scope),blockers:string[]=[];
 const hasBenefited=!!v?.hasBenefited||s.entries.some(e=>e.memberId===memberId&&e.cycleId===scope&&e.kind==='payout'&&e.amount<0)||!!s.sourcePayouts?.some(p=>p.memberId===memberId&&(p.cycleId===scope||!!cycle&&p.date>=cycle.start&&p.date<=cycle.end)&&p.date<=day&&p.amount>0);
 const due=cycle?.status==='active'?nextDue(s,day):null;
 if(!policy.adoptedAt)blockers.push('policy');if(!m?.active)blockers.push('inactive');if(!cycle||!due||cycle.takeover?.tontineReview)blockers.push('cycle');
 const fundLimit=marketLiquidity(s).available;
 const result:CreditAssessment={at:now,cycleId:scope,verifiedAt:v?.at||null,policyAdopted:!!policy.adoptedAt,goldOwned:null,goldBlocked:null,goldAvailable:null,hasBenefited,tontineEligible:null,existingDebt:null,arrears:null,expected:null,onTime:null,fidelity:null,coveredAmount:null,collateralLimit:null,fundLimit,estimatedPrincipal:null,capacity:0,due:due||null,blockers};
 if(!v){blockers.push('verification');return result;}
 if(Date.parse(now)-Date.parse(v.at)>policy.validDays*86400000||Date.parse(v.at)>Date.parse(now))blockers.push('stale');
 const seen=new Set(v.entryIds),delta=s.entries.filter(e=>e.memberId===memberId&&!seen.has(e.id)),goldDelta=delta.filter(e=>e.account==='gold'&&!['loan_disbursement','loan_principal','interest_withholding_transfer'].includes(e.kind)).reduce((a,e)=>a+e.amount,0);
 const owned=Math.max(0,v.goldOwned+goldDelta),available=Math.max(0,owned-v.goldBlocked),tontine=hasBenefited?0:v.futureTontineNet;
 const currentLoans=s.loans.filter(l=>l.memberId===memberId&&l.id!==excludeLoanId&&['active','pending'].includes(l.status));
 const debt=v.externalDebt+currentLoans.reduce((a,l)=>a+Math.max(0,l.principal+l.interest-l.paid),0);
 let expected=v.expected,onTime=v.onTime,arrears=v.legacyArrears+s.fines.filter(f=>f.memberId===memberId&&!f.waived&&f.due<day).reduce((a,f)=>a+Math.max(0,f.amount-f.paid),0);
 // The signed baseline covers every obligation up to its verification day. New scheduled GOLD/tontine obligations are derived from the ledger.
 const participant=cycle?.participants?.find(p=>p.memberId===memberId);const shares=participant?.shares??m?.shares??0;
 if(cycle&&(!cycle.participants||participant))for(const meeting of cycle.sessions.filter(x=>x.date>businessDay(v.at,s.settings.timezone)&&x.date<day)){
  const kind=meeting.type==='age'?'gold':'contribution',required=meeting.type==='age'?s.settings.goldPerAge:cycle.amount*shares;
  const receipts=s.entries.filter(e=>e.memberId===memberId&&e.kind===kind&&creditedTo(e,meeting.id));
  const paid=Math.max(0,receipts.reduce((a,e)=>a+e.amount,0));expected+=required;onTime+=Math.max(0,Math.min(required,receipts.filter(e=>e.date<=meeting.date).reduce((a,e)=>a+e.amount,0)));arrears+=Math.max(0,required-paid);
 }
 const fidelity=expected>0?Math.min(10000,Math.floor(onTime*10000/expected)):0;
 const covered=Math.floor((Math.floor(available*policy.goldPercent/100)+Math.floor(tontine*policy.tontinePercent/100))*fidelity/10000);
 const collateralLimit=Math.max(0,covered-debt),estimated=Math.min(collateralLimit,fundLimit);
 if(!expected)blockers.push('history');if(arrears>0)blockers.push('arrears');if(currentLoans.length)blockers.push('loan');if(!fundLimit)blockers.push('funds');if(!collateralLimit)blockers.push('collateral');
 return {...result,goldOwned:owned,goldBlocked:v.goldBlocked,goldAvailable:available,tontineEligible:tontine,existingDebt:debt,arrears,expected,onTime,fidelity,coveredAmount:covered,collateralLimit,estimatedPrincipal:estimated,capacity:blockers.length?0:estimated};
}
export function requireCredit(s:State,memberId:string,amount:number,now:string,excludeLoanId?:string){
 const a=creditAssessment(s,memberId,now,excludeLoanId);check(!a.blockers.length&&amount<=a.capacity,'Prêt hors capacité vérifiée. Consultez l’analyse de capacité et actualisez le dossier.','Loan exceeds verified capacity. Review the capacity assessment and update the profile.');return a;
}
export function applyCreditAction(original:State,actorId:string,action:string,p:any,now=new Date().toISOString()):State{
 let s=structuredClone(original);const actor=s.members.find(m=>m.id===actorId);check(actor?.active,'Accès membre requis.','Member access required.',403);const finance=['president','treasurer','financial_secretary','investment_director'].includes(actor.role);
 if(action==='setCreditPolicy'){
  check(actor.role==='president','Présidence requise.','President required.',403);check(p.confirm===true,'Validation explicite requise.','Explicit approval required.');
  check([p.goldPercent,p.tontinePercent].every(v=>Number.isInteger(v)&&v>=0&&v<=100)&&Number.isInteger(p.validDays)&&p.validDays>=1&&p.validDays<=90,'Ratios (0–100 %) ou durée de vérification (1–90 jours) invalides.','Invalid ratios (0–100%) or verification period (1–90 days).');
  s.creditPolicy={id:uid(),goldPercent:p.goldPercent,tontinePercent:p.tontinePercent,validDays:p.validDays,cashReserve:moneyValue(p.cashReserve),reference:text(p.reference,500),adoptedAt:now,adoptedBy:actor.id};
 }else if(action==='verifyCredit'){
  check(finance&&p.memberId!==actor.id,'Vérification financière indépendante requise.','Independent financial verification required.',403);const m=s.members.find(m=>m.id===p.memberId);check(m,'Membre inconnu.','Unknown member.');check(p.complete===true,'Confirmez le rapprochement des avoirs et de toutes les cotisations.','Confirm reconciliation of holdings and all contributions.');check(p.cycleId===creditScope(s)&&!!p.cycleId,'Actualisez le cycle du dossier.','Refresh the profile cycle.',409);
  const v:CreditVerification={id:uid(),memberId:m.id,cycleId:p.cycleId,at:now,by:actor.id,reference:text(p.reference,1000),goldOwned:moneyValue(p.goldOwned),goldBlocked:moneyValue(p.goldBlocked),externalDebt:moneyValue(p.externalDebt),legacyArrears:moneyValue(p.legacyArrears),futureTontineNet:moneyValue(p.futureTontineNet),hasBenefited:!!p.hasBenefited,expected:moneyValue(p.expected),onTime:moneyValue(p.onTime),entryIds:s.entries.filter(e=>e.memberId===m.id).map(e=>e.id)};
  check(v.goldBlocked<=v.goldOwned&&v.onTime<=v.expected,'Montants bloqués ou cotisations à l’heure incohérents.','Inconsistent blocked amounts or on-time contributions.');
  const current=creditAssessment(s,m.id,now);v.hasBenefited=v.hasBenefited||current.hasBenefited;if(v.hasBenefited)v.futureTontineNet=0;
  s.creditVerifications=(s.creditVerifications||[]).filter(x=>!(x.memberId===m.id&&x.cycleId===v.cycleId));s.creditVerifications.push(v);
 }else if(action==='loanIntention'){
  check(!p.memberId||p.memberId===actor.id,'Vous pouvez déposer uniquement votre intention personnelle.','You may submit only your own intention.',403);check(p.accept===true,'Confirmez la demande et l’échéance de remboursement.','Confirm the request and repayment deadline.');
  check(!(s.loanIntentions||[]).some(i=>i.memberId===actor.id&&['submitted','information'].includes(i.status)),'Une intention est déjà à l’étude.','An intention is already under review.',409);
  const interestMode=p.interestMode??'withheld';check(['withheld','added'].includes(interestMode),'Mode d’intérêt invalide.','Invalid interest option.');const amount=moneyValue(p.amount);check(amount>0,'Indiquez un montant positif.','Enter a positive amount.');
  const i:LoanIntention={id:uid(),memberId:actor.id,amount,interestMode,purpose:text(p.purpose,1000),repaymentPlan:text(p.repaymentPlan,1000),at:now,status:'submitted',assessment:creditAssessment(s,actor.id,now)};
  s.loanIntentions=s.loanIntentions||[];s.loanIntentions.push(i);
 }else if(action==='reviewIntention'){
  const i=s.loanIntentions?.find(i=>i.id===p.id);check(i&&['submitted','information'].includes(i.status),'Intention introuvable ou déjà traitée.','Intention missing or already processed.');
  check(p.decision==='withdrawn'?i.memberId===actor.id:finance&&i.memberId!==actor.id,'Décision indépendante du bureau requise.','An independent committee decision is required.',403);
  check(['information','declined','forwarded','withdrawn'].includes(p.decision),'Décision invalide.','Invalid decision.');const note=text(p.note,500);
  if(p.decision==='forwarded'){s=applyAction(s,actor.id,'requestLoan',{memberId:i.memberId,amount:i.amount,interestMode:i.interestMode,security:note},now);}
  const q=s.loanIntentions!.find(x=>x.id===i.id)!;q.status=p.decision;q.decision=note;q.decidedAt=now;q.decidedBy=actor.id;if(p.decision==='forwarded')q.loanId=s.loans.at(-1)!.id;
  if(p.decision!=='withdrawn')s.notices.push({id:uid(),to:[i.memberId],subject:'Votre intention de prêt / Your loan intention',body:note,channel:'inapp',status:'published',at:now,scheduledFor:businessDay(now,s.settings.timezone),readBy:[]});
 }else check(false,'Action inconnue.','Unknown action.');
 s.audit.push({id:uid(),at:now,actor:actor.id,action,detail:JSON.stringify(p).slice(0,4000)});return s;
}
