import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {emptyState,applyAction,visibleState,balance} from '../lib/domain.ts';
import {rights,can,duties,eligible,rightsChangeAt} from '../lib/permissions.ts';
import {openBlocks} from '../lib/emergency.ts';
import {signedMember,submitAdmission,decideAdmission} from '../lib/admissions.ts';
import {settlePayment} from '../lib/payments/ledger.ts';
import {correctSource} from '../lib/sources/corrections.ts';

const now='2026-07-20T15:00:00Z',later=h=>new Date(Date.parse(now)+h*36e5).toISOString();
const roles={pres:'president',fs:'financial_secretary',dir:'investment_director',tre:'treasurer',sec:'secretary',cen:'censor',aud:'auditor',mem:'member',mem2:'member',f1:'member',f2:'member',f3:'member',f4:'member'};
function base(){
 const s=emptyState();
 s.members=Object.entries(roles).map(([id,role],i)=>({id,role,name:id,email:id+'@example.test',userId:'login-'+id,memberCode:'TB237-'+String(i+1).padStart(5,'0'),active:true,docs:true,consent:true,accessVerified:true,shares:1,groups:[1],completedCycles:2,joined:'2024-01-01'}));
 s.cycles=[{id:'c',name:'Cycle',start:'2026-07-04',end:'2027-05-01',status:'active',drawn:true,rulesAccepted:true,amount:100000,participants:s.members.map(m=>({memberId:m.id,shares:1,groups:[1]})),
  sessions:[{id:'x',date:'2026-07-18',type:'ordinary',status:'planned',notes:'',attendance:{},beneficiaries:[{memberId:'mem',weight:1,ticket:'t'}]},{id:'age',date:'2026-09-19',type:'age',status:'planned',notes:'',attendance:{},beneficiaries:[]}]}];
 s.council={current:{members:['f1','f2','f3','f4'].map(id=>({id,email:id+'@example.test'})),reference:'Statuts',at:now,by:'pres'}};
 s.settings.distributionAccepted=true;s.members[7].sourceKey='src-mem';
 s.entries=[{id:'cash',account:'association',kind:'operating',amount:500000,cycleId:'c',date:'2026-07-18',at:now,actor:'fs'}];
 return s;
}
const act=(s,who,action,p={},at=now)=>applyAction(s,who,action,p,at);
const denied=/rôle|fonction|autoris|réserv|protégé|bureau|propre|nécessite/i;
const grant=(over={})=>({memberId:'pres',duties:['treasury'],until:later(4),reason:'Absence du secrétaire',confirm:true,...over});

// Read from the source, so a new action cannot be added without being covered here.
const actions=[...new Set([...fs.readFileSync('lib/domain.ts','utf8').matchAll(/case '([A-Za-z]+)':/g)].map(m=>m[1]).concat('meetingBatch','setCreditPolicy','verifyCredit','loanIntention','reviewIntention'))];
// Valid payloads: a refusal must come from the role, never from an incomplete form.
const samples={
 addMember:{name:'New',email:'n@example.test',shares:1,groups:[1]},updateMember:{id:'mem',role:'member',name:'Changed',shares:1,groups:[1],confirm:true,reason:'Correction checked'},
 secureAccount:{id:'mem',operation:'suspend',confirm:true,reason:'Checked in person'},
 receipt:{memberId:'mem',kind:'savings',amount:1000,memo:'Deposit'},attendance:{sessionId:'x',memberId:'mem',status:'present'},notes:{sessionId:'x',notes:'Minutes'},
 meetingBatch:{sessionId:'x',denominationConfirmed:true,rows:[{memberId:'mem',payments:[{kind:'savings',amount:1000}]}]},
 fine:{memberId:'mem',reason:'age_absence'},proposeExpense:{kind:'expense',amount:1000,memo:'Printing costs',account:'association',memberId:'mem'},
 message:{category:'news',to:'all',channel:'inapp',subject:'News',body:'Text'},grantAccess:grant({memberId:'tre'}),
 meetingDecision:{sessionId:'x',text:'Prepare the project',ownerId:'mem',due:'2026-11-01',status:'open'},
 requestLoan:{memberId:'mem2',amount:1000,security:'Documents'},setCreditPolicy:{goldPercent:80,tontinePercent:50,validDays:30,cashReserve:0,reference:'Adopted policy',confirm:true}
};
const personal=['requestAdminAccess','acknowledgePayment','requestRenewal','cancelRenewal','readNotice','loanIntention','requestBlock','signBlock','withdrawBlock','requestInterim','signInterim','withdrawInterim','endInterim','decideCouncil','certifyElection','rejectResults','signHandover'];

