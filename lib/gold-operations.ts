import {goldPool} from './charter.ts';
import {activeCycle,allocate,balance,businessDay,dateAdd,check,cycleParticipants,text,uid,type State,type Member,type Entry} from './domain.ts';
export type GoldBasis={pending?:boolean;approvedBy?:string;approvedAt?:string;rejected?:boolean;id:string;memberId:string;amount:number;asOf:string;at:string;by:string;reference:string;entryIds:string[]};
export type GoldSettlement={id:string;cycleId:string;sessionId:string;date:string;at:string;by:string;reference:string;receiptIds:string[];interest:number;pool:number;fee:number;capital:number;deployed:number;weights:{id:string;amount:number;gold?:number;savings?:number}[];allocations:{id:string;amount:number}[];savingsPool?:number;savingsAllocations?:{id:string;amount:number}[]};
const ownedKinds=new Set(['gold','gold_withdrawal','gold_seizure','dividend']);
const savingsKinds=['savings','savings_withdrawal','savings_interest'];
export function goldHolding(s:State,id:string,date:string):number|null{
 const b=(s.goldBases||[]).filter(b=>!b.pending&&!b.rejected&&b.memberId===id&&b.asOf<=date).sort((a,b)=>b.asOf.localeCompare(a.asOf)||b.at.localeCompare(a.at))[0];
 if(!b&&s.members.find(m=>m.id===id)?.sourceKey)return null;
 const seen=new Set(b?.entryIds||[]);return (b?.amount||0)+s.entries.filter(e=>e.memberId===id&&e.date<=date&&!seen.has(e.id)&&ownedKinds.has(e.kind)).reduce((a,e)=>a+e.amount,0);
}
export function savingsHolding(s:State,id:string,day:string){
 return s.entries.reduce((a,e)=>e.memberId===id&&e.date<=day&&e.account==='savings'&&savingsKinds.includes(e.kind)?a+e.amount:a,0);
}
export function marketHolding(s:State,id:string,day:string){
 const gold=goldHolding(s,id,day),savings=savingsHolding(s,id,day);
 return {id,gold,savings,amount:gold===null||gold<0||savings<0?null:gold+savings};
}
export function marketLiquidity(s:State){
 const reserved=s.proposals.filter(p=>p.kind==='savings_withdrawal'&&p.status==='pending').reduce((n,p)=>n+p.amount,0);
 const reserve=s.creditPolicy?.cashReserve||0;
 const gold=balance(s,'gold'),savings=balance(s,'savings');
 const savingsOnly=s.settings.loanFunding?.source==='savings';
 const availableGold=savingsOnly?0:Math.max(0,gold-reserve),availableSavings=Math.max(0,savings-reserved);
 return {gold,savings,reserve,reserved,availableGold,availableSavings,available:savingsOnly?availableSavings:Math.max(0,gold+savings-reserve-reserved),savingsOnly};
}
export function savingsReturned(l:{savingsFinanced?:number;principal:number},paidPrincipal:number){
 return Number(BigInt(l.savingsFinanced||0)*BigInt(paidPrincipal)/BigInt(l.principal));
}
// Members whose savings were lent earn the 4 points on that part of the loan.
function saversAt(s:State,at:string){
 const limit=Date.parse(at),held=new Map<string,number>();
 for(const e of s.entries)if(e.memberId&&e.account==='savings'&&savingsKinds.includes(e.kind)&&Date.parse(e.at)<=limit)held.set(e.memberId,(held.get(e.memberId)||0)+e.amount);
 return [...held].map(([id,amount])=>({id,amount})).filter(w=>w.amount>0);
}
export function goldPeriodPreview(s:State,sessionId:string){
 const c=activeCycle(s),x=c?.sessions.find(x=>x.id===sessionId&&x.type==='age');check(c&&x,'AGE requise.','AGE required.');
 const used=new Set((s.goldSettlements||[]).flatMap(v=>v.receiptIds));const legacy=new Set(s.loans.filter(l=>l.distributed).map(l=>l.id));
 const dates=s.cycles.flatMap(c=>c.sessions).filter(v=>v.type==='age').map(v=>v.date).sort();
 const loans=new Map(s.loans.map(l=>[l.id,l]));
 const eligible=(e:Entry)=>{
  const loan=loans.get(e.loanId||'');
  // Withholding belongs to the new term even if a renewal was paid at the preceding AGE.
  if(loan?.interestMode==='withheld')return loan.due===x.date;
  return dates.find(d=>d>=e.date&&!s.goldSettlements?.some(v=>v.date===d))===x.date;
 };
 const receipts=s.entries.filter(e=>e.kind==='loan_interest'&&e.account==='interest_pending'&&e.amount>0&&e.date<=x.date&&eligible(e)&&!used.has(e.id)&&!legacy.has(e.loanId||''));
 const interest=receipts.reduce((n,e)=>n+e.amount,0),pool=goldPool(interest),fee=interest-pool;
 const lent=new Map<string,number>();
 for(const e of receipts){
  const l=loans.get(e.loanId||'');
  if(l?.savingsFinanced&&l.approvedAt&&saversAt(s,l.approvedAt).length)lent.set(l.id,(lent.get(l.id)||0)+Math.round(e.amount*l.savingsFinanced/l.principal));
 }
 const parts=pool?allocate(pool,[{id:'gold',amount:interest-[...lent.values()].reduce((a,n)=>a+n,0)},...[...lent].map(([id,amount])=>({id:'loan:'+id,amount}))]):[];
 const goldPart=parts.find(v=>v.id==='gold')?.amount||0,savers=new Map<string,number>();
 for(const v of parts)if(v.id!=='gold'&&v.amount)for(const w of allocate(v.amount,saversAt(s,loans.get(v.id.slice(5))!.approvedAt!)))savers.set(w.id,(savers.get(w.id)||0)+w.amount);
 const savingsAllocations=[...savers].map(([id,amount])=>({id,amount})).filter(v=>v.amount>0);
 const holdings=s.members.map(m=>{const v=marketHolding(s,m.id,dateAdd(x.date,-1));return {...v,amount:v.gold!==null&&v.gold>=0?v.gold:null};});
 const unresolved=new Set((s.payments||[]).filter(v=>v.kind==='gold'&&v.credited&&(!v.settled||v.disputed)&&(v.refunded||0)<v.amount&&(v.sessionDate||v.createdAt.slice(0,10))<x.date).map(v=>v.memberId));
 const missing=goldPart?holdings.filter(w=>w.amount===null||unresolved.has(w.id)||s.goldBases?.some(b=>b.pending&&b.memberId===w.id&&b.asOf<x.date)).map(w=>w.id):[];
 const weights=holdings.filter(w=>w.amount!==null&&w.amount>0).map(w=>({id:w.id,amount:w.amount!,gold:w.gold!,savings:w.savings})),capital=weights.reduce((a,w)=>a+w.amount,0);
 const deployed=s.loans.filter(l=>l.due===x.date&&l.approvedAt).reduce((n,l)=>n+l.principal-(l.savingsFinanced||0),0);
 return {goldPart,savingsPool:pool-goldPart,savingsAllocations,cycleId:c.id,sessionId:x.id,date:x.date,receipts,interest,pool,fee,weights,capital,deployed,missing,allocations:!missing.length&&goldPart&&capital?allocate(goldPart,weights):[]};
}
export function settleGoldPeriod(s:State,actor:Member,sessionId:string,reference:string,now:string){
 check(['president','treasurer','financial_secretary','investment_director'].includes(actor.role),'Accès financier requis.','Finance access required.',403);
 const p=goldPeriodPreview(s,sessionId),c=activeCycle(s)!,x=c.sessions.find(x=>x.id===sessionId)!;
 check(x.status==='planned'&&x.date<=businessDay(now,s.settings.timezone),'AGE ouverte et échue requise.','An open AGE whose date has been reached is required.');
 check(!(s.goldSettlements||[]).some(v=>v.date>=x.date),'Période déjà répartie.','Period already distributed.');
 check(!p.missing.length,'Vérifiez les soldes GOLD et les paiements en attente avant la répartition.','Verify GOLD and unsettled payments before distribution.');
 check(!p.goldPart||p.capital>0,'Avoirs GOLD insuffisants.','No GOLD holdings.');check(balance(s,'interest_pending')>=p.interest,'Les intérêts encaissés ne sont pas disponibles.','Collected interest is not available.');
 const unallocated=s.entries.some(e=>e.kind==='loan_interest'&&e.account==='interest_pending'&&e.amount>0&&e.date<x.date&&!s.goldSettlements?.some(v=>v.receiptIds.includes(e.id))&&!p.receipts.includes(e)&&s.loans.some(l=>l.id===e.loanId&&l.due<x.date&&!l.distributed));
 check(!unallocated,'Répartissez d’abord les intérêts de la période précédente.','Allocate prior period interest first.');
 const v:GoldSettlement={id:uid(),cycleId:p.cycleId,sessionId,date:p.date,at:now,by:actor.id,reference:text(reference,500),receiptIds:p.receipts.map(e=>e.id),interest:p.interest,pool:p.pool,fee:p.fee,capital:p.capital,deployed:p.deployed,weights:p.weights,allocations:p.allocations,savingsPool:p.savingsPool,savingsAllocations:p.savingsAllocations};
 function add(kind:string,account:string,amount:number,memberId?:string){if(amount)s.entries.push({id:uid(),date:x.date,at:now,cycleId:c.id,sessionId:x.id,memberId,kind,account,amount,actor:actor.id,relatedId:v.id,memo:'Grand remboursement / GOLD · '+x.date});}
 add('interest_distribution','interest_pending',-p.interest);for(const a of p.allocations)add('dividend','gold',a.amount,a.id);for(const a of p.savingsAllocations)add('savings_interest','savings',a.amount,a.id);add('management_interest','association',p.fee);(s.goldSettlements??=[]).push(v);return v;
}
export function recordGoldBasis(s:State,actor:Member,p:any,now:string){
 check(['financial_secretary','investment_director'].includes(actor.role),'Secrétaire financier ou directeur des projets requis.','Financial secretary or project director required.',403);
 check(actor.id!==p.memberId,'Votre propre base GOLD doit être vérifiée par un autre responsable.','Another officer must verify your GOLD basis.',403);
 check(s.members.some(m=>m.id===p.memberId),'Membre inconnu.','Unknown member.');check(Number.isSafeInteger(p.amount)&&p.amount>=0,'Montant invalide.','Invalid amount.');
 const day=businessDay(now,s.settings.timezone);check(/^\d{4}-\d{2}-\d{2}$/.test(p.asOf)&&!isNaN(Date.parse(p.asOf))&&p.asOf<=day,'Date de rapprochement invalide.','Invalid reconciliation date.');
 check(!(s.goldSettlements||[]).some(v=>v.date>=p.asOf),'Une répartition clôturée couvre déjà cette date.','A closed distribution already covers that date.');check(p.confirm===true,'Confirmez le solde rapproché.','Confirm the reconciled balance.');
 check(!s.goldBases?.some(b=>b.pending&&b.memberId===p.memberId),'Une base attend déjà validation.','A balance is already pending review.');
 (s.goldBases??=[]).push({pending:true,id:uid(),memberId:p.memberId,amount:p.amount,asOf:p.asOf,at:now,by:actor.id,reference:text(p.reference,500),entryIds:s.entries.filter(e=>e.memberId===p.memberId&&e.date<=p.asOf&&ownedKinds.has(e.kind)).map(e=>e.id)});
}

