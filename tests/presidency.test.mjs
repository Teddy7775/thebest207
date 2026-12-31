import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,applyAction,visibleState} from '../lib/domain.ts';
import {acceptPresidency,invitedAsPresident} from '../lib/presidency.ts';
import {submitAdmission} from '../lib/admissions.ts';

const person=(id,role,extra={})=>({id,role,active:true,name:id,email:id+'@example.test',memberCode:'TB237-0000'+extra.n,userId:'login-'+id,shares:1,groups:[1],...extra});
const vacant=()=>{const s=emptyState();s.members=[person('fs','financial_secretary',{n:1}),person('ana','member',{n:2,userId:undefined})];s.presidency={by:'fs'};return s;};
const form={email:'Chair@Example.test',name:'Chair',confirm:true};
const chair={userId:'login-chair',email:'chair@example.test'};

test('The financial secretary designates, the proven address accepts, and the power is then spent',()=>{
 const s=applyAction(vacant(),'fs','designatePresident',form);
 assert.equal(s.members.some(m=>m.role==='president'),false);
 const done=acceptPresidency(s,chair),p=done.members.find(m=>m.role==='president');
 assert.equal(p.userId,'login-chair');assert.equal(p.email,'chair@example.test');assert.equal(p.memberCode,'TB237-00003');
 assert.equal(done.members[0].role,'financial_secretary');
 assert.equal(done.presidency,undefined);
 assert.throws(()=>applyAction(done,'fs','designatePresident',{...form,email:'other@example.test'}));
 assert.throws(()=>acceptPresidency(done,{userId:'login-x',email:'chair@example.test'}));
 assert.equal(done.audit.at(-1).action,'acceptPresidency');
});
test('Nobody else can designate, and the financial secretary cannot become president or name one by a role edit',()=>{
 const s=vacant();s.members.push(person('aud','auditor',{n:3}));
 assert.throws(()=>applyAction(s,'aud','designatePresident',form));
 for(const bad of [{email:'fs@example.test'},{email:'FS@example.test'},{email:'x'},{name:''},{confirm:false},{memberCode:'TB237-00001'},{memberCode:'TB237-99999'},{email:'ana@example.test'}])
  assert.throws(()=>applyAction(s,'fs','designatePresident',{...form,...bad}),undefined,JSON.stringify(bad));
 for(const [a,p] of [['updateMember',{id:'ana',role:'president',confirm:true,reason:'Election result'}],['updateMember',{id:'fs',role:'president',confirm:true,reason:'Election result'}],['requestAdminAccess',{role:'president',reason:'x'}]])
  assert.throws(()=>applyAction(s,'fs',a,p),undefined,a);
});
test('Only the exact address is invited, a correction replaces it, and a president closes the door',()=>{
 let s=applyAction(vacant(),'fs','designatePresident',form);
 assert.equal(invitedAsPresident(vacant(),chair),false);
 assert.equal(invitedAsPresident(s,{userId:'u',email:'chair@example.test.evil.test'}),false);
 assert.throws(()=>acceptPresidency(s,{userId:'',email:'chair@example.test'}));
 assert.throws(()=>acceptPresidency(s,{userId:'login-fs',email:'chair@example.test'}));
 s=applyAction(s,'fs','designatePresident',{...form,email:'new@example.test'});
 assert.throws(()=>acceptPresidency(s,chair));
 s.members.push(person('p','president',{n:3}));
 assert.throws(()=>acceptPresidency(s,{userId:'n',email:'new@example.test'}));
});
test('An existing profile keeps its history and a pending application is closed',()=>{
 let s=applyAction(vacant(),'fs','designatePresident',{...form,email:'ana@example.test',memberCode:'tb237-00002'});
 const ana={userId:'login-ana',email:'ana@example.test'};
 s=submitAdmission(s,ana,{name:'Ana',phone:'+237 600000000',mode:'new',accept:true});
 const done=acceptPresidency(s,ana);
 assert.equal(done.members.length,2);assert.equal(done.members[1].role,'president');assert.equal(done.members[1].name,'ana');
 assert.equal(done.admissions[0].status,'rejected');
});
test('The designated address is visible only to the person who entered it',()=>{
 const s=applyAction(vacant(),'fs','designatePresident',form);s.members.push(person('aud','auditor',{n:3}),person('mem','member',{n:4}));
 assert.equal(visibleState(s,s.members[0]).presidency.email,'chair@example.test');
 for(const i of [2,3])assert.equal(JSON.stringify(visibleState(s,s.members[i])).includes('chair@example.test'),false);
});
