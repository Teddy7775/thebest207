import {goldPool} from './charter.ts';
import {activeCycle,allocate,balance,businessDay,dateAdd,check,cycleParticipants,text,uid,type State,type Member,type Entry} from './domain.ts';
export type GoldBasis={id:string;memberId:string;amount:number;asOf:string;at:string;by:string;reference:string;entryIds:string[]};
export type GoldSettlement={id:string;cycleId:string;sessionId:string;date:string;at:string;by:string;reference:string;receiptIds:string[];interest:number;pool:number;fee:number;capital:number;deployed:number;weights:{id:string;amount:number}[];allocations:{id:string;amount:number}[]};
const ownedKinds=new Set(['gold','gold_withdrawal','dividend']);
export function goldHolding(s:State,id:string,date:string):number|null{
 const b=(s.goldBases||[]).filter(b=>b.memberId===id&&b.asOf<=date).sort((a,b)=>b.asOf.localeCompare(a.asOf)||b.at.localeCompare(a.at))[0];
 if(!b&&s.members.find(m=>m.id===id)?.sourceKey)return null;
 const seen=new Set(b?.entryIds||[]);return (b?.amount||0)+s.entries.filter(e=>e.memberId===id&&e.date<=date&&!seen.has(e.id)&&ownedKinds.has(e.kind)).reduce((a,e)=>a+e.amount,0);
}
export function goldPeriodPreview(s:State,sessionId:string){
 const c=activeCycle(s),x=c?.sessions.find(x=>x.id===sessionId&&x.type==='age');check(c&&x,'AGE requise.','AGE required.');
 const used=new Set((s.goldSettlements||[]).flatMap(v=>v.receiptIds));const legacy=new Set(s.loans.filter(l=>l.distributed).map(l=>l.id));
 const receipts=s.entries.filter(e=>e.kind==='loan_interest'&&e.account==='interest_pending'&&e.amount>0&&e.date<=x.date&&!used.has(e.id)&&!legacy.has(e.loanId||''));
 const interest=receipts.reduce((n,e)=>n+e.amount,0),pool=goldPool(interest),fee=interest-pool;
 const holdings=s.members.map(m=>({id:m.id,amount:goldHolding(s,m.id,dateAdd(x.date,-1))}));const missing=interest?holdings.filter(w=>w.amount===null||w.amount<0).map(w=>w.id):[];
 const weights=holdings.filter(w=>w.amount!==null&&w.amount>0).map(w=>({id:w.id,amount:w.amount!})),capital=weights.reduce((a,w)=>a+w.amount,0);
 const deployed=s.loans.filter(l=>l.due===x.date&&l.approvedAt).reduce((n,l)=>n+l.principal,0);
 return {cycleId:c.id,sessionId:x.id,date:x.date,receipts,interest,pool,fee,weights,capital,deployed,missing,allocations:!missing.length&&pool&&capital?allocate(pool,weights):[]};
}
export function settleGoldPeriod(s:State,actor:Member,sessionId:string,reference:string,now:string){
 check(['president','treasurer','financial_secretary','investment_director'].includes(actor.role),'Accès financier requis.','Finance access required.',403);
 const p=goldPeriodPreview(s,sessionId),c=activeCycle(s)!,x=c.sessions.find(x=>x.id===sessionId)!;
 check(x.status==='planned'&&x.date<=businessDay(now,s.settings.timezone),'AGE ouverte et échue requise.','An open AGE whose date has been reached is required.');
 check(!(s.goldSettlements||[]).some(v=>v.date>=x.date),'Période déjà répartie.','Period already distributed.');
 check(!p.missing.length,'Validez les avoirs GOLD de chaque membre importé avant la répartition.','Verify every imported member’s GOLD holdings before distribution.');
 check(!p.interest||p.capital>0,'Avoirs GOLD insuffisants.','No GOLD holdings.');check(balance(s,'interest_pending')>=p.interest,'Les intérêts encaissés ne sont pas disponibles.','Collected interest is not available.');
 const v:GoldSettlement={id:uid(),cycleId:p.cycleId,sessionId,date:p.date,at:now,by:actor.id,reference:text(reference,500),receiptIds:p.receipts.map(e=>e.id),interest:p.interest,pool:p.pool,fee:p.fee,capital:p.capital,deployed:p.deployed,weights:p.weights,allocations:p.allocations};
 function add(kind:string,account:string,amount:number,memberId?:string){if(amount)s.entries.push({id:uid(),date:x.date,at:now,cycleId:c.id,sessionId:x.id,memberId,kind,account,amount,actor:actor.id,relatedId:v.id,memo:'Grand remboursement / GOLD · '+x.date});}
 add('interest_distribution','interest_pending',-p.interest);for(const a of p.allocations)add('dividend','gold',a.amount,a.id);add('management_interest','association',p.fee);(s.goldSettlements??=[]).push(v);return v;
}
export function recordGoldBasis(s:State,actor:Member,p:any,now:string){
 check(['financial_secretary','investment_director'].includes(actor.role),'Secrétaire financier ou directeur des projets requis.','Financial secretary or project director required.',403);
 check(s.members.some(m=>m.id===p.memberId),'Membre inconnu.','Unknown member.');check(Number.isSafeInteger(p.amount)&&p.amount>=0,'Montant invalide.','Invalid amount.');
 const day=businessDay(now,s.settings.timezone);check(/^\d{4}-\d{2}-\d{2}$/.test(p.asOf)&&!isNaN(Date.parse(p.asOf))&&p.asOf<=day,'Date de rapprochement invalide.','Invalid reconciliation date.');
 check(!(s.goldSettlements||[]).some(v=>v.date>=p.asOf),'Une répartition clôturée couvre déjà cette date.','A closed distribution already covers that date.');check(p.confirm===true,'Confirmez le solde rapproché.','Confirm the reconciled balance.');
 (s.goldBases??=[]).push({id:uid(),memberId:p.memberId,amount:p.amount,asOf:p.asOf,at:now,by:actor.id,reference:text(p.reference,500),entryIds:s.entries.filter(e=>e.memberId===p.memberId&&e.date<=p.asOf&&ownedKinds.has(e.kind)).map(e=>e.id)});
}
