import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyAction,drawableCycle,emptyState,recordDraw,schedule} from '../lib/domain.ts';
import {cleanValue,drawList,listHash,newSecret,resolveDraw,revealed,sha256,verifyDraw,REVEAL_STEP} from '../lib/live-draw.ts';
import {turns} from '../lib/beneficiary-order.ts';

const now='2026-07-04T21:00:00Z';
function fixture(count=36){
 const s=emptyState();
 s.members=Array.from({length:count},(_,i)=>({id:'m'+i,name:'Membre '+i,email:i+'@example.com',role:['president','investment_director','financial_secretary'][i]||'member',shares:i===5?2:i>=count-4?.5:1,groups:i===5?[2,8]:[1+i%9],active:true,completedCycles:2,joined:'2024-01-01',docs:true,consent:false}));
 s.cycles=[{id:'c',name:'Cycle',start:'2026-07-04',end:'2027-06-19',amount:100000,status:'draft',drawn:false,rulesAccepted:true,sessions:schedule('2026-07-04','2027-06-19',['2026-07-04','2026-11-07','2027-03-13'])}];
 s.settings.distributionAccepted=true;return s;
}
const words=[{memberId:'m1',value:'mangue',by:'m1'},{memberId:'m9',value:'237',by:'m9'}];
async function drawn(s,secret=newSecret(),contributions=words){
 const list=drawList(s,s.cycles[0]),r=await resolveDraw(list,secret,contributions);
 const proof={format:'thebest237-draw-v1',id:'d',rehearsal:false,list,listHash:await listHash(list),commitment:await sha256(secret),secret,contributions,attempt:r.attempt,ranks:r.ranks,names:{},cancelled:[]};
 return {list,proof,...r};
}
test('même liste, même secret, mêmes participations : même ordre, quel que soit leur ordre d’arrivée',async()=>{
 const s=fixture(),a=await drawn(s,'x'),b=await drawn(s,'x',[...words].reverse());
 assert.deepEqual(a.ranks,b.ranks);
 for(const other of [await drawn(s,'y'),await drawn(s,'x',[words[0],{...words[1],value:'238'}])])assert.notDeepEqual(a.ranks,other.ranks);
});
test('chaque part sort une fois et les groupes de priorité sont respectés',async()=>{
 const s=fixture();
 for(let i=0;i<30;i++){
  const {tickets,list,ranks}=await drawn(s);
  assert.equal(new Set(tickets.map(t=>t.ticket)).size,list.tickets.length);assert.equal(ranks.length,list.tickets.length);
  assert.ok(tickets.every((t,n)=>!n||tickets[n-1].group<=t.group));
 }
});
test('le tirage est équitable dans un groupe',async()=>{
 const list={cycleId:'c',rounds:Array.from({length:20},(_,i)=>String(i).padStart(2,'0')),tickets:['a','b','c','d'].map(id=>({ticket:id,memberId:id,weight:1,group:1}))},first={a:0,b:0,c:0,d:0};
 for(let i=0;i<2000;i++)first[(await resolveDraw(list,'s'+i,[])).tickets[0].memberId]++;
 // 500 expected each; 6 standard deviations is about 116.
 for(const n of Object.values(first))assert.ok(Math.abs(n-500)<116,JSON.stringify(first));
});
test('la preuve se vérifie, et toute retouche se voit',async()=>{
 const {proof}=await drawn(fixture());
 assert.deepEqual(await verifyDraw(proof),{list:true,secret:true,order:true});
 const edit=f=>{const p=structuredClone(proof);f(p);return verifyDraw(p);};
 assert.equal((await edit(p=>{p.secret='autre';})).secret,false);
 assert.equal((await edit(p=>{p.contributions[0].value='citron';})).order,false);
 assert.equal((await edit(p=>{[p.ranks[0].memberId,p.ranks[1].memberId]=[p.ranks[1].memberId,p.ranks[0].memberId];})).order,false);
 assert.equal((await edit(p=>{p.list.tickets[0].group=1+p.list.tickets[0].group%9;})).list,false);
});
test('le résultat enregistré dans le cycle est celui qui a été montré, une seule fois',async()=>{
 const s=fixture(),{tickets,proof,ranks}=await drawn(s),saved=recordDraw(s,'m0',tickets,proof,now);
 assert.deepEqual(turns(saved.cycles[0]).map(t=>[t.rank,t.memberId,t.date]),ranks.map(r=>[r.rank,r.memberId,r.date]));
 assert.equal(saved.cycles[0].status,'active');assert.equal(JSON.parse(saved.cycles[0].drawProof).id,'d');assert.equal(s.cycles[0].drawn,false);
 assert.throws(()=>recordDraw(saved,'m0',tickets,proof,now),/tirage unique/);
 assert.throws(()=>recordDraw(s,'m9',tickets,proof,now),/rôle/);
 assert.throws(()=>drawableCycle({...s,cycles:[{...s.cycles[0],rulesAccepted:false}]},s.members[0],now),/règles/);
});
test('une requête ordinaire ne peut pas imposer un ordre',()=>{
 const s=fixture(),forced=s.members.map(m=>({memberId:m.id,weight:1,ticket:m.id,group:1}));
 const orders=new Set(Array.from({length:4},()=>JSON.stringify(turns(applyAction(s,'m0','draw',{tickets:forced,proof:{id:'x'}},now).cycles[0]).map(t=>t.memberId))));
 assert.ok(orders.size>1);
});
test('un changement de part ou de groupe change l’empreinte de la liste',async()=>{
 const s=fixture(),before=await listHash(drawList(s,s.cycles[0]));
 s.members[3].groups=[9];assert.notEqual(await listHash(drawList(s,s.cycles[0])),before);
 s.members[3].groups=[];assert.throws(()=>drawList(s,s.cycles[0]),/Catégorie/);assert.ok(drawList(s,s.cycles[0],true));
});
test('tous les écrans calculent le même rang à la même heure',()=>{
 const at='2026-07-04T21:00:00Z',t0=Date.parse(at);
 assert.deepEqual([-1,0,REVEAL_STEP-1,REVEAL_STEP,REVEAL_STEP*99].map(d=>revealed(5,at,t0+d)),[0,1,1,2,5]);
 assert.equal(cleanValue('  man\u0000gue\n '),'mangue');assert.equal(cleanValue('x'.repeat(99)).length,40);
});