test('No action changes community data for the president, the committee or a member; the financial secretary holds every duty',()=>{
 assert.ok(actions.length>45,'actions found: '+actions.length);
 for(const who of ['pres','tre','sec','cen','aud','mem']){
  for(const action of actions.filter(a=>!personal.includes(a)))
   assert.throws(()=>act(base(),who,action,samples[action]||{}),undefined,who+' '+action);
  for(const [action,p] of Object.entries(samples))assert.throws(()=>act(base(),who,action,p),denied,who+' '+action);
 }
 for(const action of ['addMember','updateMember','secureAccount','receipt','attendance','notes','meetingBatch','fine','message','grantAccess','meetingDecision'])
  assert.notDeepEqual(act(base(),'fs',action,samples[action]),base(),action);
 assert.deepEqual(rights(base(),base().members[1]).slice().sort(),[...duties,'admin','mandates'].sort());
 assert.deepEqual(rights(base(),base().members[0]),['countersign']);
 for(const i of [3,4,5,6,7])assert.deepEqual(rights(base(),base().members[i]),[]);
});
test('The same holds outside the action table: payments, source corrections and applications',()=>{
 const record={id:'r',source:'2026-2027',sheet:'14',refs:['S4'],category:'tontine_receipt',memberKey:'src-mem',date:'2026-07-18',amount:100000,values:{}};
 const p={amount:50000,date:'2026-07-18',reason:'Receipt 123 checked'};
 const s=submitAdmission(base(),{userId:'u',email:'new@example.test'},{name:'New',phone:'2025550140',accept:true});
 const d={id:s.admissions[0].id,decision:'approved',identityVerified:true,reason:'Checked in person'};
 for(const m of base().members.filter(m=>m.id!=='fs')){
  assert.throws(()=>correctSource(base(),m.id,record,p,now),denied,m.id);
  assert.throws(()=>decideAdmission(s,m,d),undefined,m.id);
  assert.throws(()=>settlePayment(base(),m,'x','BANK-2026-REF'),denied,m.id);
 }
 assert.equal(correctSource(base(),'fs',record,p,now).sourceCorrections.length,1);
 assert.equal(correctSource(base(),'dir',{...record,category:'gold_deposit'},p,now).sourceCorrections.length,1);
 assert.equal(decideAdmission(s,s.members[1],d).members.length,s.members.length+1);
});
test('The project director changes only the Money Market',()=>{
 const s=act(base(),'dir','receipt',{memberId:'mem',kind:'gold',amount:300000,memo:'GOLD'});
 assert.equal(balance(s,'gold'),300000);
 const age=act(base(),'dir','meetingBatch',{sessionId:'age',denominationConfirmed:true,rows:[{memberId:'mem',payments:[{kind:'gold',amount:1000}]}]},'2026-09-19T22:00:00Z');
 assert.equal(balance(age,'gold'),1000);
 for(const kind of ['contribution','savings','operating','membership','death'])assert.throws(()=>act(base(),'dir','receipt',{memberId:'mem',kind,sessionId:'x',amount:1000,memo:'x',method:'cash',denominationConfirmed:true}),denied,kind);
 assert.throws(()=>act(base(),'dir','meetingBatch',samples.meetingBatch),denied);
 assert.throws(()=>act(base(),'dir','meetingBatch',{sessionId:'x',rows:[{memberId:'mem',payments:[],attendance:{status:'present'}}]}),denied);
 for(const a of ['addMember','updateMember','attendance','notes','fine','proposeExpense','message','grantAccess','setCreditPolicy'])assert.throws(()=>act(base(),'dir',a,samples[a]),denied,a);
 const gold=s.entries.find(e=>e.kind==='gold').id;
 assert.throws(()=>act(s,'dir','reverse',{id:'cash',reason:'Wrong entry'}),denied);
 assert.equal(balance(act(s,'dir','reverse',{id:gold,reason:'Wrong entry'}),'gold'),0);
});
test('An outflow needs the president or the director; whoever prepared it, or receives it, cannot approve',()=>{
 const p={kind:'expense',account:'association',amount:1000,memo:'Printing costs',memberId:'mem'};
 const s=act(base(),'fs','proposeExpense',p),id=s.proposals[0].id;
 for(const who of ['fs','tre','sec','cen','aud','mem'])assert.throws(()=>act(s,who,'approveExpense',{id}),undefined,who);
 for(const who of ['pres','dir'])assert.equal(balance(act(s,who,'approveExpense',{id}),'association'),499000);
 assert.equal(act(s,'pres','reject',{id,reason:'Not justified'}).proposals[0].status,'rejected');
 const own=act(base(),'fs','proposeExpense',{...p,memberId:'pres'});
 assert.throws(()=>act(own,'pres','approveExpense',{id:own.proposals[0].id}));
 // A temporary treasury duty lets the president prepare, never approve her own preparation.
 let g=act(base(),'fs','grantAccess',grant());g=act(g,'pres','proposeExpense',p);
 assert.throws(()=>act(g,'pres','approveExpense',{id:g.proposals[0].id}));
 assert.throws(()=>act(g,'fs','approveExpense',{id:g.proposals[0].id}));
 assert.equal(act(g,'dir','approveExpense',{id:g.proposals[0].id}).proposals[0].status,'approved');
});
test('Temporary access starts, ends and is withdrawn on time, for the chosen duties only',()=>{
 const s=act(base(),'fs','grantAccess',grant({from:later(1),until:later(3)})),p=samples.receipt,pres=s.members[0];
 assert.equal(rightsChangeAt(s,pres,now),later(1));assert.equal(rightsChangeAt(s,pres,later(1)),later(3));
 assert.throws(()=>act(s,'pres','receipt',p,later(.9)),denied);
 assert.equal(balance(act(s,'pres','receipt',p,later(1)),'savings'),1000);
 assert.equal(balance(act(s,'pres','receipt',p,later(2.99)),'savings'),1000);
 assert.throws(()=>act(s,'pres','receipt',p,later(3)),denied);
 for(const a of ['addMember','attendance','fine','message','setCreditPolicy','grantAccess'])assert.throws(()=>act(s,'pres',a,samples[a],later(2)),denied,a);
 const id=s.grants[0].id;
 for(const who of ['dir','tre','mem'])assert.throws(()=>act(s,who,'revokeAccess',{id},later(2)),denied);
 for(const who of ['fs','pres']){const r=act(s,who,'revokeAccess',{id},later(2));assert.throws(()=>act(r,'pres','receipt',p,later(2.1)),denied);assert.throws(()=>act(r,who,'revokeAccess',{id},later(2.2)));}
 assert.equal(s.audit.at(-1).action,'grantAccess');
});
test('A grant is refused when it is unlimited, vague, for oneself, for a member or for data the role cannot read',()=>{
 for(const bad of [{until:later(24*32)},{until:undefined},{until:now},{until:'x'},{from:later(5),until:later(4)},{reason:'ok'},{confirm:false},{duties:[]},{duties:['admin']},{duties:['mandates']},{duties:['countersign']},{duties:['treasury','treasury']},{memberId:'fs'},{memberId:'mem'},{memberId:'nobody'},{memberId:'cen',duties:['treasury']},{memberId:'sec',duties:['market']},{memberId:'aud',duties:['members']}])
  assert.throws(()=>act(base(),'fs','grantAccess',grant(bad)),undefined,JSON.stringify(bad));
 for(const who of ['pres','dir','tre','sec'])assert.throws(()=>act(base(),who,'grantAccess',grant({memberId:'aud'})),denied);
 for(const d of duties)for(const r of eligible[d])assert.notEqual(r,'member');
});
test('Temporary access dies with a role change, a blocked holder or a blocked giver',()=>{
 const s=act(base(),'fs','grantAccess',grant({memberId:'cen',duties:['meetings']}));
 assert.ok(can(s,s.members[5],'meetings',later(1)));
 for(const change of [{accessSuspended:true},{active:false},{role:'member'}]){
  const t=structuredClone(s);Object.assign(t.members[5],change);assert.equal(can(t,t.members[5],'meetings',later(1)),false,JSON.stringify(change));
 }
 for(const change of [{accessSuspended:true},{active:false},{role:'member'}]){
  const t=structuredClone(s);Object.assign(t.members[1],change);assert.equal(can(t,t.members[5],'meetings',later(1)),false);
 }
});
test('A member-records duty lent to the secretary never reaches officers or roles',()=>{
 const s=act(base(),'fs','grantAccess',grant({memberId:'sec',duties:['members']}));
 act(s,'sec','addMember',samples.addMember);
 for(const [a,p] of [['updateMember',{...samples.updateMember,role:'treasurer'}],['updateMember',{...samples.updateMember,id:'sec',role:'financial_secretary'}],['secureAccount',samples.secureAccount],['secureAccount',{id:'tre',operation:'verify',email:'z@example.test',confirm:true,reason:'Checked in person'}],['grantAccess',grant({memberId:'aud'})]])
  assert.throws(()=>act(s,'sec',a,p),undefined,a+JSON.stringify(p));
});

