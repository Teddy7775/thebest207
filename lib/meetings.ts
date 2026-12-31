import {allow} from './permissions.ts';
import {meetingTontine} from './tontine.ts';
import {byTurn,ranks} from './beneficiary-order.ts';
import {activeCycle,applyAction,businessDay,check,cycleParticipants,outstanding,paidContribution,uid} from './domain.ts';
import type {State,Entry,Session,Cycle} from './domain.ts';
export const meetingKinds=['contribution','gold','savings','repayment','fine','membership','death','operating','bureau','age_budget','replenishment','other_income'] as const;
export type MeetingKind=typeof meetingKinds[number];
export function parseAmount(value:string){const v=value.trim().replace(',','.');if(!v)return 0;check(/^\d+(\.\d{1,2})?$/.test(v),'Saisissez un montant positif avec deux décimales maximum.','Enter a positive amount with at most two decimals.');const [a,b='']=v.split('.');const n=Number(a)*100+Number(b.padEnd(2,'0'));check(Number.isSafeInteger(n)&&n<=100000000,'Montant trop élevé.','Amount too large.');return n;}
const incoming=new Set(['contribution','gold','savings','fine','membership','death','operating','bureau','age_budget','replenishment','other_income','loan_principal','loan_interest']);
const outgoing=new Set(['expense','social','payout','savings_withdrawal','loan_disbursement']);
export function meetingTotals(entries:Entry[]){return {totalIn:entries.filter(e=>incoming.has(e.kind)&&!e.relatedId?.startsWith('withheld:')).reduce((a,e)=>a+e.amount,0),totalOut:entries.filter(e=>outgoing.has(e.kind)).reduce((a,e)=>a-e.amount,0)};}
export function meetingSnapshot(s:State,c:Cycle,x:Session){const entries=s.entries.filter(e=>(e.sessionId===x.id||e.obligationSessionId===x.id)&&e.account!=='membership_paid');return {negativeBalance:x.type==='ordinary'&&meetingTontine(s,c,x).remaining<0,inTransit:-entries.filter(e=>e.kind.startsWith('processor_hold')).reduce((n,e)=>n+e.amount,0),tontine:x.type==='ordinary'?meetingTontine(s,c,x):undefined,rows:byTurn(c,cycleParticipants(s,c)).map(m=>({id:m.id,ranks:ranks(c,m.id),name:m.name,code:m.memberCode||m.id,shares:m.shares,attendance:x.attendance[m.id]?.status||'',expected:x.type==='ordinary'?c.amount*m.shares:s.settings.goldPerAge,credited:x.type==='ordinary'?paidContribution(s,x.id,m.id):s.entries.filter(e=>e.memberId===m.id&&e.kind==='gold'&&(e.sessionId===x.id||e.obligationSessionId===x.id)).reduce((a,e)=>a+e.amount,0),received:meetingTotals(entries.filter(e=>e.memberId===m.id)).totalIn})),beneficiaries:structuredClone(x.beneficiaries),...meetingTotals(entries)};}
// A whole sheet save is one optimistic-concurrency transaction. Any failing cell rolls it all back.
export function applyMeetingBatch(original:State,actorId:string,p:any,now:string):State{
 const c=activeCycle(original),x=c?.sessions.find(x=>x.id===p.sessionId),actor=original.members.find(m=>m.id===actorId&&m.active);
 check(actor,'Accès bureau requis.','Committee access required.',403);allow(original,actor,['treasury','market','meetings'],now); // Every cell is checked again below.
 check(c?.status==='active'&&x&&x.status==='planned'&&x.date<=businessDay(now,original.settings.timezone),'Sélectionnez une séance ouverte dont la date est atteinte.','Choose an open meeting whose date has been reached.');
 const hasNotes=p.notes!==undefined;
 if(hasNotes)check(typeof p.notes==='string'&&p.notes.length<=10000,'Notes invalides.','Invalid notes.');
 check(Array.isArray(p.rows)&&(p.rows.length>0||hasNotes&&p.notes!==x.notes)&&p.rows.length<=250&&new Set(p.rows.map((r:any)=>r.memberId)).size===p.rows.length,'Lignes invalides ou dupliquées.','Invalid or duplicate rows.');
 let s=hasNotes?applyAction(original,actorId,'notes',{sessionId:x.id,notes:p.notes},now):original;const roster=new Set(cycleParticipants(original,c).map(m=>m.id));
 for(const row of p.rows){check(roster.has(row.memberId),'Membre non inscrit au cycle.','Member not enrolled in cycle.');check(Array.isArray(row.payments)&&row.payments.length<=meetingKinds.length,'Versements invalides.','Invalid payments.');check(new Set(row.payments.map((v:any)=>v.kind)).size===row.payments.length,'Colonne dupliquée.','Duplicate column.');check(row.attendance||row.payments.length,'Ligne vide.','Empty row.');
  if(row.attendance)s=applyAction(s,actorId,'attendance',{sessionId:x.id,memberId:row.memberId,status:row.attendance.status,arrival:row.attendance.arrival,reason:row.attendance.reason},now);
  for(const payment of row.payments){check(meetingKinds.includes(payment.kind),'Colonne inconnue.','Unknown column.');check(Number.isSafeInteger(payment.amount)&&payment.amount>0&&payment.amount<=100000000,'Montant invalide.','Invalid amount.');
   if(payment.kind==='other_income')check(typeof row.memo==='string'&&row.memo.trim().length>=3,'Indiquez le motif de la recette diverse.','Describe the miscellaneous receipt.');
   const payload={memberId:row.memberId,sessionId:x.id,amount:payment.amount,memo:String(row.memo||'Feuille de séance / Meeting sheet').slice(0,500),method:'cash',denominationConfirmed:p.denominationConfirmed===true};
   if(payment.kind==='repayment'){const loans=s.loans.filter(l=>l.memberId===row.memberId&&l.status==='active');check(loans.length===1,'Un seul prêt actif est requis pour cette ligne.','Exactly one active loan is required for this row.');s=applyAction(s,actorId,'repayLoan',{...payload,id:loans[0].id},now);}
   else if(payment.kind==='fine'){let remaining=payment.amount;const fines=s.fines.filter(f=>f.memberId===row.memberId&&!f.waived&&f.amount>f.paid).sort((a,b)=>a.due.localeCompare(b.due)||a.id.localeCompare(b.id));check(fines.reduce((a,f)=>a+f.amount-f.paid,0)>=remaining,'Le paiement dépasse les sanctions dues.','Payment exceeds outstanding penalties.');for(const f of fines){if(!remaining)break;const amount=Math.min(remaining,f.amount-f.paid);s=applyAction(s,actorId,'finePayment',{...payload,id:f.id,amount},now);remaining-=amount;}}
   else s=applyAction(s,actorId,'receipt',{...payload,kind:payment.kind},now);
  }
 }
 s.audit.push({id:uid(),at:now,actor:actorId,action:'meetingBatch',detail:JSON.stringify({sessionId:x.id,notesUpdated:hasNotes,members:p.rows.map((r:any)=>r.memberId),total:p.rows.reduce((a:number,r:any)=>a+r.payments.reduce((a:number,v:any)=>a+v.amount,0),0)})});return s;
}
export function csvCell(value:unknown){let v=String(value??'');if(/^[\s]*[=+\-@]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"';}
