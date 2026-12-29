import {recorders} from './roles.ts';
import {goldHolding} from './gold-operations.ts';
import {dueFor,payoutEntries} from './tontine.ts';
import {ordinary} from './beneficiary-order.ts';
import {activeCycle,balance,businessDay,cents,check,entry,outstanding,paidContribution,paidGold,repay,text,uid} from './domain.ts';
import {addMessage,defaultDossier,jointPair,type Seizure} from './dossiers.ts';
import type {Cycle,Member,Proposal,Role,State} from './domain.ts';

// A default is recorded by the project director and one finance officer. The
// debt itself is never copied here: it is always read back from the journal.
export type DefaultCase={id:string;memberId:string;kind:'loan'|'contribution';loanId?:string;items?:{cycleId:string;sessionId:string}[];amount:number;
 status:'pending'|'confirmed'|'rejected';reference:string;createdBy:string;createdAt:string;decidedBy?:string;decidedAt?:string;tontineHold?:number};
export type Arrear={memberId:string;cycleId:string;sessionId:string;date:string;kind:'contribution'|'gold';remaining:number};
const officers:Role[]=['president','financial_secretary'];
export const defaultOfficers:Role[]=[...officers,'investment_director'];
const seizure=(d:DefaultCase)=>'seizure:'+d.id;

export function contributionDue(s:State,c:Cycle,memberId:string){
 const shares=c.participants?c.participants.find(p=>p.memberId===memberId)?.shares:s.members.find(m=>m.id===memberId)?.shares;
 return Math.round(c.amount*(shares||0));
}
function shortfall(s:State,cycleId:string,sessionId:string,memberId:string){
 const c=s.cycles.find(c=>c.id===cycleId);
 return c?Math.max(0,contributionDue(s,c,memberId)-paidContribution(s,sessionId,memberId)):0;
}
// Unpaid amounts of closed meetings, oldest first. An earlier cycle appears
// only through a recorded default: its other accounts are settled.
export function arrearsOf(s:State,memberId:string):Arrear[]{
 const m=s.members.find(m=>m.id===memberId),c=activeCycle(s),rows:Arrear[]=[];
 if(!m)return rows;
 if(c&&c.status==='active'&&(!c.participants||c.participants.some(p=>p.memberId===memberId)))for(const x of c.sessions.filter(x=>x.status==='closed'&&x.date>=m.joined)){
  const remaining=x.type==='age'?s.settings.goldPerAge-paidGold(s,x.id,memberId):shortfall(s,c.id,x.id,memberId);
  if(remaining>0)rows.push({memberId,cycleId:c.id,sessionId:x.id,date:x.date,kind:x.type==='age'?'gold':'contribution',remaining});
 }
 for(const v of (s.defaults||[]).filter(d=>d.memberId===memberId&&d.status==='confirmed').flatMap(d=>d.items||[])){
  if(rows.some(r=>r.sessionId===v.sessionId))continue;
  const remaining=shortfall(s,v.cycleId,v.sessionId,memberId),x=s.cycles.find(c=>c.id===v.cycleId)?.sessions.find(x=>x.id===v.sessionId);
  if(x&&remaining>0)rows.push({memberId,...v,date:x.date,kind:'contribution',remaining});
 }
 return rows.sort((a,b)=>a.date.localeCompare(b.date));
}
export function defaultOutstanding(s:State,d:DefaultCase){
 if(d.kind==='loan'){const l=s.loans.find(l=>l.id===d.loanId);return l?.status==='active'?outstanding(l):0;}
 return (d.items||[]).reduce((n,v)=>n+shortfall(s,v.cycleId,v.sessionId,d.memberId),0);
}
export const loanDefaulted=(s:State,id:string)=>!!s.defaults?.some(d=>d.loanId===id&&d.status==='confirmed');
const advance=(s:State,sessionId:string,memberId:string)=>s.entries.reduce((n,e)=>e.kind==='deficit_advance'&&e.account==='tontine'&&e.memberId===memberId&&e.obligationSessionId===sessionId?n+e.amount:n,0);
export const defaultAdvance=(s:State,d:DefaultCase)=>(d.items||[]).reduce((n,v)=>n+advance(s,v.sessionId,d.memberId),0);

