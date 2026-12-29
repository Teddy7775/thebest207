import assert from 'node:assert/strict';
import {test} from 'node:test';
import {emptyState,applyAction,balance,outstanding,paidContribution,visibleState,closingChecks} from '../lib/domain.ts';
import {arrearsOf,defaultAdvance,defaultOutstanding,payoutSplit} from '../lib/defaults.ts';
import {goldHolding,savingsHolding,marketLiquidity,goldPeriodPreview} from '../lib/gold-operations.ts';
import {meetingTontine} from '../lib/tontine.ts';
import {accrueLateInterest} from '../lib/late-interest.ts';

const start='2026-07-01T21:00:00Z',after='2026-07-06T21:00:00Z',turn='2026-07-18T21:00:00Z',age='2026-09-19T21:00:00Z',late='2026-09-21T21:00:00Z';
const act=(s,id,a,p,at=start)=>applyAction(s,id,a,p,at);
const refuses=(fn,pattern)=>assert.throws(fn,e=>pattern.test(e.message)||assert.fail(e.message));
const session=(id,date,type='ordinary',beneficiaries=[])=>({id,date,type,status:'planned',notes:'',attendance:{},beneficiaries});
function fixture(){
 const s=emptyState();
 s.members=[['p','president'],['t','financial_secretary'],['f','financial_secretary'],['d','investment_director'],['a','member'],['b','member']].map(([id,role])=>({id,name:id,email:id+'@example.com',role,shares:1,groups:[1],active:true,completedCycles:2,joined:'2024-01-01',docs:true,consent:false}));
 s.cycles=[{id:'c',name:'Cycle',start:'2026-01-03',end:'2026-12-31',amount:100000,status:'active',drawn:true,rulesAccepted:true,sessions:[
  session('one','2026-07-04'),session('two','2026-07-18','ordinary',[{memberId:'a',weight:.25,ticket:'x'}]),session('age','2026-09-19','age'),session('next','2026-12-19','age')]}];
 s.settings.distributionAccepted=true;
 return s;
}
// Every cent the community holds, except the member-fee tracking mirror.
const cash=s=>s.entries.filter(e=>e.account!=='membership_paid').reduce((n,e)=>n+e.amount,0);
function funded(gold={a:300000,b:1000000}){
 let s=fixture();
 for(const [memberId,amount] of Object.entries(gold))s=act(s,'t','receipt',{memberId,kind:'gold',amount,memo:'GOLD'});
 return s;
}
function verified(s,at=start){
 s.creditPolicy={id:'x',goldPercent:100,tontinePercent:100,validDays:90,cashReserve:0,adoptedAt:start,adoptedBy:'p',reference:'Politique de test'};
 s.creditVerifications=s.members.map(m=>({id:'v'+m.id,memberId:m.id,cycleId:'c',at,by:'p',reference:'Test',goldOwned:goldHolding(s,m.id,'2026-07-01'),goldBlocked:0,externalDebt:0,legacyArrears:0,futureTontineNet:100000,hasBenefited:false,expected:100000,onTime:100000,entryIds:s.entries.filter(e=>e.memberId===m.id).map(e=>e.id)}));
 return s;
}
function lend(s,interestMode,amount=100000){
 s=act(verified(s),'t','requestLoan',{memberId:'a',amount,interestMode,security:'Garantie vérifiée'});
 return act(s,'f','approveLoan',{id:s.loans[0].id,present:true,amount});
}
const cash20={method:'cash',denominationConfirmed:true};
// Everyone but the listed members pays; the meeting is then closed.
function closed(s,id='one',missing=['a'],at='2026-07-04T21:00:00Z'){
 for(const m of s.members){
  if(!missing.includes(m.id)&&paidContribution(s,id,m.id)<100000)s=act(s,'t','receipt',{memberId:m.id,sessionId:id,kind:'contribution',amount:100000-paidContribution(s,id,m.id),memo:'x',...cash20},at);
  s=act(s,'p','attendance',{sessionId:id,memberId:m.id,status:'present'},at);
 }
 return act(s,'t','closeSession',{id},at);
}
const ref='Relances des 5 et 6, PV du bureau';
function recorded(s,p,at=after){
 s=act(s,'t','declareDefault',{memberId:'a',reference:ref,...p},at);
 return act(s,'d','decideDefault',{id:s.defaults.at(-1).id,approve:true,confirm:true},at);
}

