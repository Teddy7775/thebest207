import {withheldFee} from './charter.ts';
import type {Loan,State} from './domain.ts';

// Each period started after the due date bears 5% of the principal still owed.
// Kept apart from the original debt, so late interest never bears interest.
export type LateCharge={from:string;principal:number;amount:number};
export type LateRule={reference:string;by:string;at:string;from:string};
export const lateCharged=(l:Loan)=>(l.late||[]).reduce((n,v)=>n+v.amount,0);
export const lateOwed=(l:Loan)=>lateCharged(l)-(l.latePaid||0);
export const baseOwed=(l:Loan)=>l.principal+l.interest-l.paid;
export const principalOwed=(l:Loan)=>l.principal-Math.floor(l.paid*l.principal/(l.principal+l.interest));

// Runs whenever the state is read or changed. Every period is charged once,
// before a later repayment can alter the principal it is based on.
export function accrueLateInterest(s:State,day:string,now:string){
 const rule=s.settings.lateInterest;
 if(!rule)return s;
 const assemblies=[...new Set(s.cycles.flatMap(c=>c.sessions).filter(x=>x.type==='age').map(x=>x.date))].sort();
 for(const l of s.loans){
  if(l.status!=='active'||l.due>=day||!s.defaults?.some(d=>d.loanId===l.id&&d.status==='confirmed'))continue;
  for(const from of [l.due,...assemblies.filter(d=>d>l.due)]){
   const principal=principalOwed(l);
   if(from>=day||from<rule.from||!principal||l.late?.some(v=>v.from===from))continue;
   const amount=withheldFee(principal);
   (l.late??=[]).push({from,principal,amount});
   s.notices.push({id:'late-'+l.id+'-'+from,to:[l.memberId],category:'personal',channel:'inapp',status:'published',at:now,scheduledFor:day,readBy:[],
    subject:'Intérêts de retard / Late interest',body:`Période commencée le ${from} / Period started ${from}: ${(amount/100).toFixed(2)} USD (5 % de / of ${(principal/100).toFixed(2)} USD).`});
  }
 }
 return s;
}
