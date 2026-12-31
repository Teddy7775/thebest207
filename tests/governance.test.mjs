import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,applyAction,visibleState,balance} from '../lib/domain.ts';
import {rights,duties,rightsChangeAt} from '../lib/permissions.ts';
import {currentInterim,viewer} from '../lib/interim.ts';
import {pendingSignatures,hideBallots} from '../lib/elections.ts';

const now='2026-07-20T15:00:00Z',later=d=>new Date(Date.parse(now)+d*864e5).toISOString();
const roles={pres:'president',fs:'financial_secretary',dir:'investment_director',tre:'treasurer',mem:'member',mem2:'member',f1:'member',f2:'member',f3:'member',f4:'member'};
const act=(s,who,action,p={},at=now)=>applyAction(s,who,action,{confirm:true,...p},at);
const of=(s,id)=>s.members.find(m=>m.id===id);
function bare(){
 const s=emptyState();
 s.members=Object.entries(roles).map(([id,role],i)=>({id,role,name:'Name '+id,email:id+'@example.test',phone:'2025550'+i,userId:'login-'+id,memberCode:'TB237-000'+(10+i),active:true,docs:true,consent:true,accessVerified:true,shares:1,groups:[1],completedCycles:2,joined:'2024-01-01'}));
 s.entries=[{id:'cash',account:'association',kind:'operating',amount:500000,cycleId:'c',date:'2026-07-18',at:now,actor:'fs'}];
 return s;
}
const founders=['f1','f2','f3','f4'];
function base(){let s=act(bare(),'fs','proposeCouncil',{members:founders,reference:'Statuts fondateurs'});return act(s,'pres','decideCouncil',{at:s.council.proposed.at,approve:true});}
const receipt={memberId:'mem',kind:'savings',amount:1000,memo:'Deposit'},expense={kind:'expense',amount:1000,memo:'Printing costs',account:'association',memberId:'mem'};
const delegation=(over={})=>({memberId:'tre',until:later(20),reason:'Voyage au pays',...over});
const college=(over={})=>({memberId:'mem',voteBy:'2026-09-01',reason:'Hospitalisé et injoignable',...over});
const sign=(s,...who)=>who.reduce((s,w)=>act(s,w,'signInterim',{id:s.interims.at(-1).id}),s);
const appointed=()=>sign(act(base(),'pres','requestInterim',college()),'dir','f1','f2','f3');

