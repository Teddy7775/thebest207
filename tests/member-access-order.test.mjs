import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleArchive} from './example-archive.mjs';
import {importSources} from '../lib/sources/import.ts';
import {incorporateCurrentCycle} from '../lib/sources/current-cycle.ts';
import {emptyState,applyAction,cycleParticipants,visibleState} from '../lib/domain.ts';
import {byTurn,turns,orderLocked,restoreCallOrder} from '../lib/beneficiary-order.ts';
import {submitAdmission,decideAdmission,signedMember,nextCode} from '../lib/admissions.ts';

const chair={id:'chair',userId:'chair-login',name:'Chair',email:'chair@example.test',active:true,role:'president',shares:1,groups:[1],memberCode:'TB237-00001'};
function base(){
 const s=emptyState();
 s.members=[chair,...['a','b','c'].map((id,i)=>({...chair,userId:undefined,id,name:id,email:'',role:'member',accessVerified:false,memberCode:'TB237-0000'+(i+2)}))];
 return s;
}
test('Multiple ranks keep synthetic workbook order, one collection per person, no new payment or exposed rank of another member',()=>{
 const a=exampleArchive();
 const src=a.cycles.find(c=>c.id==='2026-2027');
 const meetings=src.sessions.filter(x=>x.type==='ordinary');
 const names=[...a.members].reverse();
 names.push(names[0]);
 for(const [i,m] of names.entries()){
  const rank=i+1;
  meetings[Math.floor(i/2)].rankSlots.push(rank);
  const record={id:'line'+rank,source:src.id,sheet:meetings[2].sheet,refs:['R'+(rank+3)+':U'+(rank+3)],category:'tontine_line',memberKey:m.key,date:meetings[2].date,amount:null,values:{}};
  a.records.push(record);
  if(rank!==names.length)a.records.push({...record,id:'draw'+rank,category:'draw',memberKey:rank===2?names[0].key:m.key,values:{rank}});
 }
 const s=incorporateCurrentCycle(importSources(emptyState(),a,'owner'),a,'owner');
 const c=s.cycles[0],entries=structuredClone(s.entries);
 assert.equal(orderLocked(c),true);
 assert.equal(turns(c).length,names.length);
 assert.deepEqual(turns(c).filter(v=>v.review).map(v=>v.rank),[2,names.length]);
 const unique=[...new Set(turns(c).map(t=>t.memberId))];
 const roster=byTurn(c,cycleParticipants(s,c));
 assert.equal(roster.length,a.members.length);
 assert.deepEqual(roster.map(m=>m.id),unique);
 const m=roster.find(m=>turns(c).filter(v=>v.memberId===m.id).length>1);
 const view=visibleState(s,m),own=turns(c).filter(v=>v.memberId===m.id);
 assert.deepEqual(turns(view.cycles[0]),own);
 assert.equal(view.members.length,1);
 const snapshot=structuredClone(c.callOrder);
 delete c.callOrder;
 restoreCallOrder(s,c,a);
 assert.deepEqual(snapshot,c.callOrder);
 assert.deepEqual(entries,s.entries);
});
test('AGE excluded; early swap moves only the specific reminder, third closure freezes remaining slots',()=>{
 const s=base(),now='2026-01-24T18:00:00Z';
 const sessions=['','a','b','c','a','b'].map((id,i)=>({id:String(i),attendance:{},date:'2026-0'+(i<4?'1':'2')+'-'+['03','10','17','24','07','21'][i],type:i?'ordinary':'age',status:i<3?'closed':'planned',beneficiaries:id?[{memberId:id,weight:1,ticket:'t'+i}]:[]}));
 s.cycles=[{id:'c',start:'2026-01-03',status:'active',drawn:true,sessions}];
 s.notices=[1,4].map(i=>({subject:'Your tontine turn',status:'queued',to:['a'],body:sessions[i].date}));
 const swap={a:'4',b:'5',reason:'Assemblée'};
 const early=applyAction(s,'chair','swap',swap,now);
 assert.deepEqual(turns(early.cycles[0]).map(v=>v.memberId),['a','b','c','b','a']);
 assert.equal(early.notices[0].body,sessions[1].date);
 assert.ok(early.notices[1].body.includes(sessions[5].date));
 assert.deepEqual(turns(visibleState(early,s.members[1]).cycles[0]).map(v=>v.rank),[1,5]);
 assert.throws(()=>applyAction(early,'chair','swap',swap,'2026-01-25T18:00:00Z'),/article 29/);
 early.cycles[0].sessions[3].status='closed';
 assert.throws(()=>applyAction(early,'chair','swap',swap,now),/troisième/);
});
test('existing account needs approval and a unique login; a claim cannot reserve future IDs',()=>{
 const u={userId:'login',email:'a@example.test'},p={mode:'existing',name:'A',phone:'2025551234',accept:true};
 const s=base();
 assert.throws(()=>submitAdmission(s,u,p));
 const fake=submitAdmission(s,u,{...p,existingCode:'TB237-99999'});
 assert.equal(nextCode(fake),'TB237-00005');
 const requested=submitAdmission(s,u,{...p,existingCode:' tb237-00002 '});
 const decision={decision:'approved',id:requested.admissions[0].id,identityVerified:true,reason:'Checked with register'};
 assert.equal(signedMember(requested,u),undefined);
 assert.throws(()=>decideAdmission(requested,chair,{...decision,identityVerified:false}));
 assert.throws(()=>decideAdmission(requested,s.members[1],decision));
 assert.throws(()=>decideAdmission(requested,chair,decision),/courriel/);
 const verified=applyAction(requested,'chair','secureAccount',{operation:'verify',id:'a',email:u.email,reason:'Confirmed in person',confirm:true});
 const approved=decideAdmission(verified,chair,decision);
 assert.equal(signedMember(approved,u).id,'a');
 assert.equal(signedMember(approved,{...u,userId:'other'}),undefined);
 assert.equal(approved.members.length,s.members.length);
 const conflict=submitAdmission(approved,{userId:'other',email:'b@example.test'},{...p,existingCode:'TB237-00002'});
 assert.throws(()=>decideAdmission(conflict,chair,{...decision,id:conflict.admissions[1].id}));
 for(const props of [{active:false},{accessVerified:true,email:'different@example.test'}]){
  const invalid=structuredClone(verified);Object.assign(invalid.members[1],props);
  assert.throws(()=>decideAdmission(invalid,chair,decision));
 }
});
test('news and notices reach the intended audience only, excluding unpublished items',()=>{
 let s=base();
 for(const [category,to,scheduledFor] of [['news','all'],['announcement','all'],['news',['a']],['news','all','2099-01-01']]){
  s=applyAction(s,'chair','message',{category,to,scheduledFor,channel:'inapp',subject:'Bulletin',body:'Information'},'2025-01-01T20:00:00Z');
 }
 const own=visibleState(s,s.members[1]),other=visibleState(s,s.members[2]);
 assert.deepEqual(own.notices.map(n=>n.category),['news','announcement','personal']);
 assert.deepEqual(other.notices.map(n=>n.category),['news','announcement']);
 assert.ok(other.notices.every(n=>n.to.length===1&&n.to[0]==='b'));
});