function moveAdvance(s:State,actor:Member,now:string,memberId:string,v:{cycleId:string;sessionId:string},amount:number){
 if(!amount)return;
 const base={kind:'deficit_advance',memberId,cycleId:v.cycleId,obligationSessionId:v.sessionId,memo:amount>0?'Avance du bureau / Committee advance':'Avance remboursée au bureau / Advance returned'};
 entry(s,actor,now,{...base,account:'association',amount:-amount});
 entry(s,actor,now,{...base,account:'tontine',amount});
}
function creditContribution(s:State,actor:Member,now:string,memberId:string,v:{cycleId:string;sessionId:string},amount:number,data:{memo:string;relatedId?:string;sessionId?:string}){
 entry(s,actor,now,{...data,kind:'contribution',account:'tontine',memberId,cycleId:v.cycleId,obligationSessionId:v.sessionId,amount});
 // The late payment first repays the committee's temporary advance.
 const excess=advance(s,v.sessionId,memberId)-shortfall(s,v.cycleId,v.sessionId,memberId);
 if(excess>0)moveAdvance(s,actor,now,memberId,v,-excess);
}
function cover(s:State,actor:Member,now:string,d:DefaultCase){
 let covered=0;
 for(const v of d.items||[]){
  const amount=Math.min(shortfall(s,v.cycleId,v.sessionId,d.memberId)-advance(s,v.sessionId,d.memberId),Math.max(0,balance(s,'association')));
  if(amount>0){moveAdvance(s,actor,now,d.memberId,v,amount);covered+=amount;}
 }
 return covered;
}
function recover(s:State,actor:Member,now:string,d:DefaultCase,amount:number,memo:string,sessionId?:string){
 const data={memo,relatedId:seizure(d),sessionId};
 if(d.kind==='loan'){repay(s,actor,now,s.loans.find(l=>l.id===d.loanId)!,amount,data);return;}
 for(const v of d.items||[]){
  const part=Math.min(amount,shortfall(s,v.cycleId,v.sessionId,d.memberId));
  if(part>0){creditContribution(s,actor,now,d.memberId,v,part,data);amount-=part;}
 }
}
function notify(s:State,to:string,now:string,subject:string,body:string){
 s.notices.push({id:uid(),to:[to],category:'personal',subject,body,channel:'inapp',status:'published',at:now,scheduledFor:businessDay(now,s.settings.timezone),readBy:[]});
}
const usd=(n:number)=>(n/100).toFixed(2)+' USD';

// Turns still to be paid in this cycle, the only tontine right that can be seized.
export function tontineEntitlement(s:State,memberId:string){
 const c=activeCycle(s);
 if(c?.status!=='active')return 0;
 const history=payoutEntries(s,c,memberId);
 return ordinary(c).filter(x=>x.status==='planned'&&!history.some(e=>e.sessionId===x.id||e.date===x.date))
  .reduce((n,x)=>n+x.beneficiaries.filter(b=>b.memberId===memberId).reduce((a,b)=>a+dueFor(c,b.weight),0),0);
}
const holds=(s:State,memberId:string)=>(s.defaults||[]).filter(d=>d.memberId===memberId&&d.status==='confirmed'&&d.tontineHold)
 .map(d=>({d,amount:Math.min(d.tontineHold!,defaultOutstanding(s,d))})).filter(v=>v.amount>0);
// What is kept from a scheduled payout and what the member really receives.
export function payoutSplit(s:State,q:Pick<Proposal,'memberId'|'amount'|'sessionId'>){
 const c=activeCycle(s),list=holds(s,q.memberId);
 if(!c||!q.sessionId||!list.length)return {contribution:0,seized:[] as {id:string;amount:number}[],net:q.amount};
 const contribution=Math.min(q.amount,shortfall(s,c.id,q.sessionId,q.memberId));
 let left=q.amount-contribution;
 const seized=list.map(v=>{const amount=Math.min(left,v.amount);left-=amount;return {id:v.d.id,amount};}).filter(v=>v.amount>0);
 return {contribution,seized,net:left};
}
export function withholdFromPayout(s:State,actor:Member,now:string,q:Proposal,split:ReturnType<typeof payoutSplit>){
 const c=activeCycle(s)!;
 if(split.contribution)creditContribution(s,actor,now,q.memberId,{cycleId:c.id,sessionId:q.sessionId!},split.contribution,{memo:'Cotisation retenue sur le bénéfice / Contribution kept from payout',relatedId:seizure(s.defaults!.find(d=>d.id===split.seized[0]?.id)||holds(s,q.memberId)[0].d),sessionId:q.sessionId});
 for(const v of split.seized){
  const d=s.defaults!.find(d=>d.id===v.id)!;
  recover(s,actor,now,d,v.amount,'Saisie sur tontine / Tontine seizure',q.sessionId);
  d.tontineHold=Math.max(0,(d.tontineHold||0)-v.amount);
 }
 if(split.net<q.amount)notify(s,q.memberId,now,'Retenue sur votre tontine / Withheld from your tontine',`Bénéfice / Payout: ${usd(q.amount)}. Retenue / Withheld: ${usd(q.amount-split.net)}. Net remis / Net paid: ${usd(split.net)}.`);
}