test('The founders’ list is entered by the financial secretary and counts only once the president confirms it',()=>{
 let s=act(bare(),'fs','proposeCouncil',{members:founders,reference:'Statuts fondateurs'});const at=s.council.proposed.at;
 for(const who of ['pres','dir','tre','mem'])assert.throws(()=>act(bare(),who,'proposeCouncil',{members:founders,reference:'Statuts fondateurs'}));
 for(const who of ['fs','dir','f1'])assert.throws(()=>act(s,who,'decideCouncil',{at,approve:true}));
 assert.throws(()=>act(s,'f1','requestBlock',{memberId:'fs',kind:'block',reason:'Opérations suspectes'}));
 assert.throws(()=>act(s,'pres','decideCouncil',{at:'x',approve:true}),/changé/);
 const moved=structuredClone(s);of(moved,'f1').email='other@example.test';assert.throws(()=>act(moved,'pres','decideCouncil',{at,approve:true}),/adresse/);
 assert.equal(act(s,'pres','decideCouncil',{at,approve:false}).council.current,undefined);
 s=act(s,'pres','decideCouncil',{at,approve:true});
 act(s,'f1','requestBlock',{memberId:'fs',kind:'block',reason:'Opérations suspectes'});
 // Sitting on the committee gives no right to change data.
 assert.deepEqual(rights(s,of(s,'f1'),now),[]);assert.throws(()=>act(s,'f1','receipt',receipt));
 // A new address puts the seat on hold until the president confirms it again.
 of(s,'f1').email='other@example.test';assert.throws(()=>act(s,'f1','requestBlock',{memberId:'fs',kind:'block',reason:'Opérations suspectes'}));
 assert.throws(()=>act(s,'fs','secureAccount',{id:'f2',operation:'suspend',reason:'Alone and quickly'}),/trois signatures/);
 for(const members of [[],['f1','f1'],['nobody'],'f1'])assert.throws(()=>act(bare(),'fs','proposeCouncil',{members,reference:'Statuts fondateurs'}));
});
test('A stand-in chosen by the financial secretary has the whole office except mandates, between two dates',()=>{
 const s=act(base(),'fs','grantInterim',delegation({from:later(1)})),tre=of(s,'tre');
 assert.equal(rightsChangeAt(s,tre,now),later(1));
 for(const t of [0,20])assert.throws(()=>act(s,'tre','receipt',receipt,later(t)));
 assert.deepEqual(rights(s,tre,later(2)).sort(),[...duties,'admin'].sort());
 assert.equal(balance(act(s,'tre','receipt',receipt,later(2)),'savings'),1000);
 for(const [a,p] of [['grantAccess',{memberId:'pres',duties:['treasury'],until:later(3),reason:'Any reason'}],['grantInterim',delegation({memberId:'f1'})],['proposeCouncil',{members:['mem'],reference:'Statuts fondateurs'}],['updateMember',{id:'mem',role:'treasurer',shares:1,groups:[1],reason:'Any reason'}]])assert.throws(()=>act(s,'tre',a,p,later(2)),undefined,a);
 act(s,'fs','receipt',receipt,later(2));
 for(const who of ['fs','tre'])assert.throws(()=>act(act(s,who,'endInterim',{id:s.interims[0].id},later(2)),'tre','receipt',receipt,later(3)));
 for(const who of ['pres','f1'])assert.throws(()=>act(s,who,'endInterim',{id:s.interims[0].id},later(2)));
 // A blocked financial secretary cannot leave a chosen successor behind.
 const blocked=structuredClone(s);of(blocked,'fs').accessSuspended=true;assert.equal(currentInterim(blocked,later(2)),undefined);
 for(const id of ['pres','dir','tre','f1'])act(base(),'fs','grantInterim',delegation({memberId:id}));
 for(const over of [{memberId:'mem'},{memberId:'fs'},{until:later(93)},{until:undefined},{until:now},{reason:'x'},{confirm:false}])assert.throws(()=>act(base(),'fs','grantInterim',delegation(over)),undefined,JSON.stringify(over));
 for(const who of ['pres','dir','tre','f1'])assert.throws(()=>act(base(),who,'grantInterim',delegation({memberId:'mem2'})));
 assert.throws(()=>act(s,'fs','grantInterim',delegation({memberId:'f1'})),/déjà/);
});
test('A stand-in never authorizes a disbursement they prepared, even as president',()=>{
 let s=act(base(),'fs','grantInterim',delegation({memberId:'pres'}));
 s=act(s,'pres','proposeExpense',expense);const id=s.proposals[0].id;
 for(const who of ['pres','fs'])assert.throws(()=>act(s,who,'approveExpense',{id}));
 assert.equal(act(s,'dir','approveExpense',{id}).proposals[0].status,'approved');
});
test('Whoever stands in reads everything, and an ordinary member stops reading when it ends',()=>{
 let s=act(base(),'fs','grantInterim',delegation({memberId:'f1'}));
 const f1=of(s,'f1');assert.equal(viewer(s,f1,later(1)).role,'financial_secretary');assert.equal(f1.role,'member');
 assert.equal(visibleState(s,viewer(s,f1,later(1))).members.length,s.members.length);
 assert.equal(visibleState(s,viewer(s,f1,later(21))).members.length,1);
});
test('Five signatures appoint a stand-in: president, director and three other founders',()=>{
 let s=act(base(),'pres','requestInterim',college());
 assert.throws(()=>act(s,'fs','updateMember',{id:'tre',role:'member',shares:1,groups:[1],reason:'Any reason'}),/figées/);
 for(const who of ['pres','fs','tre','mem'])assert.throws(()=>sign(s,who),undefined,who);
 s=sign(s,'f1','f2','f3');assert.throws(()=>sign(s,'f4'),/déjà/);assert.equal(currentInterim(s,now),undefined);
 assert.throws(()=>act(s,'mem','receipt',receipt));act(s,'fs','receipt',receipt);
 s=sign(s,'dir');assert.equal(currentInterim(s,now).memberId,'mem');
 act(s,'mem','receipt',receipt,later(200));
 // The absent holder keeps reading but changes nothing, and cannot end it.
 assert.deepEqual(rights(s,of(s,'fs'),now),[]);assert.throws(()=>act(s,'fs','receipt',receipt));assert.throws(()=>act(s,'fs','endInterim',{id:s.interims[0].id}));
 const back=act(s,'mem','endInterim',{id:s.interims[0].id});act(back,'fs','receipt',receipt);assert.throws(()=>act(back,'mem','receipt',receipt));
});
test('The person proposed never signs for themselves and the request expires',()=>{
 let s=act(base(),'f1','requestInterim',college({memberId:'f4'}));
 assert.throws(()=>sign(s,'f4'));s=sign(s,'f2','f3','pres');
 assert.throws(()=>act(s,'dir','signInterim',{id:s.interims[0].id},later(3)),/expirée/);
 assert.equal(currentInterim(sign(s,'dir'),now).memberId,'f4');
 for(const over of [{memberId:'pres'},{memberId:'dir'},{memberId:'fs'},{voteBy:'2026-07-20'},{voteBy:undefined},{voteBy:'2029-01-01'},{reason:'x'},{confirm:false}])assert.throws(()=>act(base(),'pres','requestInterim',college(over)),over.memberId==='pres'?undefined:undefined,JSON.stringify(over));
 for(const who of ['fs','tre','mem2'])assert.throws(()=>act(base(),who,'requestInterim',college()));
 // Earlier delegations from the absent holder stop with their mandate.
 let d=act(act(base(),'fs','grantInterim',delegation()),'fs','grantAccess',{memberId:'pres',duties:['treasury'],until:later(9),reason:'Remplacement'});
 d=sign(act(d,'pres','requestInterim',college()),'dir','f1','f2','f3');
 for(const who of ['tre','pres'])assert.throws(()=>act(d,who,'receipt',receipt));
});

