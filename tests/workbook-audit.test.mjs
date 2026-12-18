import assert from 'node:assert/strict';
import {test} from 'node:test';
import {exampleArchive} from './example-archive.mjs';
import {emptyState,applyAction,balance,visibleState} from '../lib/domain.ts';
import {goldBooks} from '../lib/gold.ts';
import {importSources} from '../lib/sources/import.ts';
import {incorporateCurrentCycle} from '../lib/sources/current-cycle.ts';
import {sourceRefreshPreview,refreshCurrentCycle} from '../lib/sources/refresh.ts';
import {ageAttendance} from '../lib/age-attendance.ts';
const a=exampleArchive();
const owner={id:'owner',name:'Owner',role:'president',active:true,shares:1,groups:[1],joined:'2026-01-01'};
function fixture(){let s=importSources(emptyState(),a,'owner');s.members.push(owner);return incorporateCurrentCycle(s,a,'owner');}
test('test workbook covers source sheets and 20 ordinary/3 AGE while preserving transition source',()=>{const cy=a.cycles[1];assert.equal(cy.sheets.length,5);assert.equal(cy.sessions.filter(s=>s.type==='ordinary').length,20);assert.equal(cy.sessions.filter(s=>s.type==='age').length,3);assert.ok(a.books[1].sheets.some(s=>s.name==='24'));assert.equal(a.retrievedAt,'2026-10-10');assert.ok(a.issues.some(i=>i.kind==='cycle_transition'));});
test('first-call absence is preserved without inferring final absence or fine',()=>{const rows=a.records.filter(r=>r.source==='2026-2027'&&r.sheet==='Appel3'&&r.category==='attendance');assert.equal(rows.filter(r=>r.values.firstAbsent==='a').length,4);assert.ok(rows.every(r=>!r.values.status));assert.ok(rows.every(r=>!r.amount));const draft=ageAttendance({first:'absent',second:'unknown',status:'pending',confirmed:false});assert.equal(draft.status,'pending');assert.throws(()=>ageAttendance({...draft.calls,status:'absent',confirmed:true}));assert.throws(()=>ageAttendance({first:'present',second:'absent',status:'absent',confirmed:true}));});
test('confirmed double calls enforce permissions, roster, closure guard and prevent legacy overwrite',()=>{let s=fixture();s.cycles[0].sessions=[{id:'age',type:'age',date:'2026-10-10',status:'planned',notes:'',attendance:{},beneficiaries:[]}];const id=s.cycles[0].participants[0].memberId,p={sessionId:'age',memberId:id,first:'present',second:'present',status:'present',confirmed:true};assert.throws(()=>applyAction(s,id,'ageRollCall',p,'2026-10-10T23:00:00Z'));s=applyAction(s,'owner','ageRollCall',p,'2026-10-10T23:00:00Z');assert.equal(s.cycles[0].sessions[0].attendance[id].calls.confirmed,true);assert.throws(()=>applyAction(s,'owner','attendance',{sessionId:'age',memberId:id,status:'absent'}));s.cycles[0].sessions[0].status='closed';assert.throws(()=>applyAction(s,'owner','ageRollCall',p));});
test('G3 debt totals exclude collective duplicate; linked deposits use correct member IDs',()=>{const s=fixture(),b=goldBooks(a,s,owner)[1],p=b.periods[2];assert.equal(p.principal,100000);assert.equal(p.interest,5000);assert.equal(p.due,100000);assert.equal(p.pool,null);assert.ok(p.checks.some(v=>v.message==='collective_double_count'));const firstAccount=b.accounts.find(x=>s.members.find(m=>m.id===x.memberId)?.sourceKey==='sample0'),secondAccount=b.accounts.find(x=>s.members.find(m=>m.id===x.memberId)?.sourceKey==='sample1');assert.equal(b.allocations.find(x=>x.accountId===firstAccount.id&&x.periodId===b.periods[1].id).net,20000);assert.equal(b.allocations.find(x=>x.accountId===secondAccount.id&&x.periodId===b.periods[1].id).net,30000);});
test('suspicious source entries never initialize operational funds; holds keep import cash at zero',()=>{const s=fixture();const bad=a.records.filter(r=>r.source==='2026-2027'&&r.values.requiresReview);assert.equal(bad.length,2);assert.ok(bad.every(r=>!s.entries.some(e=>e.id==='import-'+r.id)));for(const k of ['gold','tontine','association','death','savings'])assert.equal(balance(s,k),0);assert.equal(s.loans.length,0);});
test('refresh preserves prior reports and balances; conflicts and approved takeover prevent unsafe refresh',()=>{const old=structuredClone(a);old.retrievedAt='2026-09-19';let s=importSources(emptyState(),old,'owner');s.members.push(owner);s=incorporateCurrentCycle(s,old,'owner');const before=s.cycles[0].sessions.filter(x=>x.status==='closed').map(x=>JSON.stringify(x.report));const preview=sourceRefreshPreview(s,a,'owner');assert.equal(preview.blocked.length,0);assert.ok(preview.added.length>0);const next=refreshCurrentCycle(s,a,'owner');assert.equal(sourceRefreshPreview(next,a,'owner').available,false);assert.deepEqual(next.cycles[0].sessions.slice(0,before.length).map(x=>JSON.stringify(x.report)),before);for(const k of ['gold','tontine','association','death','savings'])assert.equal(balance(next,k),0);s.cycles[0].takeover.validated=true;assert.throws(()=>refreshCurrentCycle(s,a,'owner'));s.cycles[0].takeover.validated=false;s.entries.find(e=>e.relatedId?.startsWith('source-import:')).amount+=1;assert.throws(()=>refreshCurrentCycle(s,a,'owner'));});
test('meeting decisions have responsible person, deadline, immutable closed minutes and member privacy',()=>{let s=fixture();const x=s.cycles[0].sessions.find(x=>x.status==='planned'),id=s.cycles[0].participants[0].memberId,p={sessionId:x.id,text:'Préparer le projet communautaire',ownerId:id,due:'2026-11-01',status:'open'};s=applyAction(s,'owner','meetingDecision',p);assert.equal(s.cycles[0].sessions.find(y=>y.id===x.id).decisions.length,1);assert.equal(visibleState(s,s.members.find(m=>m.id===id)).cycles[0].sessions.find(y=>y.id===x.id).decisions.length,0);s.cycles[0].sessions.find(y=>y.id===x.id).status='closed';assert.throws(()=>applyAction(s,'owner','meetingDecision',p));});