export function applyDefaultAction(s:State,actor:Member,action:string,p:any,now:string){
 const day=businessDay(now,s.settings.timezone),list=s.defaults??=[];
 check((action==='arrearsPayment'?recorders:defaultOfficers).includes(actor.role),'Votre rôle ne permet pas cette opération.','Your role cannot perform this action.',403);
 if(action==='arrearsPayment'){
  check(recorders.includes(actor.role),'Accès trésorerie requis.','Treasury access required.',403);
  let amount=cents(p.amount);const rows=arrearsOf(s,p.memberId).filter(r=>r.kind===p.kind);
  check(amount<=rows.reduce((n,r)=>n+r.remaining,0),'Le versement dépasse les arriérés de ce membre.','Payment exceeds this member’s arrears.');
  if(p.kind==='contribution')check(p.method==='cash'&&p.denominationConfirmed===true,'Confirmez les espèces reçues, en coupures de 20 $ et plus.','Confirm cash received in banknotes of $20 or more.');
  const x=activeCycle(s)?.sessions.find(x=>x.id===p.sessionId),date=x?.date||day;
  check(x||!p.sessionId||p.sessionId==='none','Séance introuvable.','Meeting not found.');
  if(p.kind==='gold')check(!s.goldSettlements?.some(v=>v.date>date),'Répartition déjà clôturée pour cette date.','Distribution already closed for this date.');
  const sessionId=x?.id;
  for(const r of rows){
   const part=Math.min(amount,r.remaining);if(!part)break;
   const data={memo:text(p.memo||'Arriéré / Arrears',400)+' · '+r.date,sessionId};
   if(r.kind==='gold')entry(s,actor,now,{...data,kind:'gold',account:'gold',memberId:r.memberId,obligationSessionId:r.sessionId,amount:part});
   else creditContribution(s,actor,now,r.memberId,r,part,data);
   amount-=part;
  }
  return;
 }
 if(action==='declareDefault'){
  const m=s.members.find(m=>m.id===p.memberId);
  check(m&&m.id!==actor.id,'Un autre responsable doit constater ce défaut.','Another officer must record this default.',403);
  const file=()=>{const d=list.at(-1)!;addMessage(s,actor,now,defaultDossier(s,actor,now,d),reference+' · '+usd(d.amount));};
  const open=list.filter(d=>d.memberId===m.id&&d.status!=='rejected'),base={id:uid(),memberId:m.id,status:'pending' as const,createdBy:actor.id,createdAt:now};
  const reference=text(p.reference,500);check(reference.length>=8,'Indiquez les relances faites et la référence de la décision.','State the reminders sent and the decision reference.');
  if(p.kind==='loan'){
   const l=s.loans.find(l=>l.id===p.loanId&&l.memberId===m.id);
   check(l&&l.status==='active'&&l.due<=day,'Prêt échu et non soldé requis.','An unpaid loan that is due is required.');
   check(!open.some(d=>d.loanId===l.id),'Défaut déjà enregistré pour ce prêt.','Default already recorded for this loan.',409);
   list.push({...base,kind:'loan',loanId:l.id,amount:outstanding(l),reference});file();
  }else{
   check(p.kind==='contribution','Nature du défaut invalide.','Invalid default type.');
   const taken=new Set(open.flatMap(d=>d.items||[]).map(v=>v.sessionId)),rows=arrearsOf(s,m.id).filter(r=>r.kind==='contribution'&&!taken.has(r.sessionId));
   check(rows.length,'Aucune cotisation impayée de séance clôturée à constater.','No unpaid contribution from a closed meeting to record.');
   list.push({...base,kind:'contribution',items:rows.map(({cycleId,sessionId})=>({cycleId,sessionId})),amount:rows.reduce((n,r)=>n+r.remaining,0),reference});file();
  }
  return;
 }
 const d=list.find(d=>d.id===p.id);
 check(d&&d.memberId!==actor.id,'Dossier introuvable ou personnel.','Case missing or your own.',403);
 if(action==='decideDefault'){
  check(d.status==='pending'&&typeof p.approve==='boolean'&&p.confirm===true,'Décision explicite requise sur un dossier en attente.','Explicit decision on a pending case required.');
  if(p.approve){
   const first=s.members.find(m=>m.id===d.createdBy);
   check(jointPair(first,actor,s.members.find(m=>m.id===d.memberId)),'Le constat exige deux personnes : le gestionnaire des fonds (directeur des projets) et la présidence ou le secrétaire financier.','A default requires two people: the project director and the president or financial secretary.',403);
   d.amount=defaultOutstanding(s,d);check(d.amount>0,'Cette dette est déjà réglée : rejetez le constat.','This debt is settled: reject the case.');
  }
  d.status=p.approve?'confirmed':'rejected';d.decidedBy=actor.id;d.decidedAt=now;
  addMessage(s,actor,now,defaultDossier(s,actor,now,d),p.approve?'Défaut constaté / Default recorded · '+usd(d.amount):'Constat rejeté / Default rejected');
  if(!p.approve)return;
  const covered=d.kind==='contribution'?cover(s,actor,now,d):0;
  notify(s,d.memberId,now,'Défaut de paiement constaté / Payment default recorded',`Montant dû / Amount due: ${usd(d.amount)}.${covered?` Avance temporaire du bureau / Temporary committee advance: ${usd(covered)}.`:''} Votre tontine et votre GOLD peuvent être saisis pour régler cette dette. / Your tontine and GOLD may be seized to settle this debt.`);
  return;
 }
 const due=defaultOutstanding(s,d);
 check(d.status==='confirmed'&&due>0,'Défaut constaté et non soldé requis.','A confirmed, unsettled default is required.');
 if(action==='coverDefault'){
  check(officers.includes(actor.role)&&d.kind==='contribution','Avance réservée aux déficits de tontine.','Advances are for tontine deficits only.');
  check(cover(s,actor,now,d)>0,'Rien à couvrir ou caisse du bureau vide.','Nothing to cover or committee fund empty.');return;
 }
 check(action==='seizeDefault'&&p.confirm===true,'Confirmation requise.','Confirmation required.');
 // A seizure is a decision of the case file: it runs on the second signature.
 const amount=cents(p.amount),reference=text(p.reference,400),file=defaultDossier(s,actor,now,d);
 check(['gold','tontine'].includes(p.source),'Choisissez GOLD ou tontine.','Choose GOLD or tontine.');
 check(!file.messages.some(m=>m.decision?.status==='pending'&&m.decision.seizure),'Une saisie attend déjà la seconde signature.','A seizure already awaits the second signature.',409);
 // Try it on a copy, so an impossible seizure is refused now and not at signature.
 executeSeizure(structuredClone(s),actor,now,d.id,{source:p.source,amount});
 addMessage(s,actor,now,file,(p.source==='gold'?'Saisie sur GOLD / GOLD seizure':'Saisie sur tontine / Tontine seizure')+' · '+usd(amount)+' · '+reference,{status:'pending',seizure:{source:p.source,amount}});
}
export function executeSeizure(s:State,actor:Member,now:string,id:string,{source,amount}:Seizure){
 const d=s.defaults?.find(d=>d.id===id),day=businessDay(now,s.settings.timezone);
 check(d?.status==='confirmed'&&d.memberId!==actor.id,'Défaut constaté et non soldé requis.','A confirmed, unsettled default is required.');
 const due=defaultOutstanding(s,d);
 check(amount<=due,'La saisie dépasse la dette restante.','Seizure exceeds the remaining debt.');
 if(source==='gold'){
  const held=goldHolding(s,d.memberId,day);
  check(held!==null,'Rapprochez d’abord le solde GOLD de ce membre.','Reconcile this member’s GOLD balance first.');
  check(amount<=held,'Le GOLD du membre est insuffisant.','Member GOLD is insufficient.');
  entry(s,actor,now,{memberId:d.memberId,kind:'gold_seizure',account:'gold',amount:-amount,relatedId:seizure(d),memo:'Saisie sur GOLD / GOLD seizure'});
  recover(s,actor,now,d,amount,'Saisie sur GOLD / GOLD seizure');
  check(balance(s,'gold')>=0&&balance(s,'savings')>=0,'Liquidités GOLD insuffisantes : le fonds est prêté. Saisissez un montant plus faible.','Not enough GOLD cash: the fund is lent out. Enter a smaller amount.');
  notify(s,d.memberId,now,'Saisie sur votre GOLD / GOLD seizure',`Montant / Amount: ${usd(amount)}. Reste dû / Still due: ${usd(defaultOutstanding(s,d))}.`);
 }else{
  const others=holds(s,d.memberId).filter(v=>v.d.id!==d.id).reduce((n,v)=>n+v.amount,0);
  check(amount<=tontineEntitlement(s,d.memberId)-others,'Le bénéfice de tontine restant ne couvre pas cette saisie.','Remaining tontine payouts do not cover this seizure.');
  d.tontineHold=amount;
  notify(s,d.memberId,now,'Saisie sur votre tontine / Tontine seizure',`${usd(amount)} seront retenus sur votre prochain bénéfice. / will be withheld from your next payout.`);
 }
}
