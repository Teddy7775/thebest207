import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,applyAction,visibleState} from '../lib/domain.ts';
import {signedMember,submitAdmission,decideAdmission} from '../lib/admissions.ts';
import {canExport,paymentView} from '../lib/access-control.ts';

const base=()=>{
 const s=emptyState();
 s.members=['president','secretary','member','treasurer','auditor','investment_director','financial_secretary','censor'].map((role,i)=>({
  role,id:role,active:true,name:role,email:role+'@example.test',memberCode:'TB237-0000'+(i+1),
  userId:'login-'+role,sourceEmail:'source@example.test',shares:1,groups:[1],accessVerified:true
 }));
 return s;
};
const change={id:'member',operation:'suspend',reason:'Request verified in person',confirm:true};
test('Suspension stops online access, preserves financial membership and cancels outstanding grants',()=>{
 const s=base();s.entries=[{memberId:'member',amount:12345}];s.adminAccessRequests=[{id:'r',memberId:'member',role:'treasurer',status:'pending'}];
 const u={userId:'login-member',email:'member@example.test'};
 const blocked=applyAction(s,'financial_secretary','secureAccount',change);
 assert.equal(signedMember(blocked,u),undefined);
 assert.equal(blocked.members[2].active,true);
 assert.deepEqual(s.entries,blocked.entries);
 assert.equal(blocked.adminAccessRequests[0].status,'rejected');
 assert.throws(()=>applyAction(blocked,'financial_secretary','decideAdminAccess',{id:'r',approve:true}));
 assert.throws(()=>submitAdmission(blocked,u,{}));
 const restored=applyAction(blocked,'financial_secretary','secureAccount',{...change,operation:'restore'});
 assert.equal(signedMember(restored,u).memberCode,'TB237-00003');
 assert.equal(restored.audit.filter(a=>a.action==='secureAccount').length,2);
});
test('Secretariat cannot suspend or certify officers, and a role edit cannot transfer the presidency',()=>{
 const s=base();
 for(const actor of ['secretary','treasurer','member','auditor','president','investment_director'])assert.throws(()=>applyAction(s,actor,'secureAccount',change));
 for(const p of [{id:'president'},{id:'investment_director'},{id:'financial_secretary'},{confirm:false},{reason:''},{operation:'remove'}])
  assert.throws(()=>applyAction(s,'financial_secretary','secureAccount',{...change,...p}));
 assert.throws(()=>applyAction(s,'financial_secretary','updateMember',{...change,role:'president'}));
 delete s.members[3].userId;
 assert.throws(()=>applyAction(s,'secretary','secureAccount',{...change,id:'treasurer',operation:'verify',email:'test@example.test'}));
});
test('Duplicate account links fail closed and unverified or suspended profiles cannot be claimed',()=>{
 const s=base();s.members[2].userId=s.members[1].userId;
 assert.equal(signedMember(s,{userId:'login-secretary'}),undefined);
 delete s.members[2].userId;
 const request=submitAdmission(s,{userId:'new',email:'member@example.test'},{name:'Applicant',existingCode:'TB237-00003',mode:'existing',phone:'2025550100',accept:true});
 const decision={id:request.admissions[0].id,decision:'approved',identityVerified:true,reason:'Verified in person'};
 for(const field of [{accessSuspended:true},{accessVerified:false},{email:''},{email:'different@example.test'}]){
  const d=structuredClone(request);Object.assign(d.members[2],field);
  assert.throws(()=>decideAdmission(d,s.members[6],decision));
 }
});
test('Account identifiers, payment links, admission contacts and private notes are excluded from financial views',()=>{
 const s=base();s.admissions=[{status:'pending',email:'request@example.test',userId:'applicant'}];
 s.audit=[{action:'admissionRequested',actor:'applicant',detail:'private-address'}];s.processed=['request-key'];
 s.notices=[{to:['member'],readBy:[],status:'published',body:'member-only',scheduledFor:'2020-01-01'}];
 const pay={id:'p',memberId:'member',createdBy:'member',checkoutUrl:'private-link',receipt:{text:'paid',to:'secret@example.test'}};
 s.payments=[pay];
 for(const m of s.members.filter(m=>['treasurer','auditor','censor'].includes(m.role))){
  const v=visibleState(s,m);
  for(const value of ['private-link','login-','member-only','request-key','applicant','private-address','source@example.test','member@example.test','secret@example.test','request@example.test'])
   assert.equal(JSON.stringify(v).includes(value),false,value);
  assert.equal(canExport(m.role,false),false);
 }
 assert.equal(paymentView(pay,s.members[2]).checkoutUrl,'private-link');
 for(const role of ['president','financial_secretary','investment_director'])assert.equal(canExport(role,false),true);
 assert.equal(canExport('treasurer',true),true);
 assert.equal(canExport('member',true),false);
 assert.equal(s.members[2].userId,'login-member');
});