const plan={date:'2026-07-20',place:'AGE de juillet',offices:[{role:'financial_secretary',candidates:['mem2','tre']},{role:'treasurer',candidates:['mem']}]};
const tally={voters:20,reference:'PV du 20 juillet',votes:{financial_secretary:{mem2:12,tre:7},treasurer:{mem:18}}};
const voted=(s,who)=>{s=act(s,who,'planElection',plan);return act(s,who,'recordResults',{id:s.elections[0].id,...tally});};
const certify=(s,...who)=>who.reduce((s,w)=>act(s,w,'certifyElection',{id:s.elections.at(-1).id,recordedAt:s.elections.at(-1).recordedAt}),s);
test('Results need the majority count, the minutes and two certifiers who did not stand',()=>{
 const p=act(base(),'fs','planElection',plan),id=p.elections[0].id;
 for(const who of ['pres','dir','tre','f1','mem'])assert.throws(()=>act(base(),who,'planElection',plan));
 for(const over of [{votes:{financial_secretary:{mem2:10,tre:10},treasurer:{mem:1}}},{votes:{financial_secretary:{mem2:15,tre:10},treasurer:{mem:1}}},{votes:{financial_secretary:{mem2:1},treasurer:{mem:1}}},{votes:{financial_secretary:{mem2:1,tre:0},treasurer:{mem:0}}},{votes:{financial_secretary:{mem2:-1,tre:2},treasurer:{mem:1}}},{voters:0},{reference:'x'},{confirm:false}])
  assert.throws(()=>act(p,'fs','recordResults',{id,...tally,...over}),undefined,JSON.stringify(over));
 const future=act(base(),'fs','planElection',{...plan,date:'2026-07-25'});assert.throws(()=>act(future,'fs','recordResults',{id:future.elections[0].id,...tally}),/pas encore/);
 let s=act(p,'fs','recordResults',{id,...tally});
 for(const who of ['fs','tre','mem2','mem'])assert.throws(()=>certify(s,who),undefined,who);
 assert.throws(()=>act(s,'pres','certifyElection',{id,recordedAt:'x'}),/changé/);
 assert.throws(()=>certify(s,'pres','pres'),/déjà/);
 s=certify(s,'pres');assert.equal(s.elections[0].status,'results');
 assert.equal(act(s,'f1','rejectResults',{id,recordedAt:s.elections[0].recordedAt,reason:'Voix inversées'}).elections[0].status,'planned');
 s=certify(s,'f1');assert.equal(s.elections[0].status,'certified');assert.equal(s.handovers.length,2);
 assert.equal(of(s,'fs').role,'financial_secretary','the office changes at the handover, not at the vote');
 assert.throws(()=>act(s,'fs','cancelElection',{id,reason:'Je refuse le résultat'}));assert.throws(()=>act(s,'fs','recordResults',{id,...tally}));
});
test('The office changes once both sides have signed; balances are kept and the outgoing officer loses every right',()=>{
 let s=certify(voted(base(),'fs'),'pres','f1');const h=s.handovers[0].id,note='Caisse, relevés et accès remis';
 for(const who of ['mem','dir','tre'])assert.throws(()=>act(s,who,'signHandover',{id:h,note}),undefined,who);
 s=act(s,'mem2','signHandover',{id:h,note});assert.equal(of(s,'mem2').role,'member');assert.throws(()=>act(s,'mem2','signHandover',{id:h,note}));
 s=act(s,'fs','signHandover',{id:h,note});
 assert.equal(of(s,'mem2').role,'financial_secretary');assert.equal(of(s,'fs').role,'member');assert.deepEqual(rights(s,of(s,'fs'),now),[]);
 assert.equal(s.handovers[0].balances.association,500000);act(s,'mem2','receipt',receipt);assert.throws(()=>act(s,'fs','receipt',receipt));
 assert.equal(s.members.filter(m=>m.role==='financial_secretary').length,1);
});
test('Two witnesses replace the signature of an outgoing officer who will not sign, never the incoming one',()=>{
 let s=certify(voted(base(),'fs'),'pres','f1');const p={id:s.handovers[0].id,note:'Refus constaté en réunion',absence:true};
 for(const who of ['fs','mem2','tre','mem'])assert.throws(()=>act(s,who,'signHandover',p),undefined,who);
 s=act(act(s,'pres','signHandover',p),'f2','signHandover',p);assert.equal(of(s,'fs').role,'financial_secretary');
 s=act(s,'mem2','signHandover',{...p,absence:false});assert.equal(of(s,'mem2').role,'financial_secretary');
});
test('A stand-in runs the election, signs for the absent holder and stops at the handover',()=>{
 let s=voted(sign(act(base(),'pres','requestInterim',college({memberId:'f4'})),'dir','f1','f2','f3'),'f4');
 assert.throws(()=>certify(s,'f4'));s=certify(s,'f1','f2');
 const p={id:s.handovers[0].id,note:'Caisse, relevés et accès remis'};
 s=act(act(s,'f4','signHandover',p),'mem2','signHandover',p);
 assert.equal(of(s,'mem2').role,'financial_secretary');assert.equal(currentInterim(s,now),undefined);
 assert.throws(()=>act(s,'f4','receipt',receipt));act(s,'mem2','receipt',receipt);
});
test('The financial secretary can neither remove the project director nor name a successor alone',()=>{
 const change=(id,role)=>({id,role,shares:1,groups:[1],reason:'Any long reason'});
 for(const [id,role] of [['dir','member'],['mem','investment_director'],['mem','financial_secretary']])assert.throws(()=>act(base(),'fs','updateMember',change(id,role)),/élection/);
 const s=act(base(),'mem','requestAdminAccess',{role:'financial_secretary',reason:'Any long reason'});
 assert.throws(()=>act(s,'fs','decideAdminAccess',{id:s.adminAccessRequests[0].id,approve:true}),/élection/);
 act(base(),'fs','updateMember',change('mem','censor'));
});
test('Founders receive names only; members see certified results only',()=>{
 let s=act(voted(base(),'fs'),'pres','requestInterim',college());
 const view=who=>visibleState(s,viewer(s,of(s,who),now)),f=view('f1'),m=view('mem2');
 assert.equal(f.members.length,1);assert.equal(f.directory.length,s.members.length);
 for(const secret of ['mem@example','20255504','login-','500000'])assert.equal(JSON.stringify(f).includes(secret),false,secret);
 assert.equal(f.interims.length,1);assert.equal(f.elections[0].offices[0].winnerId,'mem2');
 assert.equal(pendingSignatures(f,f.directory.find(x=>x.id==='f1'),now).interims,1);assert.equal(pendingSignatures(f,f.directory.find(x=>x.id==='f1'),now).results,1);
 assert.equal(m.interims.length,0);assert.equal(m.directory,undefined);assert.equal(m.elections[0].offices[0].winnerId,undefined);assert.equal(m.elections[0].status,'planned');
 for(const who of ['mem2','f1','tre'])assert.equal(/@example/.test(JSON.stringify(view(who).council)),false);
 s=certify(s,'pres','f1');assert.equal(view('mem2').elections[0].offices[0].winnerId,'mem2');assert.equal(s.directory,undefined);
});

