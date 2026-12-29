import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,applyAction,visibleState} from '../lib/domain.ts';
import {signedMember,submitAdmission,decideAdmission} from '../lib/admissions.ts';
import {BUREAU} from '../lib/bureau.ts';
import {canExport,paymentView} from '../lib/access-control.ts';

const base=()=>{
 const s=emptyState();
 s.members=['president','secretary','member','treasurer','auditor','investment_director','financial_secretary','censor'].map((role,i)=>({
  role:BUREAU.includes(role)?role:'member',id:role,active:true,name:role,email:role+'@example.test',memberCode:'TB237-0000'+(i+1),
  userId:'login-'+role,sourceEmail:'source@example.test',shares:1,groups:[1],accessVerified:true
 }));
 return s;
};
const change={id:'member',operation:'suspend',reason:'Request verified in person',confirm:true};
test('Suspension stops online access, and preserves financial membership',()=>{
 const s=base();s.entries=[{memberId:'member',amount:12345}];
 const u={userId:'login-member',email:'member@example.test'};
 const blocked=applyAction(s,'president','secureAccount',change);
 assert.equal(signedMember(blocked,u),undefined);
 assert.equal(blocked.members[2].active,true);
 assert.deepEqual(s.entries,blocked.entries);
 assert.throws(()=>submitAdmission(blocked,u,{}));
 const restored=applyAction(blocked,'president','secureAccount',{...change,operation:'restore'});
 assert.equal(signedMember(restored,u).memberCode,'TB237-00003');
 assert.equal(restored.audit.filter(a=>a.action==='secureAccount').length,2);
});
test('Only the president suspends, nobody else certifies officers, and a role edit cannot transfer the presidency',()=>{
 const s=base();
 for(const actor of ['financial_secretary','investment_director','secretary','treasurer','member'])assert.throws(()=>applyAction(s,actor,'secureAccount',change));
 for(const p of [{id:'president'},{confirm:false},{reason:''},{operation:'remove'}])
  assert.throws(()=>applyAction(s,'president','secureAccount',{...change,...p}));
 assert.throws(()=>applyAction(s,'president','updateMember',{...change,role:'president'}));
 delete s.members[3].userId;
 assert.throws(()=>applyAction(s,'financial_secretary','secureAccount',{...change,id:'investment_director',operation:'verify',email:'test@example.test'}));
});
test('Duplicate account links fail closed and unverified or suspended profiles cannot be claimed',()=>{
 const s=base();s.members[2].userId=s.members[1].userId;
 assert.equal(signedMember(s,{userId:'login-secretary'}),undefined);
 delete s.members[2].userId;
 const request=submitAdmission(s,{userId:'new',email:'member@example.test'},{name:'Applicant',existingCode:'TB237-00003',mode:'existing',phone:'2025550100',accept:true});
 const decision={id:request.admissions[0].id,decision:'approved',identityVerified:true,reason:'Verified in person'};
 for(const field of [{accessSuspended:true},{accessVerified:false},{email:''},{email:'different@example.test'}]){
  const d=structuredClone(request);Object.assign(d.members[2],field);
  assert.throws(()=>decideAdmission(d,s.members[0],decision));
 }
});
test('Account identifiers, payment links, admission contacts and private notes are excluded from financial views',()=>{
 const s=base();s.admissions=[{status:'pending',email:'request@example.test',userId:'applicant'}];
 s.audit=[{action:'admissionRequested',actor:'applicant',detail:'private-address'}];s.processed=['request-key'];
 s.notices=[{to:['member'],readBy:[],status:'published',body:'member-only',scheduledFor:'2020-01-01'}];
 const pay={id:'p',memberId:'member',createdBy:'member',checkoutUrl:'private-link',receipt:{text:'paid',to:'secret@example.test'}};
 s.payments=[pay];
 for(const m of s.members.filter(m=>['financial_secretary','investment_director'].includes(m.role))){
  const v=visibleState(s,m);
  // The financial secretary registers members, so contact details stay visible to that office.
  const contacts=m.role==='financial_secretary'?[]:['member-only','member@example.test'];
  for(const value of [...contacts,'private-link','login-','request-key','applicant','private-address','source@example.test','secret@example.test','request@example.test'])
   assert.equal(JSON.stringify(v).includes(value),false,value);
  assert.equal(canExport(m.role,false),false);
 }
 assert.equal(paymentView(pay,s.members[2]).checkoutUrl,'private-link');
 assert.equal(canExport('president',false),true);
 assert.equal(canExport('financial_secretary',true),true);
 assert.equal(canExport('member',true),false);
 assert.equal(s.members[2].userId,'login-member');
});
