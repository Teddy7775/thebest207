import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,applyAction,visibleState,activeCycle,cycleParticipants,closingChecks,paidContribution} from '../lib/domain.ts';
import {followUp} from '../lib/follow-up.ts';
import {newPayment} from '../lib/payments/ledger.ts';

const start='2027-01-02',now=start+'T20:00:00Z';
const plan={name:'Next',start,end:'2027-11-01',ageDates:[start,'2027-04-03','2027-07-10'],amount:100000,reference:'Minutes 22',
 participants:[{memberId:'a',shares:.5,groups:[1]},{memberId:'b',shares:1.5,groups:[2,3]}]};
function fixture(){
 const s=emptyState();
 s.members=['financial_secretary','secretary','member','member','auditor'].map((role,i)=>({id:['p','s','a','b','u'][i],name:role,role,active:true,shares:1,groups:[6],completedCycles:0,joined:'2025-01-01',email:'example'+i+'@example.test',docs:true,consent:true}));
 return s;
}
const act=(s,id,action,p={})=>applyAction(s,id,action,p,now);
function opened(){
 const s=act(fixture(),'p','saveCyclePlan',plan);
 return act(s,'p','openCyclePlan',{confirm:true,planId:s.cyclePlan.id});
}
test('next plan survives archival, keeps ledger and current commitments isolated, only latest approved plan opens',()=>{
 let s=fixture();
 s.cycles.push({id:'old',name:'Old',start:'2026-01-03',end:'2026-12-12',amount:80000,status:'active',drawn:true,rulesAccepted:true,sessions:[{id:'meeting',date:'2026-02-07',status:'closed',type:'ordinary',attendance:{},beneficiaries:[],report:{id:'report'}}]});
 s.entries.push({id:'gold',amount:1000,cycleId:'old',memberId:'a',account:'gold',kind:'gold'});
 const before=structuredClone(s);
 assert.throws(()=>act(s,'a','saveCyclePlan',plan));
 assert.throws(()=>act(s,'s','saveCyclePlan',plan),/rôle/);
 s=act(s,'p','saveCyclePlan',plan);
 assert.deepEqual(s.cycles,before.cycles);assert.deepEqual(s.entries,before.entries);
 assert.equal(cycleParticipants(s).find(v=>v.id==='a').shares,1);
 assert.equal(visibleState(s,s.members[2]).cyclePlan,undefined);
 assert.equal(visibleState(s,s.members[4]).cyclePlan,undefined);
 const consent={confirm:true,planId:s.cyclePlan.id};
 assert.throws(()=>act(s,'p','openCyclePlan',consent));
 s=act(s,'p','closeCycle');
 assert.equal(s.archiveIndex.length,1);
 assert.equal(s.cyclePlan.name,'Next');
 assert.throws(()=>act(s,'s','openCyclePlan',consent));
 assert.throws(()=>act(s,'p','createCycle',plan));
 s=act(s,'p','saveCyclePlan',{...plan,...consent,name:'Final'});
 assert.throws(()=>act(s,'p','openCyclePlan',consent));
 s=act(s,'p','openCyclePlan',{confirm:true,planId:s.cyclePlan.id});
 assert.equal(s.cyclePlan,undefined);assert.equal(s.cycles[0].sessions[0].report.id,'report');
 assert.equal(activeCycle(s).name,'Final');assert.equal(activeCycle(s).sessions.length,23);
 assert.equal(activeCycle(s).rulesAccepted,false);assert.equal(s.settings.distributionAccepted,false);
 assert.deepEqual(cycleParticipants(s).map(m=>m.shares),[.5,1.5]);
});
test('plan rejects overlap, duplicate IDs, split cents, invalid groups and stale membership',()=>{
 const s=opened();
 assert.throws(()=>act(s,'p','saveCyclePlan',{...plan,name:'Later'}),/début/);
 for(const participants of [[plan.participants[0],plan.participants[0]],[],[{memberId:'a',shares:2,groups:[1]}]]){
  assert.throws(()=>act(fixture(),'p','saveCyclePlan',{...plan,participants}));
 }
 assert.throws(()=>act(fixture(),'p','saveCyclePlan',{...plan,amount:100001}),/centime/);
 const next=act(fixture(),'p','saveCyclePlan',plan);next.members[2].active=false;
 assert.throws(()=>act(next,'p','openCyclePlan',{planId:next.cyclePlan.id,confirm:true}),/inactif/);
});
test('changing a draft resets approval, never overwrites a used session; confirmed amount drives follow-up, online and cash',()=>{
 let s=act(opened(),'p','acceptRules',{confirm:true});
 const correction={...plan,id:activeCycle(s).id,amount:80000};
 assert.throws(()=>act(s,'s','editDraftCycle',correction));
 assert.throws(()=>act(s,'p','closeSession',{id:activeCycle(s).sessions[0].id}),/Activez/);
 assert.throws(()=>act(fixture(),'s','createCycle',plan));
 const used=structuredClone(s);activeCycle(used).sessions[0].notes='Minutes';
 assert.throws(()=>act(used,'p','editDraftCycle',correction));
 s=act(s,'p','editDraftCycle',correction);
 assert.throws(()=>act(s,'p','draw'));
 s=act(s,'p','acceptRules',{confirm:true});assert.throws(()=>act(s,'s','draw'),/rôle/);s=act(s,'p','draw');
 assert.throws(()=>act(s,'p','editDraftCycle',correction));
 const c=activeCycle(s),round=c.sessions.find(x=>x.type==='ordinary');
 const dues=followUp(s,s.members[2],round.date);
 assert.equal(dues.filter(x=>x.kind==='contribution').length,20);
 assert.equal(dues.filter(x=>x.kind==='gold').length,3);
 assert.equal(dues.find(x=>x.sessionId===round.id).expected,40000);
 const row={id:'request-0000000001',sessionId:round.id,kind:'contribution',amount:40000,memberId:'a'};
 assert.throws(()=>newPayment(s,s.members[2],{...row,amount:40001},'stripe',true,now));
 assert.equal(newPayment(s,s.members[2],row,'stripe',true,now).amount,40000);
 s=applyAction(s,'p','receipt',{...row,method:'cash',denominationConfirmed:true,memo:'Receipt'},round.date+'T18:00:00Z');
 assert.equal(paidContribution(s,round.id,'a'),40000);
 assert.equal(followUp(s,s.members[2],round.date).find(x=>x.sessionId===round.id).remaining,0);
});
test('live pending, disputed or unreconciled payments block closure, simulations do not',()=>{
 const s=opened(),c=activeCycle(s);c.status='active';c.sessions.forEach(x=>x.status='closed');
 for(const fields of [{status:'pending'},{status:'disputed'},{status:'paid',credited:true,settled:false,amount:50000,refunded:0}]){
  s.payments=[{...fields,cycleId:c.id}];
  assert.equal(closingChecks(s,c).payments,1);assert.throws(()=>act(s,'p','closeCycle'));
  s.payments[0].test=true;assert.equal(closingChecks(s,c).payments,0);
 }
});

test('fractional shares reconcile over twenty meetings',()=>{
 const participants=[.25,.6,.75].map((shares,i)=>({memberId:['a','b','s'][i],shares,groups:[1]}));
 let s=act(fixture(),'p','saveCyclePlan',{...plan,participants});
 s=act(s,'p','openCyclePlan',{confirm:true,planId:s.cyclePlan.id});
 s=act(s,'p','acceptRules',{confirm:true});s=act(s,'p','draw');
 const t=activeCycle(s).sessions.flatMap(x=>x.beneficiaries);
 assert.deepEqual(t.map(x=>Math.round(x.weight*2000000)).sort((a,b)=>a-b),[500000,1200000,1500000]);
});
test('next cycle opening is the repayment date without a fourth AGE',async()=>{
 const {nextDue}=await import('../lib/domain.ts');
 const s=opened(),c=activeCycle(s);c.status='active';
 assert.equal(nextDue(s,'2027-09-01'),null);
 s.cyclePlan={...plan,start:'2028-01-01',ageDates:['2028-01-01','2028-04-01','2028-07-01']};
 assert.equal(nextDue(s,'2027-09-01'),'2028-01-01');
 assert.equal(c.sessions.filter(x=>x.type==='age').length,3);
});