export function decideBasis(s:State,actor:Member,p:any,now:string){
 const b=s.goldBases?.find(v=>v.id===p.id&&v.pending);
 check(b&&['president','financial_secretary','investment_director','treasurer'].includes(actor.role)&&actor.id!==b.by&&actor.id!==b.memberId,'Contre-validation indépendante requise.','Independent review required.',403);
 check(typeof p.approve==='boolean'&&p.confirm===true,'Décision explicite requise.','Explicit decision required.');
 if(p.approve){
  const ids=s.entries.filter(e=>e.memberId===b.memberId&&e.date<=b.asOf&&ownedKinds.has(e.kind)).map(e=>e.id);
  check(!(s.goldSettlements||[]).some(v=>v.date>=b.asOf)&&JSON.stringify(ids)===JSON.stringify(b.entryIds),'Le dossier a changé : rejetez et recommencez.','Records changed: reject and resubmit.',409);
 }
 b.pending=false;b.rejected=!p.approve;b.approvedBy=actor.id;b.approvedAt=now;
}
export function marketStatement(s:State,id:string,day=businessDay(undefined,s.settings.timezone)){
 const own=marketHolding(s,id,day),loans=s.loans.filter(l=>l.memberId===id).map(l=>({
  id:l.id,principal:l.principal,paid:l.paid,net:l.netDisbursed??(l.previousLoanId?0:l.principal),
  withheld:l.withheldInterest||0,interest:l.interest,total:l.principal+l.interest,added:l.interestMode!=='withheld'&&l.interest>0,renewed:!!l.previousLoanId,due:l.due,status:l.status,
  remaining:l.status==='active'?l.principal+l.interest-l.paid:0,late:l.status==='active'&&l.due<day
 })).reverse();
 const entries=s.entries.filter(e=>e.memberId===id&&e.date<=day&&(ownedKinds.has(e.kind)||savingsKinds.includes(e.kind)||['loan_interest','loan_principal','loan_disbursement'].includes(e.kind)));
 const ages=activeCycle(s)?.sessions.filter(x=>x.type==='age'&&x.status==='planned'&&!s.goldSettlements?.some(v=>v.sessionId===x.id)).sort((a,b)=>a.date.localeCompare(b.date))||[];
 const preview=ages.map(x=>goldPeriodPreview(s,x.id)).find(v=>v.interest||v.date>=day);
 return {...own,loans,debt:loans.reduce((n,l)=>n+l.remaining,0),
  earned:entries.reduce((a,e)=>a+(['dividend','savings_interest'].includes(e.kind)?e.amount:0),0),
  transactions:entries.map(({id,date,kind,amount})=>({id,date,kind,amount})).sort((a,b)=>b.date.localeCompare(a.date)),
  preview:preview?{date:preview.date,amount:preview.missing.length||!preview.capital&&!preview.savingsPool||own.amount===null?null:[...preview.allocations,...preview.savingsAllocations].reduce((n,a)=>a.id===id?n+a.amount:n,0)}:null};
}
export type MarketStatement=ReturnType<typeof marketStatement>;