import {reconcileTontine} from '../lib/sources/refresh.ts';
import {meetingTontine} from '../lib/tontine.ts';
test('supplement: opening changes once, without releasing cash or overwriting local work',()=>{
 const before=fixture(),next=structuredClone(a),source=next.cycles[1].id;
 const opening=s=>{const c=s.cycles[0];return meetingTontine(s,c,c.sessions.find(x=>x.status==='planned')).opening;};
 const prior=a.retrievedAt,through=before.cycles[0].sessions.find(x=>x.status==='planned').date;
 next.retrievedAt=through;
 const r={source,sheet:'demo',date:through,memberKey:'sample0',refs:['A1'],values:{}};
 next.records.push({...r,id:'demo-in',category:'tontine_receipt',amount:7300},{...r,id:'demo-out',category:'payout',amount:2500});
 const sum=kind=>before.entries.reduce((n,e)=>n+(e.kind===kind?e.amount:0),0);
 next.tontineUpdate={prior,through,source,collected:sum('contribution')+7300,paid:2500-sum('payout'),sha256:'example'};
 const after=reconcileTontine(before,next);
 assert.equal(opening(after),opening(before)+4800);assert.equal(balance(after,'tontine'),0);
 assert.strictEqual(reconcileTontine(after,next),after);
 const local=structuredClone(before);local.cycles[0].sessions.find(x=>x.status==='planned').notes='Local';
 const blocked=reconcileTontine(local,next);assert.ok(blocked.cycles[0].takeover.tontineReview);
 assert.deepEqual(blocked.entries,before.entries);
});