const pendingSeizure=(s,id)=>{const file=s.dossiers.find(f=>f.defaultId===id);return {id:file.id,messageId:file.messages.findLast(m=>m.decision?.status==='pending')?.id};};
function seize(s,p,at=after,proposer='d',signer='f'){
 s=act(s,proposer,'seizeDefault',{reference:ref,confirm:true,...p},at);
 return act(s,signer,'decideDossier',{...pendingSeizure(s,p.id),approve:true,confirm:true},at);
}

test('les deux modes d’intérêt annoncent un net et un total dû différents',()=>{
 const w=lend(funded(),'withheld').loans[0],x=lend(funded(),'added');
 assert.deepEqual([w.netDisbursed,w.withheldInterest,outstanding(w)],[95000,5000,100000]);
 const l=x.loans[0];
 assert.deepEqual([l.netDisbursed,l.withheldInterest,l.interest,outstanding(l)],[100000,0,5000,105000]);
 assert.equal(balance(x,'interest_pending'),0);assert.equal(balance(x,'gold'),1200000);
 assert.match(x.notices.at(-1).body,/Total due: 1050\.00 USD/);
 refuses(()=>act(funded(),'t','requestLoan',{memberId:'a',amount:1000,interestMode:'free',security:'x'}),/retenus au départ/);
});
test('sans précision, l’ancien mode retenu au départ est conservé',()=>assert.equal(lend(funded()).loans[0].interestMode,'withheld'));
test('intérêts ajoutés : répartis seulement une fois encaissés',()=>{
 let s=lend(funded(),'added');
 assert.equal(goldPeriodPreview(s,'age').interest,0);
 s=act(s,'t','repayLoan',{id:s.loans[0].id,amount:105000},age);
 assert.equal(s.loans[0].status,'paid');
 s=act(s,'t','settleGoldPeriod',{sessionId:'age',reference:'AGE',confirm:true},age);
 assert.equal(balance(s,'association'),1000);assert.equal(balance(s,'gold'),1304000);assert.equal(cash(s),1305000);
});
test('intérêts ajoutés : la garantie doit couvrir capital et intérêts',()=>{
 // Security is 3 000 (GOLD) + 1 000 (tontine): the principal fits, the added interest does not.
 lend(funded(),'withheld',400000);
 refuses(()=>lend(funded(),'added',400000),/capital et les intérêts/);
});
test('prêt financé par l’épargne : les 4 % s’ajoutent au GOLD, au prorata des avoirs GOLD',()=>{
 let s=funded({a:300000,p:100000});
 s=act(s,'t','receipt',{memberId:'b',kind:'savings',amount:300000,memo:'Épargne'});
 s=act(s,'d','setLoanFunding',{source:'savings',reference:'Projet voté en AGE'});
 assert.equal(marketLiquidity(s).available,300000);
 s=lend(s,'withheld');
 assert.equal(s.loans[0].savingsFinanced,100000);assert.equal(balance(s,'gold'),400000);assert.equal(balance(s,'savings'),200000);
 s=act(s,'t','settleGoldPeriod',{sessionId:'age',reference:'AGE',confirm:true},age);
 assert.deepEqual(['a','p','b'].map(id=>goldHolding(s,id,'2026-09-19')),[303000,101000,0]);
 assert.equal(savingsHolding(s,'b','2026-09-19'),300000);assert.equal(balance(s,'association'),1000);assert.equal(balance(s,'interest_pending'),0);
});
test('intérêt composé : l’intérêt ajouté au GOLD compte à la période suivante',()=>{
 let s=lend(funded({a:300000,b:100000}),'withheld');
 s=act(s,'t','settleGoldPeriod',{sessionId:'age',reference:'AGE',confirm:true},age);
 assert.deepEqual(goldPeriodPreview(s,'next').weights.map(w=>[w.id,w.amount]),[['a',303000],['b',101000]]);
});
test('seuls la présidence et le gestionnaire changent la source des prêts',()=>{
 refuses(()=>act(funded(),'t','setLoanFunding',{source:'savings',reference:'x'}),/rôle/);
 refuses(()=>act(funded(),'d','setLoanFunding',{source:'gold',reference:'x'}),/autre source/);
});
test('arriéré payé après clôture : crédité à la séance d’origine, sans payer deux fois la séance du jour',()=>{
 let s=closed(fixture()),report=structuredClone(s.cycles[0].sessions[0].report);
 assert.deepEqual(arrearsOf(s,'a').map(r=>[r.sessionId,r.remaining]),[['one',100000]]);
 s=act(s,'t','arrearsPayment',{memberId:'a',kind:'contribution',amount:40000,sessionId:'two',...cash20},turn);
 assert.equal(paidContribution(s,'one','a'),40000);assert.equal(paidContribution(s,'two','a'),0);
 refuses(()=>act(s,'t','arrearsPayment',{memberId:'a',kind:'contribution',amount:60001,...cash20},turn),/dépasse les arriérés/);
 refuses(()=>act(s,'t','arrearsPayment',{memberId:'a',kind:'contribution',amount:60000},turn),/espèces/);
 s=act(s,'t','arrearsPayment',{memberId:'a',kind:'contribution',amount:60000,...cash20},turn);
 assert.equal(arrearsOf(s,'a').length,0);assert.deepEqual(s.cycles[0].sessions[0].report,report);
 assert.equal(meetingTontine(s,s.cycles[0],s.cycles[0].sessions[1]).opening,600000);
});
test('un seul versement solde les plus anciens arriérés en premier',()=>{
 let s=closed(closed(fixture()),'two',['a'],turn);
 s=act(s,'t','arrearsPayment',{memberId:'a',kind:'contribution',amount:150000,...cash20},'2026-07-20T21:00:00Z');
 assert.deepEqual([paidContribution(s,'one','a'),paidContribution(s,'two','a')],[100000,50000]);
});
test('le constat exige le gestionnaire des fonds et un responsable financier',()=>{
 let s=closed(fixture());
 const declared=act(s,'t','declareDefault',{memberId:'a',kind:'contribution',reference:ref},after),id=declared.defaults[0].id,yes={id,approve:true,confirm:true};
 refuses(()=>act(declared,'t','decideDefault',yes,after),/deux personnes/);
 refuses(()=>act(declared,'p','decideDefault',yes,after),/deux personnes/);
 refuses(()=>act(declared,'a','decideDefault',yes,after),/rôle/);
 refuses(()=>act(declared,'d','seizeDefault',{id,source:'gold',amount:1,reference:ref,confirm:true},after),/constaté/);
 assert.equal(act(declared,'d','decideDefault',yes,after).defaults[0].status,'confirmed');
 refuses(()=>act(s,'t','declareDefault',{memberId:'b',kind:'contribution',reference:ref},after),/Aucune cotisation/);
 refuses(()=>act(s,'t','declareDefault',{memberId:'t',kind:'contribution',reference:ref},after),/Un autre responsable/);
});
test('le bureau avance le déficit, puis est remboursé par le paiement tardif',()=>{
 let s=closed(fixture());
 s=act(s,'t','receipt',{memberId:'b',kind:'membership',amount:50000,memo:'Adhésion'},after);
 const total=cash(s);
 s=recorded(s,{kind:'contribution'});
 const d=s.defaults[0];
 assert.equal(balance(s,'association'),0);assert.equal(defaultAdvance(s,d),50000);assert.equal(defaultOutstanding(s,d),100000);
 assert.equal(paidContribution(s,'one','a'),0);assert.equal(cash(s),total);
 // The fund was short: a later top-up completes the advance.
 s=act(s,'t','receipt',{memberId:'p',kind:'membership',amount:50000,memo:'Adhésion'},after);
 s=act(s,'t','coverDefault',{id:d.id},after);
 assert.equal(defaultAdvance(s,d),100000);assert.equal(closingChecks(s,s.cycles[0]).balance,600000);
 refuses(()=>act(s,'t','coverDefault',{id:d.id},after),/Rien à couvrir/);
 s=act(s,'t','arrearsPayment',{memberId:'a',kind:'contribution',amount:30000,...cash20},after);
 assert.equal(defaultAdvance(s,d),70000);assert.equal(balance(s,'association'),30000);
 s=act(s,'t','arrearsPayment',{memberId:'a',kind:'contribution',amount:70000,...cash20},after);
 assert.equal(defaultAdvance(s,d),0);assert.equal(balance(s,'association'),100000);assert.equal(balance(s,'tontine'),600000);
});
test('saisie sur GOLD pour une cotisation : aucun argent créé, écriture non annulable seule',()=>{
 let s=recorded(closed(funded()),{kind:'contribution'});
 const id=s.defaults[0].id,total=cash(s),p={id,source:'gold',amount:100000,reference:ref,confirm:true};
 refuses(()=>act(s,'d','seizeDefault',{...p,amount:100001},after),/dépasse la dette/);
 s=seize(s,p);
 assert.equal(goldHolding(s,'a','2026-07-06'),200000);assert.equal(balance(s,'gold'),1200000);assert.equal(balance(s,'tontine'),600000);assert.equal(cash(s),total);
 assert.equal(defaultOutstanding(s,s.defaults[0]),0);
 refuses(()=>act(s,'t','reverse',{id:s.entries.find(e=>e.kind==='contribution'&&e.memberId==='a').id,reason:'x'},after),/contrepassée/);
 refuses(()=>act(s,'d','seizeDefault',p,after),/non soldé/);
});
test('saisie sur GOLD pour un prêt échu, dans les deux modes',()=>{
 for(const [mode,due] of [['withheld',100000],['added',105000]]){
  let s=lend(funded(),mode);
  refuses(()=>act(s,'t','declareDefault',{memberId:'a',kind:'loan',loanId:s.loans[0].id,reference:ref},after),/échu/);
  s=recorded(s,{kind:'loan',loanId:s.loans[0].id},late);
  const total=cash(s);
  s=seize(s,{id:s.defaults[0].id,source:'gold',amount:due},late,'f','d');
  assert.equal(s.loans[0].status,'paid');assert.equal(goldHolding(s,'a','2026-09-21'),300000-due);assert.equal(cash(s),total);
 }
});
test('prêt financé par l’épargne puis saisi : la caisse épargne est reconstituée',()=>{
 let s=funded({a:300000});
 s=act(s,'t','receipt',{memberId:'b',kind:'savings',amount:200000,memo:'Épargne'});
 s=act(s,'d','setLoanFunding',{source:'savings',reference:'Projet voté'});
 s=lend(s,'withheld');assert.equal(balance(s,'savings'),100000);
 s=recorded(s,{kind:'loan',loanId:s.loans[0].id},late);
 s=seize(s,{id:s.defaults[0].id,source:'gold',amount:100000},late,'f','d');
 assert.equal(balance(s,'savings'),200000);assert.equal(balance(s,'gold'),200000);assert.equal(goldHolding(s,'a','2026-09-21'),200000);
});
test('saisie sur tontine : retenue au prochain bénéfice, net annoncé et confirmé',()=>{
 let s=recorded(closed(funded()),{kind:'contribution'});
 const id=s.defaults[0].id;
 s=seize(s,{id,source:'tontine',amount:100000});
 for(const m of s.members)if(m.id!=='a')s=act(s,'t','receipt',{memberId:m.id,sessionId:'two',kind:'contribution',amount:100000,memo:'x',...cash20},turn);
 // The member did not pay today either: the contribution is kept from the payout first.
 s=act(s,'t','proposeExpense',{kind:'payout',memberId:'a',sessionId:'two',amount:500000,memo:'Tour'},turn);
 const q=s.proposals.at(-1),split=payoutSplit(s,q),pay={id:q.id,payoutMethod:'cash'};
 assert.deepEqual([split.contribution,split.seized[0].amount,split.net],[100000,100000,300000]);
 refuses(()=>act(s,'p','approveExpense',pay,turn),/Net à remettre : 3000\.00/);
 const before=balance(s,'tontine');
 s=act(s,'p','approveExpense',{...pay,netConfirmed:300000},turn);
 assert.equal(before-balance(s,'tontine'),300000);
 assert.equal(paidContribution(s,'one','a'),100000);assert.equal(paidContribution(s,'two','a'),100000);
 assert.equal(defaultOutstanding(s,s.defaults[0]),0);
 assert.equal(closingChecks(s,s.cycles[0]).balance,balance(s,'tontine'));
});
test('la saisie sur tontine ne dépasse pas les tours restants',()=>{
 let s=funded({a:900000,b:100000});
 s=lend(s,'withheld',800000);
 s=recorded(s,{kind:'loan',loanId:s.loans[0].id},late);
 refuses(()=>act(s,'d','seizeDefault',{id:s.defaults[0].id,source:'tontine',amount:500001,reference:ref,confirm:true},late),/ne couvre pas/);
});
test('un prêt en défaut constaté ne bloque plus la clôture de l’AGE',()=>{
 let s=lend(funded(),'withheld');
 for(const m of s.members)s=act(s,'p','ageRollCall',{sessionId:'age',memberId:m.id,confirmed:true,first:'present',second:'present',status:'present',arrival:'20:00'},age);
 refuses(()=>act(s,'t','closeSession',{id:'age'},age),/défaut constaté/);
 s=recorded(s,{kind:'loan',loanId:s.loans[0].id},age);
 s=act(s,'t','closeSession',{id:'age'},age);
 assert.equal(outstanding(s.loans[0]),100000);assert.equal(closingChecks(s,s.cycles[0]).loans,0);
});
test('le cycle se clôture avec le déficit avancé ; la dette suit le membre au cycle suivant',()=>{
 let s=closed(fixture());
 for(const id of ['b','p'])s=act(s,'t','receipt',{memberId:id,kind:'membership',amount:50000,memo:'Adhésion'},after);
 s.cycles[0].sessions=s.cycles[0].sessions.slice(0,1);
 // Beneficiaries received the 6 000 expected from this meeting: 1 000 is missing.
 s.entries.push({id:'paid',at:after,date:'2026-07-04',cycleId:'c',sessionId:'one',memberId:'b',kind:'payout',account:'tontine',amount:-600000,memo:'x',actor:'t'});
 refuses(()=>act(s,'p','closeCycle',{},after),/défaut/);
 s=act(recorded(s,{kind:'contribution'}),'p','closeCycle',{},after);
 assert.equal(s.cycles[0].status,'closed');assert.equal(arrearsOf(s,'a')[0].remaining,100000);
 s=act(s,'t','arrearsPayment',{memberId:'a',kind:'contribution',amount:100000,...cash20},turn);
 assert.equal(balance(s,'association'),100000);assert.equal(balance(s,'tontine'),0);assert.equal(s.entries.at(-1).cycleId,'c');
});
test('un membre ne voit que ses propres défauts constatés',()=>{
 const s=recorded(closed(fixture()),{kind:'contribution'}),view=id=>visibleState(s,s.members.find(m=>m.id===id)).defaults;
 assert.equal(view('a').length,1);assert.equal(view('b').length,0);assert.equal(view('d').length,1);
});

