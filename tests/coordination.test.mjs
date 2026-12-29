import test from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,emptyState,visibleState} from '../lib/domain.ts';
import {syncDecision,swapImpact} from '../lib/coordination.ts';
const now='2026-01-17T16:00:00Z';
function initial(){
 const s=emptyState();
 s.members=['president','member','financial_secretary'].map((role,i)=>({id:String(i),active:true,name:role,role}));
 const sessions=['2026-01-17','2026-01-31','2026-02-14'].map((date,i)=>({id:String(i),date,status:'planned',type:'ordinary',attendance:{},beneficiaries:[{memberId:String(i),weight:i===0?.5:1,ticket:String(i)}]}));
 s.cycles=[{id:'cycle',name:'Cycle',amount:100000,start:'2026-01-03',status:'active',drawn:true,participants:[{memberId:'0',shares:15}],sessions}];
 return s;
}
test('A swap with equal final totals cannot spend the next collection in advance',()=>{
 const s=initial();
 assert.deepEqual(swapImpact(s.cycles[0],'0','1'),{date:'2026-01-17',shortfall:500000});
 assert.throws(()=>applyAction(s,'2','swap',{a:'0',b:'1',reason:'Vote en séance'},now),/insuffisants/);
 assert.equal(s.cycles[0].sessions[0].beneficiaries[0].weight,.5);
});
test('Only the chair can confirm a matching imported rank, once, without editing history',()=>{
 const s=initial(),c=s.cycles[0];
 c.sessions.forEach(x=>x.status='closed');c.takeover={validated:true};
 const line={rank:3,memberId:'1',date:c.sessions[2].date,review:true};
 c.callOrder=[line,{rank:4,memberId:'2',date:line.date,review:true}];
 const p={...line,cycleId:c.id,reference:'PV 2026-02-14',confirm:true};
 assert.throws(()=>applyAction(s,'2','confirmRank',p,now));
 for(const change of [{date:'2025-01-01'},{rank:4},{reference:''},{confirm:false},{memberId:'0'},{cycleId:'old'}])
  assert.throws(()=>applyAction(s,'0','confirmRank',{...p,...change},now));
 const next=applyAction(s,'0','confirmRank',p,now);
 assert.deepEqual(next.entries,s.entries);
 assert.deepEqual(next.cycles[0].sessions,c.sessions);
 assert.deepEqual(visibleState(next,s.members[1]).cycles[0].callOrder,[{...line,review:false}]);
 assert.equal(next.cycles[0].callOrder[1].review,true);
 assert.equal(JSON.parse(next.audit.at(-1).detail).reference,p.reference);
 assert.throws(()=>applyAction(next,'0','confirmRank',p,now));
});
test('Refresh ignores stale responses, protects drafts and resets on a role or account change',()=>{
 const local={version:4,id:'a',role:'financial_secretary',day:'2026-01-20',dirty:true,busy:false},remote={...local,version:5};
 assert.equal(syncDecision(local,remote),'hold');
 assert.equal(syncDecision({...local,dirty:false},remote),'apply');
 assert.equal(syncDecision({...local,busy:true},remote),'ignore');
 assert.equal(syncDecision(local,{...remote,version:3}),'ignore');
 assert.equal(syncDecision(local,{...remote,role:'member'}),'reset');
 assert.equal(syncDecision(local,{...remote,id:'b'}),'reset');
 assert.equal(syncDecision({...local,dirty:false},{...local,day:'2026-01-21'}),'apply');
});