const code=i=>'ABCDEFGH'+'ABCDEFGHJK'[i]+'2',ballot=(i,fs='mem2',tr='mem')=>({code:code(i),choices:{financial_secretary:fs,treasurer:tr}});
const opened=(s=base())=>{s=act(s,'fs','planElection',plan);return act(s,'fs','openVote',{id:s.elections[0].id,closesAt:later(.2)});};
const vote=(s,who,p,at)=>act(s,who,'castVote',{id:s.elections[0].id,...p},at),mark=(s,who,memberId,voted=true)=>act(s,who,'markPaper',{id:s.elections[0].id,memberId,voted});
test('App and paper votes share one roll: nobody votes twice',()=>{
 let s=vote(opened(),'mem',ballot(0));
 assert.throws(()=>vote(s,'mem',ballot(1)),/déjà voté/);assert.throws(()=>mark(s,'fs','mem'),/déjà voté/);
 s=mark(s,'fs','f1');assert.throws(()=>vote(s,'f1',ballot(1)),/déjà voté/);
 vote(mark(s,'pres','f1',false),'f1',ballot(1));
 for(const who of ['mem2','tre'])assert.throws(()=>mark(s,who,'f2'),undefined,who);
 for(const bad of [{code:'x'},{code:code(0)},{choices:{financial_secretary:'mem2'}},{choices:{financial_secretary:'pres',treasurer:'mem'}},{confirm:false}])assert.throws(()=>vote(s,'f2',{...ballot(2),...bad}),undefined,JSON.stringify(bad));
 assert.throws(()=>vote(s,'f2',ballot(2),later(.2)),/pas ouvert/);
 const late=act(s,'fs','addMember',{name:'Late',email:'late@example.test',shares:1,groups:[1]});assert.throws(()=>vote(late,late.members.at(-1).id,ballot(3)),/liste/);
 assert.throws(()=>act(s,'fs','secureAccount',{id:'mem2',operation:'suspend',reason:'Alone and quickly'}),/vote est en cours/);
 assert.throws(()=>act(s,'fs','planElection',{...plan,id:s.elections[0].id}));
});
test('A ballot carries no name, no time and no order, and stays hidden until the paper count is recorded',()=>{
 let s=vote(vote(opened(),'mem',ballot(5)),'f1',ballot(2,'tre',''));const before=opened();
 assert.deepEqual(s.elections[0].vote.ballots.map(b=>b.code),[code(2),code(5)]);assert.deepEqual(Object.keys(s.elections[0].vote.ballots[0]),['code','choices']);
 assert.equal(s.audit.length,before.audit.length);assert.equal(JSON.stringify(s.audit).includes(code(5)),false);
 for(const who of ['fs','pres','dir','f1','mem','tre']){const v=visibleState(s,viewer(s,of(s,who),now)).elections[0];assert.equal(v.vote.ballots.length,0,who);assert.equal(v.vote.turnout.app,2);assert.equal(JSON.stringify(v).includes(code(5)),false);}
 assert.deepEqual(visibleState(s,of(s,'mem')).elections[0].vote.roll,{mem:'app'});
 assert.equal(hideBallots(structuredClone(s)).elections[0].vote.ballots.length,0);
});
test('Results add both kinds of votes and must match the roll',()=>{
 let s=opened();['mem','mem2','tre','f1','f2'].forEach((w,i)=>{s=vote(s,w,ballot(i,i<2?'tre':'mem2'));});for(const w of ['f3','f4','pres'])s=mark(s,'fs',w);
 const id=s.elections[0].id,record=(s,mem2,tre,at)=>act(s,'fs','recordResults',{id,reference:'PV du 20 juillet',votes:{financial_secretary:{mem2,tre},treasurer:{mem:3}}},at);
 assert.throws(()=>record(s,1,2),/encore ouvert/);
 for(const who of ['fs','tre','mem2'])assert.throws(()=>act(s,who,'closeVote',{id}),undefined,who);
 for(const who of ['fs','tre'])assert.throws(()=>act(s,who,'cancelElection',{id,reason:'Je perds cette élection'}),undefined,who);
 s=act(s,'pres','closeVote',{id});assert.throws(()=>vote(s,'dir',ballot(8)),/pas ouvert/);
 assert.throws(()=>record(s,2,2),/assemblée/);assert.throws(()=>record(s,0,1),/Égalité/);
 s=record(s,2,1);const o=s.elections[0].offices[0];assert.deepEqual(o.votes,{mem2:5,tre:3});assert.equal(o.winnerId,'mem2');assert.equal(s.elections[0].voters,8);
 // A rejected entry keeps the ballots, closed and hidden.
 const again=act(s,'f1','rejectResults',{id,recordedAt:s.elections[0].recordedAt,reason:'Voix inversées'});assert.equal(again.elections[0].vote.ballots.length,5);assert.equal(visibleState(again,of(again,'fs')).elections[0].vote.ballots.length,0);assert.throws(()=>vote(again,'dir',ballot(8)));record(again,2,1);
 assert.equal(visibleState(s,of(s,'mem')).elections[0].offices[0].votes,undefined);
 s=certify(s,'f1','pres');assert.equal(visibleState(s,of(s,'mem')).elections[0].vote.ballots.length,5);assert.equal(s.handovers.length,2);
 const few=structuredClone(s);few.elections[0].vote.ballots.pop();assert.equal(visibleState(few,of(few,'mem')).elections[0].vote.ballots.length,0);
});
test('Voting cannot open without candidates, for too long or twice',()=>{
 const s=act(base(),'fs','planElection',plan),id=s.elections[0].id;
 for(const closesAt of [now,later(32),undefined,'x'])assert.throws(()=>act(s,'fs','openVote',{id,closesAt}));
 for(const who of ['pres','dir','mem'])assert.throws(()=>act(s,who,'openVote',{id,closesAt:later(1)}));
 const o=act(s,'fs','openVote',{id,closesAt:later(1)});assert.throws(()=>act(o,'fs','openVote',{id,closesAt:later(1)}));
 const none=act(base(),'fs','planElection',{...plan,offices:[{role:'censor',candidates:[]}]});assert.throws(()=>act(none,'fs','openVote',{id:none.elections[0].id,closesAt:later(1)}),/candidat/);
 assert.equal(pendingSignatures(o,of(o,'mem'),now).votes,1);assert.equal(pendingSignatures(vote(o,'mem',ballot(0)),of(o,'mem'),now).votes,0);
});
