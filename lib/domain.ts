import {CHARTER,interestFor,withheldFee} from './charter.ts';
import {byEmail,changeLoginEmail,stripPrivateFields,canManageIdentity} from './access-control.ts';
import {swapImpact} from './coordination.ts';
import {cleanCategories,cleanStandings,type Standing,sameName,MAX_CATEGORIES,type Category} from './enrollment.ts';
import {alignImportedTurns,assignTurns,payoutIssue,meetingTontine} from './tontine.ts';
import {byTurn,ordinary,orderLocked,turns,type Turn} from './beneficiary-order.ts';
import {ageAttendance,type AgeCalls} from './age-attendance.ts';
import {marketHolding,marketLiquidity,savingsReturned,savingsHolding,decideBasis,recordGoldBasis,settleGoldPeriod} from './gold-operations.ts';
import {applyMeetingBatch,meetingSnapshot} from './meetings.ts';
import {applyDefaultAction,loanDefaulted,payoutSplit,withholdFromPayout,type DefaultCase} from './defaults.ts';
import {accrueLateInterest,baseOwed,lateOwed,type LateCharge,type LateRule} from './late-interest.ts';
import {applyDossierAction,canReadDossier,type Dossier} from './dossiers.ts';
import { applyCreditAction,requireCredit,creditAssessment } from './credit.ts';
export type Role='president'|'treasurer'|'secretary'|'censor'|'auditor'|'financial_secretary'|'investment_director'|'member';
export type Member={id:string;accessSuspended?:boolean;accountLinked?:boolean;memberCode?:string;sourceKey?:string;sourceMemberId?:string;sourceEmail?:string;firstSeen?:string;phone?:string;accessVerified?:boolean;name:string;email:string;userId?:string;role:Role;shares:number;groups:number[];active:boolean;completedCycles:number;joined:string;docs:boolean;consent:boolean};
export type Session={id:string;date:string;type:'ordinary'|'age';status:'planned'|'closed';notes:string;decisions?:{id:string;text:string;ownerId:string;due:string;status:'open'|'done';createdAt:string;updatedAt:string}[];attendance:Record<string,{status:string;arrival:string;reason:string;calls?:AgeCalls}>;beneficiaries:{memberId:string;weight:number;ticket:string}[];report?:any};
export type Cycle={standings?:Record<string,Standing>;categories?:Category[];drawResult?:{rank:number;memberId:string;weight:number;group:number;date:string}[];drawBy?:string;sheetReference?:{through:string;rows:Entry[]};callOrder?:Turn[];orderSheet?:string;takeover?:{source:string;asOf:string;at:string;validated:boolean;tontineReview?:boolean};participants?:{memberId:string;shares:number;groups:number[]}[];id:string;name:string;start:string;end:string;amount:number;status:'draft'|'active'|'closed';sessions:Session[];drawn:boolean;drawAt?:string;drawProof?:string;rulesAccepted:boolean};
export type Entry={late?:boolean;payoutMethod?:'cash'|'bank_transfer';paidOn?:string;id:string;at:string;date:string;cycleId:string;sessionId?:string;obligationSessionId?:string;memberId?:string;kind:string;account:string;amount:number;memo:string;actor:string;loanId?:string;relatedId?:string};
export type Loan={late?:LateCharge[];latePaid?:number;savingsFinanced?:number;interestMode?:'withheld'|'added';withheldInterest?:number;netDisbursed?:number;cycleId?:string;previousLoanId?:string;renewedTo?:string;carriedInterest?:number;renewal?:{status:'pending'|'approved'|'rejected';requestedBy:string;at:string;paid:number;due:string;principal:number;carry:number;newInterest:number;basis:'principal'|'total';reference:string;approvedBy?:string};requestedPrincipal?:number;approvedAt?:string;id:string;memberId:string;principal:number;interest:number;due:string;paid:number;status:'pending'|'active'|'paid'|'rejected'|'renewed';createdBy:string;approvedBy?:string;createdAt:string;weights:{id:string;amount:number}[];distributed:boolean;security:string};
export type Fine={id:string;memberId:string;sessionId?:string;reason:string;amount:number;paid:number;due:string;doubled:boolean;waived:boolean};
export type Proposal={payoutMethod?:'cash'|'bank_transfer';paidOn?:string;id:string;memberId:string;amount:number;account:string;kind:string;memo:string;createdBy:string;status:'pending'|'approved'|'rejected';createdAt:string;sessionId?:string;category?:string};
export type Notice={category?:'news'|'announcement'|'personal';id:string;to:string[];subject:string;body:string;channel:'inapp'|'email';status:'draft'|'published'|'queued'|'sent'|'failed'|'sending';at:string;scheduledFor:string;readBy:string[];error?:string;providerId?:string};
export type CycleInput={name:string;start:string;end:string;amount:number;ageDates:string[];participants:NonNullable<Cycle['participants']>;categories?:Category[];standings?:Record<string,Standing>};
export type CyclePlan=CycleInput&{id:string;updatedAt:string;updatedBy:string;reference:string};
export type State={dossiers?:Dossier[];defaults?:DefaultCase[];cyclePlan?:CyclePlan;goldBases?:import('./gold-operations').GoldBasis[];goldSettlements?:import('./gold-operations').GoldSettlement[];adminAccessRequests?:{id:string;memberId:string;role:Role;reason:string;status:'pending'|'approved'|'rejected';at:string;decidedBy?:string}[];sourceCorrections?:import('./sources/corrections').SourceCorrection[];creditPolicy?:import('./credit').CreditPolicy;creditVerifications?:import('./credit').CreditVerification[];loanIntentions?:import('./credit').LoanIntention[];sourceCycleId?:string;sourcePayouts?:{memberId:string;cycleId:string;date:string;amount:number}[];admissions?:import('./admissions').Admission[];sourceVersion?:string;sourceReviews?:Record<string,{by:string;at:string;note:string}>;payments?:import('./payments/model').Payment[];members:Member[];cycles:Cycle[];entries:Entry[];loans:Loan[];fines:Fine[];proposals:Proposal[];notices:Notice[];audit:{id:string;at:string;actor:string;action:string;detail:string}[];processed:string[];settings:{timezone:string;goldPerAge:number;ageCount:number;distributionAccepted:boolean;sourceImported:boolean;lateInterest?:LateRule;loanFunding?:{source:'gold'|'savings';reference:string;by:string;at:string}};archiveIndex:{id:string;name:string;at:string}[]};
export const roles:Role[]=['president','treasurer','secretary','censor','auditor','financial_secretary','investment_director','member'];
export const FINES=[
 ['age_absence',CHARTER.absence/100,'Absence AGE non justifiée','Unexcused AGE absence'],['age_late',CHARTER.late/100,'Retard AGE','Late to AGE'],
 ['noise',2,'Bavardage / téléphone','Talking / phone'],['disruption',10,'Trouble de séance','Disruption'],['interrupt',5,'Coupe-parole','Interruption'],['visit',50,'Visite non autorisée','Unauthorized visit'],['misconduct',300,'Indiscipline caractérisée','Serious misconduct'],
 ['tontine_late',20,'Retard tontine par nom','Late contribution per share'],['failure_before',50,'Échec avant bénéfice par nom','Default before payout per share'],['failure_after',100,'Échec après bénéfice par nom','Default after payout per share'],
 ['mourning_visit',25,'Absence visite de deuil','Missed condolence visit'],['scarf',20,'Écharpe absente','Missing scarf'],['wake_late_food',25,'Veillée : retard avec apport','Wake: late with contribution'],['wake_late_nofood',75,'Veillée : retard sans apport','Wake: late without contribution'],['wake_early',40,'Veillée : départ avant minuit','Wake: early departure'],['wake_absent_food',60,'Veillée : absence avec apport','Wake: absent with contribution'],['wake_absent_nofood',100,'Veillée : absence sans apport','Wake: absent without contribution']
] as const;
export const SOCIAL=[['hospital',500,'Hospitalisation','Hospitalization'],['child',3000,'Décès d’un enfant','Death of a child'],['spouse',5000,'Décès du conjoint','Death of spouse'],['member',15000,'Décès du membre','Death of member'],['parent',2000,'Décès d’un parent','Death of parent'],['marriage',500,'Mariage','Marriage'],['birth',500,'Naissance','Birth']] as const;
export class RuleError extends Error { status:number; constructor(message:string,status=400){super(message);this.status=status;} }
export function check(ok:unknown,fr:string,en:string,status=400):asserts ok{if(!ok)throw new RuleError(`${fr} | ${en}`,status);}
export const uid=()=>{if(typeof crypto.randomUUID==='function')return crypto.randomUUID();const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=[...b].map(v=>v.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);};
export const businessDay=(at=new Date().toISOString(),zone='America/New_York')=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
export const today=()=>businessDay();
export function dateAdd(date:string,days:number){let d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
export function monthAdd(date:string,n:number){const d=new Date(date+'T12:00:00Z'),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,end));return d.toISOString().slice(0,10);}
export function dateValid(d:any){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;}
export function cents(v:any){check(typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&v<=100000000,'Montant invalide (centimes entiers).','Invalid amount (integer cents).');return v;}
export function text(v:any,max=250){check(typeof v==='string'&&v.trim().length>0&&v.trim().length<=max,'Texte obligatoire ou trop long.','Text required or too long.');return v.trim();}
export function emptyState():State{return {members:[],cycles:[],entries:[],loans:[],fines:[],proposals:[],notices:[],audit:[],processed:[],settings:{timezone:'America/New_York',goldPerAge:CHARTER.gold,ageCount:CHARTER.assemblies,distributionAccepted:false,sourceImported:false},archiveIndex:[]};}
export function cycleParticipants(s:State,c=activeCycle(s)){return c?.participants?c.participants.map(p=>{const m=s.members.find(m=>m.id===p.memberId);return m?{...m,shares:p.shares,groups:p.groups}:null;}).filter((m):m is Member=>m!==null):s.members.filter(m=>m.active);}
export function activeCycle(s:State){return s.cycles.find(c=>c.status!=='closed');}
export function balance(s:State,account:string,memberId?:string){return s.entries.filter(e=>e.account===account&&(!memberId||e.memberId===memberId)).reduce((a,e)=>a+e.amount,0);}
export function capital(s:State,memberId?:string){return s.entries.filter(e=>e.kind==='gold'&&(!memberId||e.memberId===memberId)).reduce((a,e)=>a+e.amount,0);}
export function earnings(s:State,memberId?:string){return s.entries.filter(e=>e.kind==='dividend'&&(!memberId||e.memberId===memberId)).reduce((a,e)=>a+e.amount,0);}
export function outstanding(l:Loan){return l.status==='renewed'?0:baseOwed(l)+lateOwed(l);}
// A late payment is received at one meeting and settles another: the obligation wins.
export const creditedTo=(e:Entry,sessionId:string)=>(e.obligationSessionId||e.sessionId)===sessionId;
const paidKind=(kind:string)=>(s:State,sessionId:string,memberId:string)=>s.entries.reduce((n,e)=>e.kind===kind&&e.memberId===memberId&&creditedTo(e,sessionId)?n+e.amount:n,0);
export const paidContribution=paidKind('contribution');
export const paidGold=paidKind('gold');
export function allocate(pool:number,weights:{id:string;amount:number}[]){
 const total=weights.reduce((a,w)=>a+w.amount,0);check(Number.isSafeInteger(pool)&&pool>=0&&total>0,'Capital GOLD insuffisant.','Insufficient GOLD capital.');
 const amounts=weights.map(w=>({id:w.id,amount:Number(BigInt(pool)*BigInt(w.amount)/BigInt(total)),remainder:BigInt(pool)*BigInt(w.amount)%BigInt(total)}));
 let rest=pool-amounts.reduce((a,w)=>a+w.amount,0);amounts.sort((a,b)=>a.remainder===b.remainder?a.id.localeCompare(b.id):a.remainder>b.remainder?-1:1);
 for(let i=0;i<rest;i++)amounts[i].amount++;return amounts.map(({id,amount})=>({id,amount}));
}
export function secureShuffle<T>(items:T[]){let a=[...items];for(let i=a.length-1;i>0;i--){const max=Math.floor(0x100000000/(i+1))*(i+1);let x;do{x=crypto.getRandomValues(new Uint32Array(1))[0];}while(x>=max);const j=x%(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
export const TONTINE_ROUNDS=CHARTER.rounds;
export const AGE_COUNT=CHARTER.assemblies;
const validShares=(v:number)=>v>=.01&&v<=20&&Math.round(v*100)/100===v;
export function payoutAmount(amount:number,shares:number){return Math.round(amount*TONTINE_ROUNDS*shares);}
export function schedule(start:string,end:string,ageDates:string[]):Session[]{
 check(dateValid(start)&&dateValid(end)&&end>start,'Dates du cycle invalides.','Invalid cycle dates.');
 check(new Date(start+'T12:00:00Z').getUTCDay()===6,'Le premier jour doit être un samedi.','The first date must be a Saturday.');
 check(ageDates.length===AGE_COUNT&&ageDates.includes(start)&&ageDates.every(d=>dateValid(d)&&d>=start&&d<=end)&&new Set(ageDates).size===AGE_COUNT,'Trois AGE sont requises, dont celle d’ouverture à la date de début.','Three AGE meetings are required, including the opening AGE on the start date.');
 const sessions:Session[]=ageDates.map(date=>({id:uid(),date,type:'age',status:'planned',notes:'',attendance:{},beneficiaries:[]}));
 let count=0;for(let d=dateAdd(start,CHARTER.intervalDays);d<=end&&count<TONTINE_ROUNDS;d=dateAdd(d,CHARTER.intervalDays)){if(ageDates.includes(d))continue;sessions.push({id:uid(),date:d,type:'ordinary',status:'planned',notes:'',attendance:{},beneficiaries:[]});count++;}
 check(count===TONTINE_ROUNDS,'La durée doit permettre 20 séances de tontine, hors AGE. Prolongez la date de fin.','The duration must allow 20 ordinary meetings, excluding AGE. Extend the end date.');
 return sessions.sort((a,b)=>a.date.localeCompare(b.date));
}
function permitted(actor:Member,allowed:Role[]){check(actor.active&&allowed.includes(actor.role),'Votre rôle ne permet pas cette opération.','Your role cannot perform this action.',403);}
function member(s:State,id:string){const m=s.members.find(m=>m.id===id);check(m&&m.active,'Membre introuvable ou inactif.','Member not found or inactive.');return m;}
function marketTransfer(s:State,actor:Member,now:string,loanId:string,amount:number,sessionId?:string,relatedId?:string){
 if(!amount)return;
 const transfer={kind:'market_transfer',memo:'Money Market · Épargne ↔ GOLD',loanId,sessionId,relatedId};
 entry(s,actor,now,{...transfer,account:'savings',amount:-amount});
 entry(s,actor,now,{...transfer,account:'gold',amount});
}
export function entry(s:State,actor:Member,now:string,data:Partial<Entry>&{amount:number;kind:string;account:string;memo:string}){const c=activeCycle(s),day=businessDay(now,s.settings.timezone);let session=data.sessionId?c?.sessions.find(x=>x.id===data.sessionId):c?.sessions.find(x=>x.date===day);
 // Transfers between funds move no cash, so they stay possible after today's report is frozen.
 if(!data.sessionId&&session?.status==='closed'&&(data.kind==='deficit_advance'||data.relatedId?.startsWith('seizure:')))session=undefined;
 if(data.sessionId)check(session,'Séance introuvable.','Meeting not found.');if(session){check(session.status==='planned','La séance de cette date est déjà clôturée.','The meeting for this date is already closed.');check(session.date<=day,'Impossible d’enregistrer des fonds sur une séance future.','Cannot record funds against a future meeting.');}const e:Entry={id:uid(),at:now,date:session?.date||day,cycleId:c?.id||'opening',actor:actor.id,...data,sessionId:session?.id||data.sessionId};s.entries.push(e);return e;}
export function repay(s:State,actor:Member,now:string,l:Loan,total:number,data:{sessionId?:string;relatedId?:string;memo?:string}={}){
 // The original debt comes first: it returns the principal to the fund.
 const amount=Math.min(total,baseOwed(l)),late=total-amount;
 if(amount)repayBase(s,actor,now,l,amount,data);
 if(late){
  l.latePaid=(l.latePaid||0)+late;
  entry(s,actor,now,{memberId:l.memberId,loanId:l.id,sessionId:data.sessionId,relatedId:data.relatedId,amount:late,kind:'loan_interest',account:'interest_pending',late:true,memo:data.memo||'Intérêts de retard encaissés / Late interest received'});
 }
 if(!outstanding(l))l.status='paid';
}
function repayBase(s:State,actor:Member,now:string,l:Loan,amount:number,data:{sessionId?:string;relatedId?:string;memo?:string}){
 const total=l.principal+l.interest,before=Math.floor(l.paid*l.principal/total);l.paid+=amount;
 const after=l.paid===total?l.principal:Math.floor(l.paid*l.principal/total),base={memberId:l.memberId,loanId:l.id,sessionId:data.sessionId,relatedId:data.relatedId};
 entry(s,actor,now,{...base,amount:after-before,kind:'loan_principal',account:'gold',memo:data.memo||'Remboursement principal / Principal repayment'});
 marketTransfer(s,actor,now,l.id,savingsReturned(l,before)-savingsReturned(l,after),data.sessionId,data.relatedId);
 if(amount>after-before)entry(s,actor,now,{...base,amount:amount-(after-before),kind:'loan_interest',account:'interest_pending',memo:data.memo||'Intérêts encaissés / Interest received'});
}
function addFine(s:State,m:Member,sessionId:string|undefined,reason:string,amount:number,day:string){s.fines.push({id:uid(),memberId:m.id,sessionId,reason,amount,paid:0,due:monthAdd(day,1),doubled:false,waived:false});}
// A future plan is kept out of cycles until the previous one has been archived.
// A plan may be saved while some names still have no category; it opens only once complete.
export function validateCycle(s:State,p:any,editingId?:string,partial=false){
 const start=text(p.start,10);
 check(dateValid(start),'Date de début invalide.','Invalid start date.');
 const end=p.end?text(p.end,10):dateAdd(monthAdd(start,11),-1);
 const name=text(p.name,80),amount=cents(p.amount);
 check(dateValid(end)&&end<=monthAdd(start,36),'Date de fin invalide (maximum 36 mois).','Invalid end date (36 months maximum).');
 check(s.cycles.every(c=>c.id===editingId||c.end<start),'Le début doit suivre la fin du dernier cycle.','Start after the previous cycle ends.');
 check(!s.cycles.some(c=>c.id!==editingId&&c.name.trim().toLowerCase()===name.toLowerCase()),'Ce nom de cycle existe déjà.','Cycle name already exists.');
 if(editingId&&s.cyclePlan)check(end<s.cyclePlan.start,'Chevauchement avec le cycle préparé.','Overlaps the next cycle plan.');
 check(Array.isArray(p.ageDates)&&p.ageDates.length===AGE_COUNT,'Trois AGE doivent être programmées.','Three AGE dates are required.');
 const ageDates=[...p.ageDates];check(ageDates[0]===start&&ageDates[1]>start&&ageDates[2]>ageDates[1],'Les trois AGE doivent se suivre dans l’ordre des dates.','The three assemblies must be in chronological order.');const sessions=schedule(start,end,ageDates);
 const roster=p.participants??s.members.filter(m=>m.active).map(m=>({memberId:m.id,shares:m.shares,groups:m.groups}));
 check(Array.isArray(roster)&&roster.length>0&&roster.length<=s.members.length&&new Set(roster.map(x=>x?.memberId)).size===roster.length,'Sélectionnez au moins un membre, sans doublon.','Select at least one member, without duplicates.');
 const categories=cleanCategories(p.categories),last=categories?.length??MAX_CATEGORIES;
 const participants=roster.map(x=>{
  const who=s.members.find(m=>m.id===x?.memberId&&m.active);check(who,'Membre inconnu ou inactif.','Unknown or inactive member.');
  check(Number.isFinite(x.shares)&&validShares(x.shares)&&Array.isArray(x.groups)&&x.groups.length===Math.ceil(x.shares)&&x.groups.every((g:any)=>Number.isInteger(g)&&g>=0&&g<=last),'Vérifiez le nombre de noms et les catégories de '+who.name+'.','Check the number of names and the categories of '+who.name+'.');
  check(partial||!x.groups.includes(0),'Choisissez une catégorie pour chaque nom de '+who.name+'.','Choose a category for each name of '+who.name+'.');
  check(Number.isSafeInteger(amount*x.shares),'Le tarif crée une fraction de centime.','Shares must be payable in whole cents.');
  return {memberId:x.memberId,shares:x.shares,groups:[...x.groups]};
 });
 const standings=cleanStandings(p.standings,participants.map(x=>x.memberId));
 const input:CycleInput={start,end,name,amount,ageDates,participants,...(categories?{categories}:{}),...(standings?{standings}:{})};
 return {input,sessions};
}
// People typed in while preparing the cycle join the registry with it, in one
// save: leaving the page without saving creates nobody.
function enrollNew(s:State,p:any,day:string){
 if(!p.newMembers?.length)return p;
 check(Array.isArray(p.newMembers)&&s.members.length+p.newMembers.length<=250,'Limite de 250 membres atteinte.','250-member limit reached.');
 const ids=new Map<string,string>();
 for(const v of p.newMembers){
  const name=text(v?.name,100),email=String(v?.email||'').trim().toLowerCase();
  check(!s.members.some(m=>sameName(m.name,name)),'Un membre porte déjà ce nom : '+name+'. Choisissez-le dans la liste ou précisez le nom.','A member already has this name: '+name+'. Pick them from the list or make the name more specific.');
  ids.set(String(v.key),addMember(s,{name,email,phone:v.phone,shares:1,groups:[1]},day).id);
 }
 return {...p,standings:p.standings&&Object.fromEntries(Object.entries(p.standings).map(([id,v])=>[ids.get(id)||id,v])),participants:p.participants?.map((x:any)=>ids.has(x?.memberId)?{...x,memberId:ids.get(x.memberId)}:x)};
}
// The address can wait: without one, the member simply cannot sign in yet.
function addMember(s:State,p:any,day:string){
 const email=String(p.email||'').trim().toLowerCase();check(!email||email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!s.members.some(m=>m.email===email),'E-mail invalide ou déjà inscrit : '+email,'Invalid or duplicate email: '+email);
 const m:Member={id:uid(),memberCode:'TB237-'+String(Math.max(0,...s.members.map(m=>Number((m.memberCode||'').split('-')[1]||0)),...(s.admissions||[]).filter(r=>!r.existingCode).map(r=>Number(r.memberCode.split('-')[1]||0)))+1).padStart(5,'0'),accessVerified:false,name:text(p.name,100),email,phone:String(p.phone||'').trim().slice(0,40),role:'member',shares:p.shares,groups:p.groups,active:true,completedCycles:Math.max(0,Math.min(100,Math.floor(Number(p.completedCycles)||0))),joined:day,docs:false,consent:!!p.consent};
 s.members.push(m);return m;
}
export function editableCycle(s:State,c:Cycle){
 const ids=new Set(c.sessions.map(x=>x.id));
 return c.status==='draft'&&!c.takeover&&!c.drawn&&c.sessions.every(x=>x.status==='planned'&&!x.notes&&!x.decisions?.length&&!Object.keys(x.attendance).length&&!x.beneficiaries.length)
 &&!s.entries.some(e=>e.cycleId===c.id||ids.has(e.sessionId||'')||ids.has(e.obligationSessionId||''))
 &&!s.loans.some(l=>l.cycleId===c.id)&&!(s.payments||[]).some(v=>v.cycleId===c.id)
 &&![...s.proposals,...s.fines].some(v=>ids.has(v.sessionId||''))
 &&!(s.creditVerifications||[]).some(v=>v.cycleId===c.id)&&!(s.goldSettlements||[]).some(v=>v.cycleId===c.id);
}
export function nextDue(s:State,day:string){
 const c=activeCycle(s);
 const d=c?.sessions.filter(x=>x.type==='age'&&x.date>day&&x.status==='planned').map(x=>x.date).sort()[0];
 return d||(c&&s.cyclePlan&&s.cyclePlan.start>c.end&&s.cyclePlan.start>day&&s.cyclePlan.ageDates[0]===s.cyclePlan.start?s.cyclePlan.start:null);
}
export function closingChecks(s:State,c:Cycle){
 return {
  meetings:c.sessions.filter(x=>x.status!=='closed').length,
  loans:s.loans.filter(l=>l.status==='pending'||l.status==='active'&&!loanDefaulted(s,l.id)&&!(l.interestMode==='withheld'&&l.due===s.cyclePlan?.start&&l.due>c.end&&s.cyclePlan?.participants.some(m=>m.memberId===l.memberId))).length,
  proposals:s.proposals.filter(q=>q.status==='pending').length,
  payments:(s.payments||[]).filter(p=>p.cycleId===c.id&&!p.test&&(['creating','pending','disputed'].includes(p.status)||p.disputed||p.status==='paid'&&!p.credited||p.credited&&!p.settled&&p.amount>(p.refunded||0))).length,
  balance:s.entries.filter(e=>e.cycleId===c.id&&e.account==='tontine'&&['contribution','payout','deficit_advance'].includes(e.kind)).reduce((n,e)=>n+e.amount,0)
 };
}
type DrawnTicket={memberId:string;weight:number;ticket:string;group:number};
function drawTickets(s:State,cycle:Cycle){
 const tickets:DrawnTicket[]=[];
 cycleParticipants(s,cycle).forEach(m=>{let remaining=m.shares;for(let i=0;remaining>0;i++){const weight=Math.min(1,remaining);tickets.push({memberId:m.id,weight,ticket:uid(),group:m.groups[i]});remaining=Math.round((remaining-weight)*100)/100;}});
 return tickets;
}
export function drawableCycle(s:State,actor:Member,now:string){
 const cycle=activeCycle(s),day=businessDay(now,s.settings.timezone);
 permitted(actor,['president','secretary']);check(cycle&&cycle.status==='draft'&&!cycle.drawn&&!orderLocked(cycle)&&cycle.rulesAccepted,'Validez les règles du cycle avant le tirage unique.','Approve cycle rules before the one-time draw.');
 check(cycleParticipants(s,cycle).some(m=>m.shares>0)&&cycle.sessions.filter(x=>x.type==='ordinary').length===TONTINE_ROUNDS&&cycle.sessions.filter(x=>x.type==='age').length===AGE_COUNT,'Le tirage exige 20 séances et 3 AGE.','The draw requires 20 ordinary meetings and 3 AGE.');
 check(day>=cycle.start,'Le tirage a lieu à partir de l’AGE d’ouverture.','The draw takes place from the opening AGE.');
 return cycle;
}
function applyDraw(s:State,actor:Member,tickets:DrawnTicket[],now:string,proof?:unknown){
 const cycle=drawableCycle(s,actor,now),sessions=ordinary(cycle);
 check(assignTurns(sessions,tickets),'Tirage impossible : vérifiez les engagements et la trésorerie par séance.','Cannot schedule turns: review commitments and cash available per meeting.');
 cycle.participants=cycleParticipants(s,cycle).map(m=>({memberId:m.id,shares:m.shares,groups:[...m.groups]}));cycle.drawn=true;cycle.drawAt=now;cycle.drawBy=actor.name;let rank=0;cycle.drawResult=sessions.flatMap(x=>x.beneficiaries.map(b=>({rank:++rank,memberId:b.memberId,weight:b.weight,group:tickets.find(t=>t.ticket===b.ticket)!.group,date:x.date})));cycle.drawProof=JSON.stringify(proof??tickets.map(t=>({ticket:t.ticket,memberId:t.memberId,group:t.group,weight:t.weight})));cycle.status='active';
 sessions.forEach(x=>x.beneficiaries.forEach(b=>s.notices.push({id:uid(),to:[b.memberId],subject:'Votre tour de tontine / Your tontine turn',body:`Votre tour est prévu le ${x.date}. Merci de vérifier vos pièces auprès du bureau. / Your turn is scheduled for ${x.date}. Please check your documents with the committee.`,channel:'inapp',status:'queued',at:now,scheduledFor:dateAdd(x.date,-14),readBy:[]})));
}
// Records the result of a live draw. Not reachable from a client payload: the
// order always comes from the server's own computation (app/api/draw).
export function recordDraw(original:State,actorId:string,tickets:DrawnTicket[],proof:{id:string},now:string){
 const s:State=structuredClone(original),actor=member(s,actorId);
 applyDraw(s,actor,tickets,now,proof);
 s.audit.push({id:uid(),at:now,actor:actor.id,action:'draw',detail:JSON.stringify({live:proof.id})});
 return s;
}
export function applyAction(original:State,actorId:string,action:string,p:any,now=new Date().toISOString()):State{
 if(action==='meetingBatch')return applyMeetingBatch(original,actorId,p,now);
 if(['setCreditPolicy','verifyCredit','loanIntention','reviewIntention'].includes(action))return applyCreditAction(original,actorId,action,p,now);
 const s:State=structuredClone(original),actor=member(s,actorId),day=businessDay(now,s.settings.timezone),cycle=activeCycle(s);accrueLateInterest(s,day,now);const finance:Role[]=['president','treasurer','financial_secretary'];const office:Role[]=['president','treasurer','secretary','financial_secretary'];
 if(['closeSession','settleGoldPeriod'].includes(action)||(action==='proposeExpense'&&p.sessionId))check(cycle?.status!=='draft','Activez le cycle avant cette opération.','Activate the cycle before this operation.');
 switch(action){
 case 'arrearsPayment':case 'declareDefault':case 'decideDefault':case 'coverDefault':case 'seizeDefault':applyDefaultAction(s,actor,action,p,now);break;
 case 'openDossier':case 'postDossier':case 'decideDossier':case 'closeDossier':applyDossierAction(s,actor,action,p,now);
  // Correspondence is confidential: the audit log keeps who and when, not the text.
  s.audit.push({id:uid(),at:now,actor:actor.id,action,detail:JSON.stringify({id:p.id,messageId:p.messageId,approve:p.approve,closed:p.closed})});return s;
 case 'setLateInterest':{
  permitted(actor,['president']);
  check(typeof p.enabled==='boolean'&&p.confirm===true&&p.enabled!==!!s.settings.lateInterest,'Confirmez l’activation ou l’arrêt des intérêts de retard.','Confirm starting or stopping late interest.');
  const reference=text(p.reference,500);check(reference.length>=8,'Indiquez la référence du vote en AGE.','Provide the AGE vote reference.');
  if(p.enabled)s.settings.lateInterest={reference,by:actor.id,at:now,from:day};else delete s.settings.lateInterest;break;
 }
 case 'setLoanFunding':{
  permitted(actor,['president','investment_director']);
  check(['gold','savings'].includes(p.source)&&p.source!==(s.settings.loanFunding?.source||'gold'),'Choisissez une autre source de financement.','Choose a different funding source.');
  s.settings.loanFunding={source:p.source,reference:text(p.reference,500),by:actor.id,at:now};break;
 }
 case 'reconcileOpening':{
  permitted(actor,finance);
  check(cycle?.takeover?.validated&&!cycle.takeover.tontineReview&&cycle.status==='active'&&p.confirm===true,'Reprise validée requise.','Validated import required.');
  const held=-s.entries.filter(e=>e.cycleId===cycle.id&&e.account==='tontine'&&['source_reconciliation_hold','opening_release'].includes(e.kind)).reduce((n,e)=>n+e.amount,0);
  check(held>0&&p.amount===held,'Solde de reprise modifié.','Opening balance changed.',409);
  const previous=s.proposals.find(q=>q.kind==='opening_release'&&q.status==='pending');
  if(!previous){
   const memo=text(p.reference,200);
   check(memo.length>=8,'Référence de rapprochement requise.','Reconciliation reference required.');
   s.proposals.push({id:uid(),kind:'opening_release',amount:held,memberId:'',account:'tontine',createdAt:now,createdBy:actor.id,status:'pending',memo});
  }else{
   check(p.id===previous.id&&previous.createdBy!==actor.id&&previous.amount===held,'Contre-validation indépendante requise.','Independent review required.',403);
   previous.status='approved';
   s.entries.push({id:uid(),at:now,date:day,cycleId:cycle.id,kind:'opening_release',account:'tontine',amount:held,relatedId:previous.id,actor:actor.id,memo:previous.memo});
  }
  break;
 }
 case 'decideGoldBasis':decideBasis(s,actor,p,now);break;
 case 'recordGoldBasis':recordGoldBasis(s,actor,p,now);break;
 case 'settleGoldPeriod':check(p.confirm===true,'Confirmation requise.','Confirmation required.');settleGoldPeriod(s,actor,p.sessionId,p.reference,now);break;
 case 'secureAccount':{
  permitted(actor,['president','secretary']);
  const m=member(s,p.id);
  check(canManageIdentity(actor,m),'Compte protégé.','Protected account.',403);
  check(p.confirm===true&&text(p.reason,500).length>=8,'Confirmez la décision et sa référence.','Confirm decision and reference.');
  if(p.operation==='verify'){
   check(!m.accessSuspended,'Ce dossier est suspendu.','This record is suspended.');
   check(!m.userId||actor.role==='president','Ce dossier est déjà lié : présidence requise.','Already linked: president required.',403);
   const email=text(p.email,254).toLowerCase();
   check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!s.members.some(other=>other.id!==m.id&&other.email.toLowerCase()===email),'Adresse invalide ou déjà utilisée.','Invalid or duplicate email.');
   changeLoginEmail(s,actor,m,email,now,uid());
   m.email=email;m.accessVerified=true;
   // With email codes, the address was the only thing left to confirm.
   for(const r of s.admissions||[])if(r.status==='pending'&&r.existingCode&&r.existingCode===m.memberCode&&r.email===email&&byEmail(r.userId)){
    r.status='approved';r.decidedBy=actor.id;r.decidedAt=now;r.decision=p.reason.trim();m.phone=m.phone||r.phone;
   }
  }else{
   permitted(actor,['president']);
   check(['suspend','restore'].includes(p.operation)&&!!m.accessSuspended===(p.operation==='restore'),'État du compte modifié.','Account status changed.',409);
   m.accessSuspended=p.operation==='suspend';
   if(m.accessSuspended){
    for(const r of s.adminAccessRequests||[])if(r.memberId===m.id&&r.status==='pending'){r.status='rejected';r.decidedBy=actor.id;}
    for(const r of s.admissions||[])if(r.existingCode&&r.existingCode===m.memberCode&&r.status==='pending'){
     r.status='rejected';r.decidedBy=actor.id;r.decidedAt=now;r.decision='Suspension';
    }
   }
  }
  s.audit.push({id:uid(),at:now,actor:actor.id,action:'secureAccount',detail:JSON.stringify({id:m.id,operation:p.operation,reason:p.reason.trim()})});return s;
 }
 case 'requestAdminAccess':{check(roles.includes(p.role)&&p.role!=='president'&&p.role!=='member','Rôle administratif invalide.','Invalid administrative role.');check(!(s.adminAccessRequests||[]).some(r=>r.memberId===actor.id&&r.status==='pending'),'Une demande est déjà en cours.','A request is already pending.');s.adminAccessRequests=s.adminAccessRequests||[];s.adminAccessRequests.push({id:uid(),memberId:actor.id,role:p.role,reason:text(p.reason,500),status:'pending',at:now});break;}
 case 'decideAdminAccess':{permitted(actor,['president']);const r=s.adminAccessRequests?.find(r=>r.id===p.id);check(r&&r.status==='pending'&&r.memberId!==actor.id,'Demande indisponible ou auto-approbation interdite.','Request unavailable or self-approval forbidden.');check(typeof p.approve==='boolean','Décision requise.','Decision required.');r.status=p.approve?'approved':'rejected';r.decidedBy=actor.id;if(p.approve){const target=member(s,r.memberId);check(!target.accessSuspended&&target.role!=='president'&&r.role!=='president','Compte protégé ou suspendu.','Protected or suspended account.',403);target.role=r.role;}break;}
 case 'acknowledgePayment':{permitted(actor,['president','treasurer','financial_secretary','investment_director','auditor']);const payment=s.payments?.find(v=>v.id===p.id);check(payment,'Paiement introuvable.','Payment not found.');payment.reviewedBy={...payment.reviewedBy,[actor.id]:payment.alertVersion||0};break;}
 case 'activateImportedCycle':{permitted(actor,finance);check(cycle?.takeover&&!cycle.takeover.validated&&p.confirm===true,'Reprise à valider requise.','Pending import approval required.');text(p.reference,500);check(Array.isArray(p.participants)&&p.participants.length===cycle.participants?.length,'Confirmez chaque participant.','Confirm every participant.');for(const v of p.participants){const part=cycle.participants?.find(x=>x.memberId===v.memberId);check(part&&Number.isFinite(v.shares)&&v.shares>0&&v.shares<=20&&Number.isSafeInteger(v.shares*cycle.amount),'Noms invalides.','Invalid shares.');part.shares=v.shares;}check(new Set(p.participants.map((v:any)=>v.memberId)).size===p.participants.length,'Membre dupliqué.','Duplicate member.');cycle.status='active';cycle.rulesAccepted=true;cycle.takeover.validated=true;alignImportedTurns(cycle);s.settings.distributionAccepted=true;break;}
 case 'reviewSource':{permitted(actor,['president','treasurer','financial_secretary','investment_director']);check(/^[a-f0-9]{16}$/.test(p.id),'Référence invalide.','Invalid reference.');s.sourceReviews=s.sourceReviews||{};s.sourceReviews[p.id]={by:actor.id,at:now,note:text(p.note,1000)};break;}
 case 'addMember': {
  permitted(actor,office);check(s.members.length<250,'Limite de 250 membres atteinte.','250-member limit reached.');
  if(cycle&&!cycle.participants)cycle.participants=s.members.filter(m=>m.active).map(m=>({memberId:m.id,shares:m.shares,groups:m.groups}));
  const shares=Number(p.shares);check(validShares(shares),'De 0,01 à 20 parts, deux décimales maximum.','Use 0.01 to 20 shares, up to two decimals.');
  const groups=p.groups||Array.from({length:Math.ceil(shares)},()=>1);check(groups.length===Math.ceil(shares)&&groups.every((g:any)=>Number.isInteger(g)&&g>=1&&g<=9),'Groupes de tirage invalides.','Invalid draw groups.');
  addMember(s,{...p,shares,groups},day);break;
 }
 case 'reactivateMember':{permitted(actor,['president','secretary']);const m=s.members.find(m=>m.id===p.id);check(m&&!m.active,'Membre déjà actif ou inconnu.','Member already active or unknown.');text(p.reason,500);m.active=true;break;}
 case 'updateMember':{
  permitted(actor,['president']);const m=member(s,p.id);check(m.id!==actor.id||p.role===actor.role,'Vous ne pouvez pas retirer votre propre rôle.','You cannot remove your own role.');
  if(m.role!==p.role){check(m.role!=='president'&&p.role!=='president'&&!m.accessSuspended,'Changement de présidence ou compte suspendu.','Presidency change or suspended account.',403);check(p.confirm===true,'Confirmez le changement de rôle.','Confirm the role change.');text(p.reason,500);}
  check(roles.includes(p.role),'Rôle invalide.','Invalid role.');m.role=p.role;m.docs=!!p.docs;m.consent=!!p.consent;
  if(p.shares!==undefined&&Number(p.shares)!==m.shares){check(!cycle?.drawn,'Noms figés après tirage.','Shares locked after draw.');const v=Number(p.shares);check(validShares(v),'Nombre de noms invalide.','Invalid number of shares.');m.shares=v;}
  if(p.groups&&JSON.stringify(p.groups)!==JSON.stringify(m.groups)){check(!cycle?.drawn,'Groupes figés après tirage.','Groups locked after draw.');check(p.groups.length===Math.ceil(m.shares)&&p.groups.every((g:any)=>Number.isInteger(g)&&g>=1&&g<=(cycle?.categories?.length??9)),'Catégories invalides.','Invalid groups.');m.groups=p.groups;}if(cycle&&!cycle.drawn&&cycle.participants){const part=cycle.participants.find(p=>p.memberId===m.id);const old=original.members.find(v=>v.id===m.id)!;if(part&&(old.shares!==m.shares||JSON.stringify(old.groups)!==JSON.stringify(m.groups))){check(editableCycle(s,cycle),'Engagements verrouillés.','Commitments locked.');check(m.groups.length===Math.ceil(m.shares)&&Number.isSafeInteger(cycle.amount*m.shares),'Engagement ou groupes invalides.','Invalid contribution or groups.');part.shares=m.shares;part.groups=[...m.groups];cycle.rulesAccepted=false;s.settings.distributionAccepted=false;}}break;
 }
 case 'saveCyclePlan':{
  permitted(actor,office);
  check((p.planId||null)===(s.cyclePlan?.id||null),'Préparation modifiée : rechargez.','Plan changed: refresh.',409);
  const {input}=validateCycle(s,enrollNew(s,p,day),undefined,true);
  check(!s.cyclePlan||s.cyclePlan.start===input.start||!s.loans.some(l=>['pending','active'].includes(l.status)&&(l.due===s.cyclePlan!.start||l.renewal?.due===s.cyclePlan!.start)),'Échéance de prêt liée à cette ouverture.','Loan linked to this opening date.');
  s.cyclePlan={...input,id:uid(),updatedAt:now,updatedBy:actor.id,reference:text(p.reference,500)};
  break;
 }
 case 'openCyclePlan':
 case 'createCycle':{
  if(action==='openCyclePlan'){
   permitted(actor,['president']);
   check(s.cyclePlan&&s.cyclePlan.id===p.planId&&p.confirm===true,'Confirmez la dernière préparation.','Confirm the latest plan.',409);
  }else{
   permitted(actor,['president']);
   check(!s.cyclePlan,'Ouvrez la préparation enregistrée dans le centre de commande.','Open the saved plan in the command center.',409);
  }
  check(!cycle,'Clôturez le cycle actuel avant de créer le suivant.','Close the current cycle first.');
  const {input,sessions}=validateCycle(s,s.cyclePlan||p);
  const {ageDates,...config}=input;
  s.cycles.push({...config,id:uid(),status:'draft',sessions,drawn:false,rulesAccepted:false});
  delete s.cyclePlan;
  s.settings.distributionAccepted=false;
  break;
 }
 case 'editDraftCycle':{
  permitted(actor,['president']);
  check(cycle&&cycle.id===p.id&&editableCycle(s,cycle),'Les opérations ou le tirage verrouillent ce cycle.','Activity or the draw has locked this cycle.',409);
  const {input,sessions}=validateCycle(s,enrollNew(s,p,day),cycle.id);
  text(p.reference,500);
  const {ageDates,...config}=input;
  check(cycle.start===config.start||!s.loans.some(l=>l.status==='active'&&l.due===cycle.start),'Échéance liée à cette ouverture.','Loan linked to this opening date.');
  Object.assign(cycle,config,{sessions,rulesAccepted:false});
  s.settings.distributionAccepted=false;
  break;
 }
 case 'acceptRules':permitted(actor,['president']);check(cycle&&cycle.status==='draft'&&!cycle.takeover,'Cycle en préparation requis.','Draft cycle required.');check(p.confirm===true,'Validation explicite requise.','Explicit confirmation required.');cycle.rulesAccepted=true;s.settings.distributionAccepted=true;break;
 case 'draw':{
  const list=cycle?drawTickets(s,cycle):[];
  applyDraw(s,actor,Array.from({length:9},(_,g)=>secureShuffle(list.filter(t=>t.group===g+1))).flat(),now);break;
 }
 case 'confirmRank':{
  permitted(actor,['president']);
  check(cycle?.takeover&&cycle.id===p.cycleId&&orderLocked(cycle)&&p.confirm===true,'Confirmez le rang du cycle importé.','Confirm the imported cycle rank.');
  const line=cycle.callOrder?.find(v=>v.rank===p.rank);
  check(line?.review&&line.memberId===p.memberId&&line.date===p.date,'Rang déjà vérifié ou différent.','Rank already verified or changed.',409);
  check(text(p.reference,500).length>=8,'Indiquez la référence du procès-verbal.','Provide the minutes reference.');
  line.review=false;break;
 }
 case 'swap':{
  permitted(actor,['president','secretary']);check(cycle&&cycle.drawn&&day<monthAdd(cycle.start,2),'Les permutations sont limitées aux deux premiers mois du cycle.','Swaps are limited to the first two calendar months of the cycle.');
  check(!orderLocked(cycle),'Ordre verrouillé après la troisième séance ordinaire.','Order locked after the third ordinary meeting.',409);
  let a=cycle.sessions.find(x=>x.id===p.a),b=cycle.sessions.find(x=>x.id===p.b);check(a&&b&&a!==b&&a.type==='ordinary'&&b.type==='ordinary'&&a.status==='planned'&&b.status==='planned','Séances non permutables.','These meetings cannot be swapped.');
  check(!s.entries.some(e=>(e.sessionId===a!.id||e.sessionId===b!.id)&&e.kind==='payout'),'Versement déjà engagé.','Payout already recorded.');check(!s.proposals.some(q=>q.kind==='payout'&&q.status==='pending'&&[a!.id,b!.id].includes(q.sessionId||'')),'Une attribution est en attente d’approbation.','A payout is awaiting approval.');check(!cycle.callOrder&&!cycle.takeover,'Ordre importé ou figé.','Imported or frozen order.');
  const impact=swapImpact(cycle,a.id,b.id);
  check(!impact?.shortfall||p.acceptNegative===true,'Fonds prévisionnels insuffisants au '+impact?.date+'.','Insufficient projected funds on '+impact?.date+'.');
  text(p.reason,500);const before=[structuredClone(a),structuredClone(b)];[a.beneficiaries,b.beneficiaries]=[b.beneficiaries,a.beneficiaries];s.audit.push({id:uid(),at:now,actor:actor.id,action:'swapBeneficiaries',detail:JSON.stringify({reason:p.reason,before:before.map(x=>({date:x.date,beneficiaries:x.beneficiaries})),after:[a,b].map(x=>({date:x.date,beneficiaries:x.beneficiaries}))})});
  s.notices.filter(n=>n.status==='queued'&&n.subject.includes('Your tontine turn')).forEach(n=>{const from=before.findIndex(t=>n.body.includes(t.date)&&t.beneficiaries.some(b=>n.to.includes(b.memberId)));const x=from===0?b:from===1?a:null;if(x){n.scheduledFor=dateAdd(x.date,-14);n.body=`Votre tour / Your turn: ${x.date}.`;}});break;
 }
 case 'resizeCycle':{
  permitted(actor,['president']);check(cycle&&day<monthAdd(cycle.start,2),'Modification limitée aux deux premiers mois du cycle.','Changes are limited to the first two calendar months.');text(p.reason,500);check(p.confirm===true,'Confirmez les conséquences sur le calendrier.','Confirm the calendar impact.');check(dateValid(p.end)&&p.end>cycle.start&&p.end<=monthAdd(cycle.start,36),'Date de fin invalide (maximum 36 mois).','Invalid end date (36 months maximum).');
  const ages=cycle.sessions.filter(x=>x.type==='age').map(x=>x.date);check(ages.every(d=>d<=p.end),'La fin doit inclure les AGE déjà programmées.','The end must include the scheduled AGE meetings.');
  check(cycle.sessions.every(x=>x.date<=p.end),'La fin doit inclure toutes les séances prévues.','The end must include every scheduled meeting.');
  check(!s.cyclePlan||p.end<s.cyclePlan.start,'Chevauchement avec le prochain cycle.','Overlaps the next cycle plan.');const before=structuredClone(cycle),next=cycle.sessions;
  cycle.end=p.end;cycle.sessions=next;s.audit.push({id:uid(),at:now,actor:actor.id,action:'cycleCalendarChanged',detail:JSON.stringify({reason:p.reason,before:{end:before.end,sessions:before.sessions.map(x=>({id:x.id,date:x.date}))},after:{end:cycle.end,sessions:next.map(x=>({id:x.id,date:x.date}))}})});break;
 }
 case 'ageRollCall':{
  permitted(actor,['president','secretary','censor']);const x=cycle?.sessions.find(x=>x.id===p.sessionId);check(cycle&&x&&x.type==='age'&&x.status==='planned','AGE absente ou clôturée.','AGE missing or closed.');check(x.date<=day,'AGE future.','Future AGE.');check(cycleParticipants(s,cycle).some(m=>m.id===p.memberId),'Membre hors cycle.','Member outside cycle.');x.attendance[p.memberId]=ageAttendance(p);break;
 }
 case 'attendance':{
  permitted(actor,['president','secretary','censor']);check(cycle,'Créez un cycle.','Create a cycle.');const x=cycle.sessions.find(x=>x.id===p.sessionId);check(x&&x.status==='planned','Séance introuvable ou clôturée.','Meeting not found or closed.');member(s,p.memberId);
  check(['present','late','absent','excused'].includes(p.status),'Présence invalide.','Invalid attendance.');check(!p.arrival||/^([01]\d|2[0-3]):[0-5]\d$/.test(p.arrival),'Heure invalide.','Invalid time.');
  let status=p.status;if(x.type==='age'&&p.arrival&&status!=='excused')status=p.arrival>'21:30'?'absent':p.arrival>'20:15'?'late':'present';
  check(status!=='excused'||(typeof p.reason==='string'&&p.reason.trim().length>=5),'Précisez le motif de l’absence justifiée.','Explain the excused absence.');
  check(!x.attendance[p.memberId]?.calls,'Utilisez le double appel AGE pour modifier cette présence.','Use AGE double roll call to edit this attendance.');
  x.attendance[p.memberId]={status,arrival:p.arrival||'',reason:String(p.reason||'').slice(0,500)};break;
 }
 case 'meetingDecision':{
  permitted(actor,office);const x=cycle?.sessions.find(x=>x.id===p.sessionId);check(x&&x.status==='planned','Séance clôturée ou absente.','Meeting closed or missing.');check(s.members.some(m=>m.id===p.ownerId&&m.active),'Responsable actif requis.','Active owner required.');check(/^20\d\d-\d\d-\d\d$/.test(p.due)&&!isNaN(Date.parse(p.due)),'Échéance invalide.','Invalid due date.');check(['open','done'].includes(p.status),'État invalide.','Invalid status.');const decision={id:p.id||uid(),text:text(p.text,1000),ownerId:p.ownerId,due:p.due,status:p.status,createdAt:now,updatedAt:now};x.decisions??=[];if(p.id){const old=x.decisions.find(d=>d.id===p.id);check(old,'Décision inconnue.','Unknown decision.');Object.assign(old,{...decision,createdAt:old.createdAt});}else{check(x.decisions.length<100,'Maximum 100 décisions.','Maximum 100 decisions.');x.decisions.push(decision);}break;
 }
 case 'notes':{permitted(actor,office);const x=cycle?.sessions.find(x=>x.id===p.sessionId);check(x&&x.status==='planned','Séance clôturée ou absente.','Meeting closed or missing.');x.notes=String(p.notes||'').slice(0,10000);break;}
 case 'receipt':{
  permitted(actor,finance);const m=member(s,p.memberId),amount=cents(p.amount),kind=text(p.kind,30);const kinds=['contribution','gold','membership','death','savings','operating','bureau','age_budget','replenishment','other_income'];check(kinds.includes(kind),'Type de versement invalide.','Invalid payment type.');
  let x=cycle?.sessions.find(x=>x.id===p.sessionId);if(p.sessionId)check(cycle?.status==='active'&&x&&x.status==='planned','Séance clôturée ou absente.','Meeting closed or missing.');
  if(kind==='other_income')check(x&&typeof p.memo==='string'&&p.memo.trim().length>=3,'Précisez la séance et le motif.','Meeting and description required.');
  if(kind==='contribution'){check(cycleParticipants(s,cycle).some(x=>x.id===m.id),'Membre non inscrit à ce cycle.','Member not enrolled in this cycle.');check(cycle?.status==='active'&&x?.type==='ordinary','Cotisation ordinaire réservée aux séances ordinaires actives.','Tontine contributions require an active ordinary meeting.');check(p.method==='cash','Le règlement impose un versement en espèces.','The rules require cash.');check(p.denominationConfirmed===true,'Confirmez les coupures de 20 $ et plus.','Confirm banknotes of $20 or more.');check(paidContribution(s,x.id,m.id)+amount<=cycle.amount*(cycle.participants?.find(p=>p.memberId===m.id)?.shares??m.shares),'Le versement dépasse la cotisation attendue.','Payment exceeds the expected contribution.');}
  if(['savings','gold'].includes(kind))check(!(s.goldSettlements||[]).some(v=>v.date>(x?.date||day)),'Répartition déjà clôturée pour cette date. Enregistrez l’apport à la date réelle suivante.','Distribution already closed for this date. Record the deposit on its subsequent actual date.');
  if(x&&['contribution','gold'].includes(kind)){
    check(!s.payments?.some(v=>!v.test&&v.sessionId===x.id&&v.memberId===m.id&&v.kind===kind&&['pending','creating'].includes(v.status)),'Un paiement en ligne est en cours pour cette cotisation.','Online payment pending for this obligation.',409);
    if(kind==='gold')check(amount+paidGold(s,x.id,m.id)<=s.settings.goldPerAge,'Plafond GOLD de l’AGE atteint. Saisissez tout complément séparément hors séance.','AGE GOLD limit reached. Record voluntary deposits separately.');
  }
  if(kind==='gold'&&x)check(x.type==='age','Les apports GOLD de séance sont collectés en AGE.','Meeting GOLD deposits are collected at AGE.');
  if(kind==='membership')check(balance(s,'membership_paid',m.id)+amount<=CHARTER.membership,'Le droit d’adhésion est de 500 $.','Membership fee is $500.');
  if(kind==='death')check(s.entries.filter(e=>e.kind==='death'&&e.memberId===m.id).reduce((a,e)=>a+e.amount,0)+amount<=CHARTER.death,'La dotation initiale est de 600 $.','The initial contribution is $600.');
  if(['operating','bureau'].includes(kind)){check(cycle,'Cycle requis.','Cycle required.');check(s.entries.filter(e=>e.cycleId===cycle.id&&e.memberId===m.id&&e.kind===kind).reduce((a,e)=>a+e.amount,0)+amount<=CHARTER[kind==='bureau'?'bureau':'operating'],'Contribution de 30 $ par cycle.','Contribution is $30 per cycle.');}
  const account=kind==='contribution'?'tontine':kind==='gold'?'gold':kind==='savings'?'savings':kind==='death'||kind==='replenishment'?'death':'association';
  const e=entry(s,actor,now,{memberId:m.id,amount,kind,account,sessionId:x?.id,memo:text(p.memo||'Versement / Payment',500)});
  if(kind==='membership')entry(s,actor,now,{memberId:m.id,amount,kind:'membership_tracking',account:'membership_paid',relatedId:e.id,sessionId:x?.id,memo:e.memo});break;
 }
 case 'reverse':{
  check(!s.entries.find(e=>e.id===p.id)?.relatedId?.startsWith('source-import:'),'Corrigez cette donnée dans le dossier du membre, rubrique Corrections.','Correct this imported record in the member profile.');
  permitted(actor,finance);const e=s.entries.find(e=>e.id===p.id);check(e&&e.actor!=='payment-provider'&&!e.relatedId?.startsWith('seizure:')&&e.relatedId!=='archived-rollup'&&['contribution','gold','membership','death','savings','operating','bureau','age_budget','replenishment','other_income'].includes(e.kind)&&e.amount>0,'Cette écriture ne peut pas être contrepassée ici.','This entry cannot be reversed here.');
  check(!s.entries.some(x=>x.relatedId===e.id&&x.kind===e.kind),'Écriture déjà contrepassée.','Entry already reversed.');check(!e.sessionId||cycle?.sessions.find(x=>x.id===e.sessionId)?.status==='planned','La séance est clôturée.','Meeting is closed.');check(balance(s,e.account)>=e.amount,'Fonds déjà utilisés.','Funds have already been used.');
  if(['savings','gold'].includes(e.kind))check(!(s.goldSettlements||[]).some(v=>v.date>e.date),'Cet apport a servi à une répartition clôturée. Une régularisation datée est nécessaire.','This deposit was used in a closed distribution. A dated adjustment is required.');
  if(e.kind==='savings')check(marketLiquidity(s).availableSavings>=e.amount&&savingsHolding(s,e.memberId!,day)-s.proposals.filter(q=>q.memberId===e.memberId&&q.kind==='savings_withdrawal'&&q.status==='pending').reduce((n,q)=>n+q.amount,0)>=e.amount,'Épargne déjà utilisée.','Savings already used.');if(e.kind==='contribution')check(!s.entries.some(x=>x.sessionId===e.sessionId&&x.kind==='payout'),'Attribution déjà décaissée.','Payout already disbursed.');if(e.kind==='gold')check(!s.loans.some(l=>l.status==='active'&&l.weights.some(w=>w.id===e.memberId)),'Capital engagé dans un prêt.','Capital is committed to an active loan.');
  entry(s,actor,now,{...e,id:uid(),at:now,date:day,actor:actor.id,amount:-e.amount,relatedId:e.id,memo:text(p.reason,500)});if(e.kind==='membership')entry(s,actor,now,{amount:-e.amount,kind:'membership_tracking',account:'membership_paid',memberId:e.memberId,memo:p.reason,relatedId:e.id});break;
 }
 case 'fine':{
  permitted(actor,['president','censor']);const m=member(s,p.memberId),rule=FINES.find(x=>x[0]===p.reason);check(rule,'Sanction inconnue.','Unknown penalty.');let amount=rule[1]*100;if(['tontine_late','failure_before','failure_after'].includes(rule[0]))amount*=cycle?.participants?.find(p=>p.memberId===m.id)?.shares??m.shares;
  if(p.sessionId)check(cycle?.sessions.some(x=>x.id===p.sessionId&&x.status==='planned'),'Séance invalide.','Invalid meeting.');addFine(s,m,p.sessionId,rule[0],amount,day);break;
 }
 case 'finePayment':{
  permitted(actor,finance);const f=s.fines.find(f=>f.id===p.id),a=cents(p.amount);check(f&&!f.waived&&a<=f.amount-f.paid,'Paiement supérieur au solde de la sanction.','Payment exceeds the penalty balance.');f.paid+=a;entry(s,actor,now,{memberId:f.memberId,amount:a,kind:'fine',account:'association',relatedId:f.id,sessionId:p.sessionId,memo:f.reason});break;
 }
 case 'waiveFine':{permitted(actor,['president']);const f=s.fines.find(f=>f.id===p.id);check(f&&!f.waived&&!f.paid,'Sanction déjà payée ou annulée.','Penalty paid or waived.');text(p.reason,500);f.waived=true;break;}
 case 'escalateFine':{permitted(actor,['president','censor']);const f=s.fines.find(f=>f.id===p.id);check(f&&!f.waived&&!f.doubled&&f.due<day&&f.paid<f.amount,'Sanction non éligible au doublement.','Penalty is not eligible for doubling.');f.amount=f.paid+2*(f.amount-f.paid);f.doubled=true;break;}
 case 'requestLoan':{
  check(cycle?.status==='active'&&s.settings.distributionAccepted,'Activez le cycle et validez la répartition.','Activate the cycle and approve distribution.');const m=member(s,p.memberId);if(actor.role==='member')check(m.id===actor.id,'Vous pouvez uniquement demander votre propre prêt.','You can only request your own loan.',403);else permitted(actor,[...finance,'investment_director']);
  check(!s.loans.some(l=>l.memberId===m.id&&['active','pending'].includes(l.status)),'Un prêt est déjà en cours.','A loan is already outstanding.');
  const due=nextDue(s,day);check(due,'Aucune prochaine AGE dans ce cycle.','No next AGE in this cycle.');const principal=cents(p.amount),interestMode=p.interestMode??'withheld';check(['withheld','added'].includes(interestMode),'Indiquez si les 5 % sont retenus au départ ou ajoutés à la fin.','State whether the 5% is withheld upfront or added at the end.'); // Preparation does not approve or reserve money. Final officers recheck the chosen amount before disbursement.
  s.loans.push({cycleId:cycle.id,id:uid(),memberId:m.id,principal,interestMode,...interestFor(principal,interestMode),due,paid:0,status:'pending',createdBy:actor.id,createdAt:now,weights:[],distributed:false,security:text(p.security,500)});break;
 }
 case 'approveLoan':{
  permitted(actor,['financial_secretary','investment_director']);const l=s.loans.find(l=>l.id===p.id);check(l&&l.status==='pending','Demande de prêt introuvable.','Loan request not found.');check(l.createdBy!==actor.id&&l.memberId!==actor.id,'Une autre personne du bureau doit approuver ce prêt.','Another committee officer must approve this loan.');check(l.due>day,'L’échéance est dépassée.','The due date has passed.');check(p.present===true,'La présence de l’emprunteur est obligatoire.','Borrower must be present.');
  const finalAmount=cents(p.amount);check(finalAmount<=l.principal,'Le montant accordé ne peut dépasser la demande du membre.','The approved amount cannot exceed the member request.');l.requestedPrincipal=l.principal;l.principal=finalAmount;l.interestMode??='withheld';Object.assign(l,interestFor(finalAmount,l.interestMode));l.approvedAt=now;
  const credit=requireCredit(s,l.memberId,l.principal,now,l.id);check(l.principal+l.interest<=(credit.collateralLimit||0),'Les garanties doivent couvrir le capital et les intérêts ajoutés.','Security must cover principal and added interest.');check(credit.due===l.due,'La prochaine AGE a changé. Refaire la demande.','The next AGE changed. Submit a new request.');check(member(s,l.memberId).docs,'Garanties documentées requises.','Documented security required.');
  l.weights=s.members.map(m=>({id:m.id,amount:marketHolding(s,m.id,day).amount??0})).filter(w=>w.amount>0);check(l.weights.length,'Aucun capital rapproché.','No verified capital.');
  l.savingsFinanced=Math.max(0,l.principal-marketLiquidity(s).availableGold);
  marketTransfer(s,actor,now,l.id,l.savingsFinanced);
  l.status='active';l.approvedBy=actor.id;
  entry(s,actor,now,{memberId:l.memberId,amount:-l.netDisbursed!,kind:'loan_disbursement',account:'gold',loanId:l.id,memo:l.interestMode==='withheld'?'Net remis après retenue de 5 % / Net disbursement after 5% withholding':'Capital remis, 5 % dus à l’échéance / Principal paid out, 5% due at maturity'});
  if(l.interestMode==='withheld'){
  entry(s,actor,now,{amount:-l.withheldInterest!,kind:'interest_withholding_transfer',account:'gold',loanId:l.id,memo:'Retenue à la source / Interest withheld'});
  entry(s,actor,now,{memberId:l.memberId,amount:l.withheldInterest!,kind:'loan_interest',account:'interest_pending',loanId:l.id,relatedId:'withheld:'+l.id,memo:'Intérêts prélevés à la source / Interest withheld at origination'});
  }
  s.notices.push({id:uid(),to:[l.memberId],subject:'Prêt validé / Loan approved',body:`Montant accordé / Approved amount: ${(l.principal/100).toFixed(2)} USD. Net remis / Net received: ${((l.netDisbursed||0)/100).toFixed(2)} USD. ${l.interestMode==='withheld'?'Intérêts déjà retenus / Interest already withheld':'Intérêts à payer en fin de période / Interest due at the end'}: ${(((l.withheldInterest||0)+l.interest)/100).toFixed(2)} USD. À rembourser / Total due: ${((l.principal+l.interest)/100).toFixed(2)} USD. Échéance / Deadline: ${l.due}.`,channel:'inapp',status:'published',at:now,scheduledFor:day,readBy:[]});break;
 }
 case 'repayLoan':{
  permitted(actor,[...finance,'investment_director']);const l=s.loans.find(l=>l.id===p.id),a=cents(p.amount);check(l&&l.status==='active'&&a<=outstanding(l),'Remboursement invalide.','Invalid repayment.');
  repay(s,actor,now,l,a,{sessionId:p.sessionId});break;
 }
 case 'requestRenewal':{
  const l=s.loans.find(l=>l.id===p.id);check(l&&l.status==='active'&&!l.renewedTo,'Prêt actif requis.','Active loan required.');check(!lateOwed(l),'Des intérêts de retard courent : ce prêt doit être soldé.','Late interest applies: this loan must be settled.');
  check(actor.id===l.memberId||['president','treasurer','financial_secretary','investment_director'].includes(actor.role),'Accès refusé.','Access denied.',403);
  check(l.renewal?.status!=='pending','Reconduction déjà en attente.','Renewal already pending.');check(day>=dateAdd(l.due,-14),'Reconduction disponible dans les 14 jours précédant l’AGE.','Renewal is available in the 14 days before AGE.');
  const due=nextDue(s,l.due>day?l.due:day);
  check(due,'Programmez la prochaine AGE avant la reconduction.','Schedule the next AGE before renewal.');check(['principal','total'].includes(p.basis),'Choisissez la base de reconduction.','Choose renewal basis.');
  const principalLeft=l.principal-Math.floor(l.paid*l.principal/(l.principal+l.interest)),interestLeft=outstanding(l)-principalLeft;
  const principal=p.basis==='total'?outstanding(l):principalLeft,carry=p.basis==='total'?0:interestLeft;check(principal>0,'Aucun principal à reconduire.','No principal to renew.');
  l.renewal={status:'pending',requestedBy:actor.id,at:now,paid:l.paid,due,principal,carry,newInterest:withheldFee(principal),basis:p.basis,reference:text(p.reference,500)};break;
 }
 case 'approveRenewal':{
  permitted(actor,['financial_secretary','investment_director']);const l=s.loans.find(l=>l.id===p.id),r=l?.renewal;
  check(l&&l.status==='active'&&r?.status==='pending'&&l.paid===r.paid&&!lateOwed(l),'Demande absente ou paiement modifié : préparez une nouvelle demande.','Request missing or payment changed: prepare a new request.');
  check(actor.id!==l.memberId&&actor.id!==r.requestedBy,'Approbation indépendante requise.','Independent approval required.');check(p.confirm===true&&r.due>day,'Confirmez la prochaine échéance.','Confirm the next due date.');
  check(r.due===nextDue(s,l.due>day?l.due:day),'Prochaine AGE modifiée : refaire la demande.','Next AGE changed: prepare a new request.');
  const a=creditAssessment(s,l.memberId,now,l.id);check(!a.blockers.filter(b=>b!=='funds').length&&r.principal+(l.interestMode==='withheld'?0:r.newInterest)+r.carry<=Math.max(0,(a.coveredAmount||0)-(a.existingDebt||0)),'Couverture insuffisante ou dossier à actualiser.','Insufficient security or profile needs updating.');
  if(l.interestMode==='withheld'){check(p.feePaid===true,'Enregistrez le règlement effectif des nouveaux intérêts avant de reconduire.','Confirm actual payment of the new interest before renewing.');text(p.feeReference,500);}
  const next:Loan={savingsFinanced:(l.savingsFinanced||0)-savingsReturned(l,Math.floor(l.paid*l.principal/(l.principal+l.interest))),interestMode:l.interestMode,withheldInterest:l.interestMode==='withheld'?r.newInterest:undefined,netDisbursed:0,id:uid(),cycleId:cycle?.id,previousLoanId:l.id,memberId:l.memberId,principal:r.principal,interest:(l.interestMode==='withheld'?0:r.newInterest)+r.carry,carriedInterest:r.carry,due:r.due,paid:0,status:'active',createdBy:r.requestedBy,createdAt:now,approvedBy:actor.id,approvedAt:now,weights:[],distributed:false,security:r.reference};
  if(l.interestMode==='withheld')entry(s,actor,now,{memberId:l.memberId,amount:r.newInterest,kind:'loan_interest',account:'interest_pending',loanId:next.id,memo:'Intérêts de reconduction reçus / Renewal interest received · '+p.feeReference});
  s.loans.push(next);l.status='renewed';l.renewedTo=next.id;r.status='approved';r.approvedBy=actor.id;break;
 }
 case 'cancelRenewal':{const l=s.loans.find(l=>l.id===p.id);check(l?.renewal?.status==='pending','Demande absente.','Request missing.');check(actor.id===l.renewal.requestedBy||['financial_secretary','investment_director'].includes(actor.role),'Accès refusé.','Access denied.',403);l.renewal.status='rejected';break;}
 case 'proposeExpense':{
  permitted(actor,finance);if(p.sessionId)check(cycle?.sessions.some(x=>x.id===p.sessionId&&x.status==='planned'&&x.date<=day),'Séance ouverte échue requise.','An open meeting whose date has been reached is required.');const kind=text(p.kind,30),amount=cents(p.amount);check(['expense','social','payout','savings_withdrawal'].includes(kind),'Type de sortie invalide.','Invalid disbursement type.');let account='association',m=p.memberId?member(s,p.memberId):undefined;
  if(kind==='social'){check(m,'Membre requis.','Member required.');const category=SOCIAL.find(x=>x[0]===p.category);check(category&&amount<=category[1]*100,'Montant d’aide supérieur au barème.','Assistance exceeds the policy limit.');check(m.completedCycles>=1&&balance(s,'membership_paid',m.id)>=CHARTER.membership&&s.entries.filter(e=>e.kind==='death'&&e.memberId===m.id).reduce((a,e)=>a+e.amount,0)>=CHARTER.death,'Conditions d’assistance non remplies : un cycle, adhésion et fonds décès complets.','Eligibility requires one completed cycle and paid membership/death funds.');
   if(['marriage','spouse'].includes(p.category))check(!s.proposals.some(x=>x.memberId===m!.id&&x.category===p.category&&x.status!=='rejected'),'Aide unique déjà demandée.','One-time assistance already requested.');
   if(p.category==='hospital'){check(Number(p.nights)>=3,'Trois nuits d’hospitalisation minimum.','At least three hospital nights required.');const recent=s.cycles.slice(-2).map(c=>c.id);check(!s.entries.some(e=>e.memberId===m!.id&&e.kind==='social'&&e.memo.startsWith('hospital:')&&recent.includes(e.cycleId)),'Hospitalisation déjà aidée sur les deux derniers cycles.','Hospital assistance already granted in the last two cycles.');}
   check(p.proof===true,'Confirmez la vérification des pièces justificatives.','Confirm supporting documents were verified.');account='death';
  }
  if(kind==='payout'){check(cycle&&m,'Cycle et membre requis.','Cycle and member required.');const x=cycle.sessions.find(x=>x.id===p.sessionId);check(x&&x.type==='ordinary'&&x.status==='planned','Pas de versement bénéficiaire en AGE ou après clôture.','No beneficiary payout at AGE or after closure.');const issue=payoutIssue(s,cycle,x,m.id);if(issue)check(false,...issue);check(!cycle.takeover?.tontineReview,'Rapprochez le journal avant de payer.','Reconcile ledger before payment.');
const share=x.beneficiaries.find(b=>b.memberId===m!.id)!.weight;check(share>0&&m.docs,'Bénéficiaire non programmé ou garanties manquantes.','Beneficiary not scheduled or documents missing.');check(paidContribution(s,x.id,m.id)===cycle.amount*(cycle.participants?.find(p=>p.memberId===m.id)?.shares??m.shares)||payoutSplit(s,{memberId:m.id,sessionId:x.id,amount}).contribution>0,'Le bénéficiaire doit avoir cotisé.','Beneficiary must have contributed.');const total=payoutAmount(cycle.amount,share);
   check(amount===total,'Le montant doit correspondre exactement au tour.','Amount must exactly match the scheduled payout.');check(!s.proposals.some(p=>p.sessionId===x.id&&p.memberId===m!.id&&p.kind==='payout'&&p.status!=='rejected'),'Versement déjà demandé.','Payout already requested.');account='tontine';
  }
  if(kind==='savings_withdrawal'){
   const age=cycle?.sessions.find(x=>x.date===day&&x.type==='age'&&x.status==='planned');
   check(age&&(!p.sessionId||p.sessionId===age.id)&&cycle?.status==='active','Retrait réservé au jour de l’AGE ouverte.','Withdrawals only on an open AGE date.');
   p={...p,sessionId:age.id};
   check(m&&m.completedCycles>=2&&p.noticeDate&&dateValid(p.noticeDate)&&dateAdd(p.noticeDate,14)<=day&&p.grandRepayment===true,'Retrait : deux cycles, préavis de 14 jours et grand remboursement requis.','Withdrawal requires two cycles, 14 days notice and the grand repayment date.');check(marketLiquidity(s).availableSavings>=amount&&savingsHolding(s,m.id,day)-s.proposals.filter(q=>q.memberId===m.id&&q.kind===kind&&q.status==='pending').reduce((n,q)=>n+q.amount,0)>=amount,'Solde épargne insuffisant.','Insufficient savings balance.');account='savings';}
  check(kind==='payout'||balance(s,account)>=amount,'Solde de caisse insuffisant.','Insufficient fund balance.');s.proposals.push({id:uid(),memberId:m?.id||'',amount,account,kind,memo:text(p.memo,500),createdBy:actor.id,status:'pending',createdAt:now,sessionId:p.sessionId||undefined,category:p.category});break;
 }
 case 'approveExpense':{
  permitted(actor,finance);let withheld:ReturnType<typeof payoutSplit>|null=null;const q=s.proposals.find(x=>x.id===p.id);check(q&&q.status==='pending','Demande introuvable.','Request not found.');check(q.kind!=='opening_release','Utilisez la feuille du jour pour rapprocher la reprise.','Use meeting sheet to reconcile opening balance.');check(q.createdBy!==actor.id&&q.memberId!==actor.id,'Approbation indépendante requise.','Independent approval required.');check(q.kind==='payout'||balance(s,q.account)>=q.amount,'Solde insuffisant.','Insufficient balance.');if(q.kind==='savings_withdrawal')check(cycle?.sessions.some(x=>x.id===q.sessionId&&x.type==='age'&&x.date===day)&&savingsHolding(s,q.memberId,day)>=q.amount,'Solde individuel insuffisant.','Insufficient individual balance.');if(q.sessionId)check(cycle?.sessions.find(x=>x.id===q.sessionId)?.status==='planned','Séance clôturée.','Meeting is closed.');if(q.kind==='payout'){const meeting=cycle?.sessions.find(x=>x.id===q.sessionId);check(cycle&&meeting&&q.amount===payoutAmount(cycle.amount,meeting.beneficiaries.filter(b=>b.memberId===q.memberId).reduce((a,b)=>a+b.weight,0)),'Montant obsolète : rejetez cette demande et préparez le versement sur 20 cotisations.','Outdated amount: reject this proposal and prepare the payout using 20 contributions.');const issue=payoutIssue(s,cycle,meeting,q.memberId);if(issue)check(false,...issue);
  check(!cycle.takeover?.tontineReview,'Rapprochez le journal avant de payer.','Reconcile ledger before payment.');
  const projected=meetingTontine(s,cycle,meeting).remaining-q.amount;
  if(projected<0||balance(s,'tontine')<q.amount||typeof p.paymentReference==='string'&&p.paymentReference.trim()){
   const proof=text(p.paymentReference||'',200);
   check(proof.length>=6,'Référence du paiement et origine des fonds requises.','Payment reference and funding source required.');
   q.memo+=' · '+proof;
  }
  check(p.payoutMethod==='cash'||p.payoutMethod==='bank_transfer','Indiquez le mode de versement : espèces ou virement bancaire.','Select cash or bank transfer.');
  check(meeting.date<=day,'Séance future.','Future meeting.');
  const paidOn=p.paidOn??day;
  check(dateValid(paidOn)&&paidOn>=meeting.date&&paidOn<=day,'Le paiement doit dater de la séance ou d’un jour ultérieur, au plus tard aujourd’hui.','Payment date must be between the meeting and today.');
  q.payoutMethod=p.payoutMethod;q.paidOn=paidOn;
  const split=payoutSplit(s,q);withheld=split.net<q.amount?split:null;
  if(withheld){
   check(!s.payments?.some(v=>!v.test&&v.sessionId===q.sessionId&&v.memberId===q.memberId&&v.kind==='contribution'&&['pending','creating'].includes(v.status)),'Un paiement en ligne est en cours pour cette cotisation.','Online payment pending for this obligation.',409);
   check(p.netConfirmed===split.net,'Une saisie s’applique. Net à remettre : '+(split.net/100).toFixed(2)+' $. Rechargez puis confirmez ce montant.','A seizure applies. Net to hand over: $'+(split.net/100).toFixed(2)+'. Refresh, then confirm this amount.',409);
  }
  check(split.contribution>0||paidContribution(s,q.sessionId!,q.memberId)===Math.round(cycle.amount*(cycle.participants?.find(m=>m.memberId===q.memberId)?.shares??member(s,q.memberId).shares)),'Cotisation du bénéficiaire à vérifier.','Check beneficiary contribution.');
  check(member(s,q.memberId).docs,'Garanties manquantes.','Documents missing.');}if(q.sessionId)check(cycle?.status==='active','Activez le cycle avant cette opération.','Activate the cycle before this operation.');q.status='approved';entry(s,actor,now,{...(q.kind==='payout'?{payoutMethod:q.payoutMethod,paidOn:q.paidOn}:{}),memberId:q.memberId||undefined,amount:-q.amount,kind:q.kind,account:q.account,memo:(q.category?q.category+': ':'')+q.memo,relatedId:q.id,sessionId:q.sessionId});
  if(withheld)withholdFromPayout(s,actor,now,q,withheld);
  if(q.kind==='social'){const ms=cycleParticipants(s,cycle);const parts=allocate(q.amount,ms.map(m=>({id:m.id,amount:1})));s.notices.push({id:uid(),to:ms.map(m=>m.id),subject:'Reconstitution du fonds / Fund replenishment',body:`Aide / Assistance: ${(q.amount/100).toFixed(2)} USD. Échéance / Due: ${monthAdd(day,2)}. Quote-part / Share: ${(Math.min(...parts.map(p=>p.amount))/100).toFixed(2)}–${(Math.max(...parts.map(p=>p.amount))/100).toFixed(2)} USD.`,channel:'inapp',status:'published',at:now,scheduledFor:day,readBy:[]});}break;
 }
 case 'reject':{permitted(actor,[...finance,'investment_director']);const q=s.proposals.find(q=>q.id===p.id)||s.loans.find(l=>l.id===p.id);check(q&&q.status==='pending','Demande introuvable.','Request not found.');check(actor.role!=='investment_director'||s.loans.some(l=>l.id===q.id),'Seules les décisions de prêt sont autorisées.','Only loan decisions are permitted.',403);text(p.reason,500);q.status='rejected';break;}
 case 'closeSession':{
  permitted(actor,finance);const x=cycle?.sessions.find(x=>x.id===p.id);check(cycle&&x&&x.status==='planned','Séance absente ou déjà clôturée.','Meeting missing or already closed.');check(x.date<=day,'Impossible de clôturer une séance future.','Cannot close a future meeting.');check(!s.proposals.some(q=>q.sessionId===x.id&&q.status==='pending'),'Traitez les versements en attente.','Process pending payouts first.');check(!cycle.takeover?.tontineReview,'Rapprochez le journal avant clôture.','Reconcile ledger before closure.');
  check(!s.payments?.some(v=>v.sessionId===x.id&&!v.test&&(['creating','pending','disputed'].includes(v.status)||v.disputed||v.unallocated)),'Paiements électroniques en attente.','Online payments pending.');
  const ms=byTurn(cycle,cycleParticipants(s,cycle));check(ms.every(m=>x.attendance[m.id]&&x.attendance[m.id].status!=='pending'&&(!x.attendance[m.id].calls||x.attendance[m.id].calls?.confirmed)),'Pointez tous les membres avant la clôture.','Record attendance for all members first.');
  if(x.type==='age'){check(!s.loans.some(l=>l.status==='active'&&l.due<=x.date&&!loanDefaulted(s,l.id)),'Traitez les prêts échus : remboursement, reconduction approuvée ou défaut constaté.','Resolve due loans: repayment, approved renewal or recorded default.');check(ms.every(m=>x.attendance[m.id].calls?.confirmed),'Confirmez les deux appels AGE ou justifiez les appels manquants.','Confirm both AGE calls or document missing calls.');
  if(!(s.goldSettlements||[]).some(v=>v.sessionId===x.id))settleGoldPeriod(s,actor,x.id,'Clôture AGE / AGE closing',now);}
  if(x.type==='age')for(const m of ms){const a=x.attendance[m.id];if(['absent','late'].includes(a.status)){const reason=a.status==='absent'?'age_absence':'age_late';if(!s.fines.some(f=>f.sessionId===x.id&&f.memberId===m.id&&f.reason===reason))addFine(s,m,x.id,reason,a.status==='absent'?CHARTER.absence:CHARTER.late,day);}}
  const entries=s.entries.filter(e=>(e.sessionId===x.id||e.obligationSessionId===x.id)&&e.account!=='membership_paid');x.report={id:uid(),closedAt:now,closedBy:actor.name,date:x.date,type:x.type,notes:x.notes,decisions:structuredClone(x.decisions||[]),attendance:structuredClone(x.attendance),entries:structuredClone(entries),fines:structuredClone(s.fines.filter(f=>f.sessionId===x.id)),totalIn:entries.filter(e=>e.amount>0&&e.account!=='membership_paid').reduce((a,e)=>a+e.amount,0),totalOut:-entries.filter(e=>e.amount<0&&e.account!=='membership_paid').reduce((a,e)=>a+e.amount,0),members:ms.map(m=>({id:m.id,name:m.name})),goldSettlement:x.type==='age'?structuredClone(s.goldSettlements?.find(v=>v.sessionId===x.id)):undefined,unpaid:x.type==='ordinary'?ms.map(m=>({id:m.id,amount:cycle.amount*(cycle.participants?.find(p=>p.memberId===m.id)?.shares??m.shares)-paidContribution(s,x.id,m.id)})).filter(v=>v.amount>0):ms.map(m=>({id:m.id,amount:Math.max(0,s.settings.goldPerAge-paidGold(s,x.id,m.id))})).filter(v=>v.amount>0)};Object.assign(x.report,meetingSnapshot(s,cycle,x));x.status='closed';if(cycle.drawn&&!cycle.callOrder&&orderLocked(cycle))cycle.callOrder=turns(cycle);break;
 }
 case 'closeCycle':{
  permitted(actor,['president']);check(cycle&&cycle.status==='active','Cycle actif requis.','Active cycle required.');
  const flags=closingChecks(s,cycle);
  check(!flags.meetings,'Toutes les séances doivent être clôturées.','All meetings must be closed.');
  check(!flags.loans&&!flags.proposals,'Soldez les prêts et demandes en cours.','Settle all loans and pending requests.');
  check(!flags.payments,'Rapprochez les paiements en attente ou contestés.','Reconcile pending or disputed payments.');
  check(!flags.balance,'Le fonds tontine doit être soldé : encaissez les arriérés ou faites constater le défaut pour que le bureau avance le déficit.','Tontine fund must be settled: collect arrears or record the default so the committee advances the deficit.');
  cycle.status='closed';cycleParticipants(s,cycle).forEach(m=>{s.members.find(x=>x.id===m.id)!.completedCycles++;});s.archiveIndex.push({id:cycle.id,name:cycle.name,at:now});break;
 }
 case 'message':{
  permitted(actor,office);check(['inapp','email'].includes(p.channel),'Canal invalide.','Invalid channel.');const to=p.to==='all'?s.members.filter(m=>m.active).map(m=>m.id):p.to;check(Array.isArray(to)&&to.length>0&&to.length<=250&&new Set(to).size===to.length,'Destinataires invalides.','Invalid recipients.');to.forEach(id=>member(s,id));
  const scheduledFor=p.scheduledFor||day;check(dateValid(scheduledFor),'Date invalide.','Invalid date.');s.notices.push({id:uid(),to,category:p.to==='all'?(p.category==='news'?'news':'announcement'):'personal',subject:text(p.subject,180),body:text(p.body,10000),channel:p.channel,status:p.channel==='email'?'draft':scheduledFor<=day?'published':'queued',at:now,scheduledFor,readBy:[]});break;
 }
 case 'readNotice':{const n=s.notices.find(n=>n.id===p.id);check(n&&n.to.includes(actor.id)&&(['published','sent'].includes(n.status)||n.channel==='inapp'&&n.status==='queued')&&n.scheduledFor<=day,'Message indisponible.','Message unavailable.',403);if(!n.readBy.includes(actor.id))n.readBy.push(actor.id);break;}
 default:throw new RuleError('Action inconnue / Unknown action');
 }
 const details=JSON.stringify(p,(_k,v)=>typeof v==='string'?v.slice(0,1000):v);
 s.audit.push({id:uid(),at:now,actor:actor.id,action,detail:details.length<=4000?details:JSON.stringify({name:String(p.name||'').slice(0,80),start:p.start,end:p.end,amount:p.amount,participants:p.participants?.length,reference:String(p.reference||'').slice(0,500),recordId:s.cyclePlan?.id,summary:true})});return s;
}
export function visibleState(s:State,actor:Member):State{
 const day=businessDay(new Date().toISOString(),s.settings.timezone);s=stripPrivateFields(structuredClone(s),actor);s.dossiers=(s.dossiers||[]).filter(d=>canReadDossier(actor,d));for(const n of s.notices)if(n.channel==='inapp'&&n.status==='queued'&&n.scheduledFor<=day)n.status='published';
 if(!['president','treasurer','financial_secretary','secretary'].includes(actor.role))delete s.cyclePlan;if(actor.role!=='president')s.adminAccessRequests=(s.adminAccessRequests||[]).filter(r=>r.memberId===actor.id);if(['president','treasurer','auditor','financial_secretary','investment_director'].includes(actor.role))return s;
 const copy:State=structuredClone(s);for(const c of copy.cycles)delete c.sheetReference;if(actor.role!=='secretary')delete copy.cyclePlan;copy.goldBases=(copy.goldBases||[]).filter(b=>!b.pending&&!b.rejected&&b.memberId===actor.id);copy.goldSettlements=[];copy.defaults=(copy.defaults||[]).filter(d=>d.memberId===actor.id&&d.status==='confirmed'&&!['secretary','censor'].includes(actor.role));copy.sourceCorrections=(copy.sourceCorrections||[]).filter(v=>v.memberId===actor.id);copy.adminAccessRequests=(copy.adminAccessRequests||[]).filter(r=>r.memberId===actor.id);copy.audit=[];copy.processed=[];copy.admissions=actor.role==='secretary'?(copy.admissions||[]).filter(a=>a.status==='pending').map(a=>({...a,userId:''})):[];copy.sourceReviews={};copy.creditVerifications=(copy.creditVerifications||[]).filter(v=>v.memberId===actor.id);copy.loanIntentions=(copy.loanIntentions||[]).filter(v=>v.memberId===actor.id).map(i=>({...i,assessment:{...i.assessment,fundLimit:null}}));copy.sourcePayouts=(copy.sourcePayouts||[]).filter(p=>p.memberId===actor.id);copy.payments=(copy.payments||[]).filter(p=>p.memberId===actor.id);
 if(actor.role==='secretary'){copy.entries=[];copy.loans=[];copy.fines=[];copy.proposals=[];copy.cycles.forEach(c=>c.sessions.forEach(x=>{if(x.report)x.report=undefined;}));return copy;}
 if(actor.role==='censor'){copy.members=copy.members.map(m=>({...m,email:m.id===actor.id?m.email:'',sourceEmail:undefined,phone:m.id===actor.id?m.phone:undefined,userId:undefined,docs:false,consent:false}));copy.entries=[];copy.loans=[];copy.proposals=[];copy.notices=copy.notices.filter(n=>n.to.includes(actor.id)&&['published','sent'].includes(n.status)&&n.scheduledFor<=day);copy.cycles.forEach(c=>c.sessions.forEach(x=>{x.report=undefined;}));return copy;}
 copy.members=copy.members.filter(m=>m.id===actor.id);copy.entries=copy.entries.filter(e=>e.memberId===actor.id);copy.loans=copy.loans.filter(l=>l.memberId===actor.id).map(l=>({...l,weights:[],savingsFinanced:undefined}));copy.fines=copy.fines.filter(f=>f.memberId===actor.id);copy.proposals=copy.proposals.filter(p=>p.memberId===actor.id);copy.notices=copy.notices.filter(n=>n.to.includes(actor.id)&&['published','sent'].includes(n.status)&&n.scheduledFor<=day).map(n=>({...n,to:[actor.id],readBy:n.readBy.filter(id=>id===actor.id)}));copy.cycles.forEach(c=>{c.callOrder=turns(c).filter(t=>t.memberId===actor.id);c.participants=c.participants?.filter(p=>p.memberId===actor.id);c.drawProof=undefined;c.drawResult=undefined;c.standings=undefined;c.drawBy=undefined;c.sessions.forEach(x=>{x.notes='';x.decisions=[];x.report=undefined;x.attendance=Object.fromEntries(Object.entries(x.attendance).filter(([id])=>id===actor.id));x.beneficiaries=x.beneficiaries.filter(b=>b.memberId===actor.id);});});return copy;
}
// Compaction preserves every accounting balance; immutable full snapshots remain in yearly archives.
export function compactState(original:State):State{return structuredClone(original);}