test('une saisie attend la seconde signature et ne s’exécute qu’une fois',()=>{
 let s=recorded(closed(funded()),{kind:'contribution'});
 const id=s.defaults[0].id,p={id,source:'gold',amount:100000,reference:ref,confirm:true},gold=balance(s,'gold');
 s=act(s,'t','seizeDefault',p,after);
 assert.equal(balance(s,'gold'),gold);
 refuses(()=>act(s,'d','seizeDefault',p,after),/attend déjà/);
 const yes={...pendingSeizure(s,id),approve:true,confirm:true};
 for(const officer of ['t','p','f'])refuses(()=>act(s,officer,'decideDossier',yes,after),/deux personnes/);
 // The debt was paid in the meantime: nothing may be seized any more.
 const paid=act(s,'t','arrearsPayment',{memberId:'a',kind:'contribution',amount:100000,...cash20},after);
 refuses(()=>act(paid,'d','decideDossier',yes,after),/dépasse la dette/);
 s=act(s,'d','decideDossier',yes,after);
 assert.equal(gold-balance(s,'gold'),100000);
 refuses(()=>act(s,'d','decideDossier',yes,after),/en attente/);
});
const vote={enabled:true,reference:'PV AGE du 1er juillet',confirm:true};
function overdue(mode,voted=start){
 let s=funded();if(voted)s=act(s,'p','setLateInterest',vote,voted);
 s=lend(s,mode);return recorded(s,{kind:'loan',loanId:s.loans[0].id},late);
}
const read=(s,at)=>accrueLateInterest(structuredClone(s),at.slice(0,10),at);
test('intérêts de retard : rien sans vote, puis 5 % du principal par trimestre entamé',()=>{
 assert.equal(outstanding(read(overdue('added',''),'2026-12-20T21:00:00Z').loans[0]),105000);
 const s=overdue('added');
 assert.equal(outstanding(read(s,late).loans[0]),110000);
 assert.equal(outstanding(read(read(s,late),late).loans[0]),110000);
 // On the day of the next AGE the second period has not started yet.
 assert.equal(outstanding(read(s,'2026-12-19T21:00:00Z').loans[0]),110000);
 assert.equal(outstanding(read(s,'2026-12-20T21:00:00Z').loans[0]),115000);
 refuses(()=>act(funded(),'t','setLateInterest',vote),/rôle/);
});
test('le vote ne s’applique pas aux trimestres déjà commencés',()=>{
 let s=act(overdue('withheld',''),'p','setLateInterest',vote,late);
 assert.equal(outstanding(read(s,'2026-12-19T21:00:00Z').loans[0]),100000);
 assert.equal(outstanding(read(s,'2026-12-20T21:00:00Z').loans[0]),105000);
});
test('un paiement règle d’abord la dette, et réduit les intérêts du trimestre suivant',()=>{
 let s=overdue('withheld');s=read(s,late);
 s=act(s,'t','repayLoan',{id:s.loans[0].id,amount:60000},late);
 s=read(s,'2026-12-20T21:00:00Z');
 assert.deepEqual(s.loans[0].late.map(v=>v.amount),[5000,2000]);assert.equal(outstanding(s.loans[0]),47000);
 s=act(s,'t','repayLoan',{id:s.loans[0].id,amount:40000},'2026-12-20T21:00:00Z');
 assert.equal(s.loans[0].status,'active');assert.equal(outstanding(s.loans[0]),7000);
 s=act(s,'t','repayLoan',{id:s.loans[0].id,amount:7000},'2026-12-20T21:00:00Z');
 assert.equal(s.loans[0].status,'paid');
 assert.equal(s.entries.filter(e=>e.late).reduce((n,e)=>n+e.amount,0),7000);
});
test('les intérêts de retard encaissés sont répartis à l’AGE suivante, 4/5 au GOLD',()=>{
 for(const mode of ['withheld','added']){
  let s=funded();s=act(s,'p','setLateInterest',vote);s=lend(s,mode);
  s=recorded(s,{kind:'loan',loanId:s.loans[0].id},'2026-09-20T21:00:00Z');
  // The September period is closed first, with the loan still unpaid.
  s=act(s,'t','settleGoldPeriod',{sessionId:'age',reference:'AGE',confirm:true},'2026-09-20T21:00:00Z');
  const before=balance(s,'gold')+100000,fee=balance(s,'association');
  s=act(s,'t','repayLoan',{id:s.loans[0].id,amount:outstanding(read(s,late).loans[0])},late);
  const interest=mode==='added'?10000:5000;
  assert.equal(goldPeriodPreview(s,'next').interest,interest);
  s=act(s,'t','settleGoldPeriod',{sessionId:'next',reference:'AGE',confirm:true},'2026-12-19T21:00:00Z');
  assert.equal(balance(s,'interest_pending'),0);assert.equal(balance(s,'association')-fee,interest/5);assert.equal(balance(s,'gold'),before+interest*4/5);
 }
});
