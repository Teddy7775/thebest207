import test from 'node:test';
import assert from 'node:assert/strict';
import {applyAction,emptyState,visibleState} from '../lib/domain.ts';
import {alignImportedTurns,assignTurns,meetingTontine,personalTontine} from '../lib/tontine.ts';
const now='2026-07-20T15:00:00Z';
const act=(s,a,p,who='p')=>applyAction(s,who,a,p,now);
function sample(){
 const s=emptyState();
 s.members=[['p','president',9],['t','financial_secretary',7.5],['m','member',1.5]].map(([id,role,shares])=>({id,name:id,role,active:true,docs:true,shares,groups:[]}));
 const dates=['2026-07-04','2026-07-18','2026-08-01'];
 s.cycles=[{id:'c',name:'Test',start:'2026-07-04',end:'2027-05-01',status:'active',drawn:true,rulesAccepted:true,amount:100000,
  participants:s.members.map(m=>({memberId:m.id,shares:m.shares,groups:[]})),
  sessions:dates.map((date,i)=>({date,id:'x'+i,type:'ordinary',status:i?'planned':'closed',notes:'',attendance:{},beneficiaries:i?[{memberId:'m',weight:i===1?1:.5,ticket:'t'+i}]:[]}))}];
 const add=(id,memberId,amount,sessionId='x1')=>s.entries.push({id,memberId,amount,sessionId,kind:'contribution',account:'tontine',date:dates[sessionId==='x0'?0:1],cycleId:'c'});
 add('opening','p',500000,'x0');
 for(const m of s.members)add('e'+m.id,m.id,m.shares*100000);
 s.entries.push({id:'other',memberId:'m',amount:98000,kind:'gold',account:'gold',cycleId:'c',date:dates[1],sessionId:'x1'});
 return s;
}
const request={kind:'payout',memberId:'m',amount:2000000,memo:'Turn',sessionId:'x1'};
for(const payoutMethod of ['cash','bank_transfer'])test('confirmed '+payoutMethod+' payout, cash carry, personal totals and frozen report',()=>{
 let s=act(sample(),'proposeExpense',request);
 const id=s.proposals[0].id,summary=()=>meetingTontine(s,s.cycles[0],s.cycles[0].sessions[1]);
 assert.equal(summary().remaining,2300000);assert.equal(summary().pending,2000000);
 assert.throws(()=>act(s,'approveExpense',{id,payoutMethod}));
 for(const bad of [undefined,'card'])assert.throws(()=>act(s,'approveExpense',{id,payoutMethod:bad},'t'),/mode de versement/);
 for(const paidOn of ['2026-07-17','2026-07-21'])assert.throws(()=>act(s,'approveExpense',{id,payoutMethod,paidOn},'t'),/paiement/);
 s=act(s,'approveExpense',{id,payoutMethod,paidOn:'2026-07-19'},'t');
 assert.equal(summary().net,-200000);assert.equal(summary().remaining,300000);assert.equal(summary().pending,0);
 assert.throws(()=>act(s,'proposeExpense',request));
 const mine=personalTontine(visibleState(s,s.members[2]),'m','2026-07-20')[0];
 assert.deepEqual(mine.payments,[{date:'2026-07-19',amount:2000000,method:payoutMethod}]);
 assert.equal(mine.contributed,150000);assert.equal(mine.received,2000000);
 assert.equal(mine.next.date,'2026-08-01');assert.equal(mine.next.amount,1000000);
 assert.deepEqual(mine,personalTontine(s,'m','2026-07-20')[0]);
 for(const m of s.members)s.cycles[0].sessions[1].attendance[m.id]={status:'present'};
 s=act(s,'closeSession',{id:'x1'});
 assert.deepEqual(s.cycles[0].sessions[1].report.tontine,summary());
 assert.equal(meetingTontine(s,s.cycles[0],s.cycles[0].sessions[2]).opening,300000);
});
test('frozen ranks correct the schedule, not actual payments; unresolved ranks cannot be paid',()=>{
 const s=sample(),c=s.cycles[0];c.takeover={source:'sample'};c.participants[2].shares=1.25;
 c.callOrder=[{rank:1,memberId:'m',date:c.sessions[1].date,review:true},{rank:2,memberId:'m',date:c.sessions[2].date}];
 c.sessions[1].beneficiaries[0].memberId='t';
 const before=structuredClone(s.entries);
 alignImportedTurns(c);
 assert.equal(c.sessions[1].beneficiaries[0].memberId,'m');
 assert.equal(c.sessions[2].beneficiaries[0].weight,.25);
 assert.deepEqual(s.entries,before);
 assert.throws(()=>act(s,'proposeExpense',request),/Rang/);
});
test('duplicate tickets, oversized ticket, and later receipts cannot fund a second or excessive payout',()=>{
 const s=sample(),x=s.cycles[0].sessions[1];
 x.beneficiaries.push({...x.beneficiaries[0],ticket:'extra'});
 assert.throws(()=>act(s,'proposeExpense',{...request,amount:4000000}),/seul passage/);
 x.beneficiaries.pop();x.beneficiaries[0].weight=1.5;
 assert.throws(()=>act(s,'proposeExpense',request),/seul passage/);
 x.beneficiaries[0].weight=1;s.entries[0].sessionId='x2';
 let next=act(s,'proposeExpense',request);
 const payload={id:next.proposals[0].id,payoutMethod:'cash'};
 assert.throws(()=>act(next,'approveExpense',payload,'t'));
 next=act(next,'approveExpense',{...payload,paymentReference:'Receipt 67 / advance'},'t');
 for(const m of next.members)next.cycles[0].sessions[1].attendance[m.id]={status:'present'};
 next=act(next,'closeSession',{id:'x1'});
 const c=next.cycles[0];
 assert.equal(c.sessions[1].report.negativeBalance,true);
 assert.equal(c.sessions[1].report.tontine.remaining,-200000);
 assert.equal(meetingTontine(next,c,c.sessions[2]).opening,-200000);
 assert.equal(meetingTontine(next,c,c.sessions[2]).remaining,300000);
 assert.equal(next.entries.find(e=>e.account==='gold').amount,98000);
});
test('twenty shares never collapse onto a single draw date, even with consecutive tickets',()=>{
 const sessions=Array.from({length:20},()=>({}));
 const tickets=[20,10,3.5,1.5].flatMap((shares,m)=>Array.from({length:Math.ceil(shares)},(_,i)=>({memberId:String(m),weight:Math.min(1,shares-i),ticket:m+'-'+i})));
 assert.ok(assignTurns(sessions,tickets));
 let allocated=0;
 sessions.forEach((x,i)=>{
  const ids=x.beneficiaries.map(b=>b.memberId);
  assert.equal(ids.length,new Set(ids).size);assert.ok(ids.includes('0'));
  allocated+=x.beneficiaries.reduce((n,b)=>n+b.weight,0);
  assert.ok(allocated*20<=35*(i+1));
 });
 assert.equal(allocated,35);
});

test('opening reserve needs two people and never changes contribution carry',()=>{
 let s=sample();s.cycles[0].takeover={validated:true};
 s.entries.push({id:'hold',account:'tontine',kind:'source_reconciliation_hold',cycleId:'c',amount:-500000});
 const req={amount:500000,confirm:true,reference:'Bank reconciliation'};
 s=act(s,'reconcileOpening',req);
 const id=s.proposals[0].id;
 assert.throws(()=>act(s,'reconcileOpening',{...req,id}));
 assert.throws(()=>act(s,'approveExpense',{id},'t'));
 s=act(s,'reconcileOpening',{...req,id},'t');
 assert.equal(meetingTontine(s,s.cycles[0],s.cycles[0].sessions[1]).opening,500000);
 assert.throws(()=>act(s,'reconcileOpening',{...req,id},'t'));
});