const ask={memberId:'fs',kind:'block',reason:'Opérations suspectes',confirm:true};
const signed=(s,...who)=>who.reduce((s,w)=>act(s,w,'signBlock',{id:s.blocks.at(-1).id,confirm:true}),s);
test('Three different seats block an account: president, director and one committee member',()=>{
 let s=act(act(base(),'fs','grantAccess',grant()),'pres','requestBlock',ask);
 assert.throws(()=>signed(s,'pres'),/déjà/);
 for(const who of ['fs','mem','tre','aud'])assert.throws(()=>signed(s,who),undefined,who);
 s=signed(s,'f1');assert.throws(()=>signed(s,'f2'),/déjà/);
 assert.ok(!s.members[1].accessSuspended);assert.ok(signedMember(s,{userId:'login-fs'}));
 act(s,'fs','receipt',samples.receipt);
 const before=structuredClone(s);s=signed(s,'dir');
 assert.equal(s.members[1].accessSuspended,true);assert.equal(signedMember(s,{userId:'login-fs'}),undefined);
 assert.deepEqual(s.entries,before.entries);assert.equal(s.blocks[0].status,'done');
 assert.deepEqual(rights(s,s.members[1],now),[]);assert.throws(()=>act(s,'fs','receipt',samples.receipt));
 assert.throws(()=>act(s,'pres','receipt',samples.receipt),denied,'the grant given by the blocked account is void');
 // The same three seats restore it; the old grant stays withdrawn.
 s=signed(act(s,'dir','requestBlock',{...ask,kind:'unblock'},later(1)),'pres','f4');
 assert.equal(s.members[1].accessSuspended,false);act(s,'fs','receipt',samples.receipt);
 assert.throws(()=>act(s,'pres','receipt',samples.receipt),denied);
});
test('When the president or the director is targeted, the financial secretary takes that seat',()=>{
 for(const [target,other] of [['pres','dir'],['dir','pres']]){
  let s=act(base(),'fs','requestBlock',{...ask,memberId:target});
  assert.throws(()=>signed(s,target));
  s=signed(s,other);assert.ok(!s.members.find(m=>m.id===target).accessSuspended);
  s=signed(s,'f3');assert.equal(s.members.find(m=>m.id===target).accessSuspended,true);
  assert.throws(()=>act(s,'fs','secureAccount',{id:target,operation:'restore',confirm:true,reason:'Alone and quickly'}));
 }
 assert.throws(()=>act(base(),'fs','requestBlock',{...ask,memberId:'tre'}),undefined,'no seat for the financial secretary against the committee');
});
test('A pending request freezes roles, expires after 72 hours and can be withdrawn only by its author',()=>{
 let s=act(base(),'pres','requestBlock',ask);const id=s.blocks[0].id;
 for(const p of [{id:'dir',role:'member'},{id:'tre',role:'member'},{id:'mem',role:'treasurer'}])assert.throws(()=>act(s,'fs','updateMember',{...samples.updateMember,...p}),/figées/);
 assert.throws(()=>act(s,'fs','secureAccount',{...samples.secureAccount,id:'tre'}));
 assert.throws(()=>act(s,'dir','requestBlock',ask),/déjà/);
 assert.throws(()=>act(s,'dir','withdrawBlock',{id,confirm:true}));
 assert.throws(()=>act(s,'dir','signBlock',{id,confirm:true},later(72)));
 assert.throws(()=>act(s,'dir','signBlock',{id}));
 assert.equal(openBlocks(s,later(72)).length,0);assert.equal(openBlocks(s,later(71)).length,1);
 s=act(s,'pres','withdrawBlock',{id,confirm:true});
 assert.throws(()=>signed(s,'dir'));act(s,'fs','updateMember',{...samples.updateMember,role:'censor'});
 for(const bad of [{confirm:false},{reason:'x'},{kind:'unblock'},{kind:'x'},{memberId:'pres'},{memberId:'nobody'}])assert.throws(()=>act(base(),'pres','requestBlock',{...ask,...bad}),undefined,JSON.stringify(bad));
 for(const who of ['mem','fs'])assert.throws(()=>act(base(),who,'requestBlock',ask));
});
test('A signature given by someone who lost the seat no longer counts',()=>{
 let s=signed(act(base(),'pres','requestBlock',ask),'f1');s.council.current.members.shift();
 s=signed(s,'dir');assert.ok(!s.members[1].accessSuspended);
 s=signed(s,'f4');assert.equal(s.members[1].accessSuspended,true);
});
test('The person targeted is not warned; members see neither requests nor other people’s temporary access',()=>{
 let s=act(act(base(),'fs','grantAccess',grant({memberId:'sec',duties:['meetings']})),'pres','requestBlock',ask);const id=s.blocks[0].id;
 const view=who=>visibleState(s,s.members.find(m=>m.id===who));
 assert.equal(JSON.stringify(view('fs')).includes(id),false);assert.equal(JSON.stringify(view('fs')).includes('suspectes'),false);
 for(const who of ['pres','dir','f1','f4'])assert.equal(view(who).blocks.length,1,who);
 for(const who of ['mem','tre','sec','cen','aud'])assert.equal(view(who).blocks.length,0,who);
 for(const [who,n] of [['pres',1],['dir',1],['fs',1],['sec',1],['tre',0],['mem',0]])assert.equal(view(who).grants.length,n,who);
});
test('The three managers read the same data',()=>{
 let s=base();s.entries.push({id:'g',account:'gold',kind:'gold',amount:5000,memberId:'mem',cycleId:'c',date:'2026-07-18',at:now,actor:'fs'});
 s.audit=[{id:'a',at:now,actor:'fs',action:'receipt',detail:'{"memberId":"mem"}'}];s.admissions=[{id:'q',status:'pending',at:now,memberCode:'TB237-00020',email:'q@example.test',userId:'u'}];
 const [a,b,c]=['pres','fs','dir'].map(id=>visibleState(s,s.members.find(m=>m.id===id)));
 for(const k of ['members','entries','cycles','audit','admissions','loans','proposals','fines']){assert.deepEqual(a[k],b[k],k);assert.deepEqual(c[k],b[k],k);}
 assert.equal(a.members.find(m=>m.id==='mem').email,'mem@example.test');assert.equal(a.entries.length,2);
});
test('A space opened with a sole president hands operations to the financial secretary once',()=>{
 const s=base();s.members=[s.members[0]];
 const done=act(s,'pres','assumeFinance',{confirm:true});
 assert.equal(done.members[0].role,'financial_secretary');assert.equal(done.presidency.by,'pres');
 assert.throws(()=>act(s,'pres','assumeFinance',{}));assert.throws(()=>act(done,'pres','assumeFinance',{confirm:true}));
 assert.throws(()=>act(base(),'pres','assumeFinance',{confirm:true}));
});
