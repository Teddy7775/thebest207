import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,applyAction,visibleState} from '../lib/domain.ts';
import {signedMember} from '../lib/admissions.ts';
import {movedOffices,retireOffices} from '../lib/managers.ts';

const now='2027-01-16T22:00:00Z',mail=id=>({userId:'mail:'+id+'@example.test'});
function base(){
 const s=emptyState();
 s.members=[['p','president'],['f','financial_secretary'],['d','investment_director'],['a','member'],['b','member'],['c','member']].map(([id,role],i)=>({id,name:'Nom '+id,role,email:id+'@example.test',memberCode:'TB237-0000'+(i+1),shares:1,groups:[1],active:true,completedCycles:2,joined:'2024-01-01',docs:true,consent:false,accessVerified:id==='p'?undefined:true,userId:id==='p'?'login-p':undefined}));
 return s;
}
const act=(s,id,action,p={})=>applyAction(s,id,action,p,now);
const team=(president,financial_secretary,investment_director,added=[])=>({holders:{president,financial_secretary,investment_director},added,reference:'Vote AGE du 16 janvier',confirm:true});
const roles=s=>Object.fromEntries(s.members.map(m=>[m.id,m.role]));
const answer=(s,id,approve=true)=>act(s,id,'decideManagers',{id:s.renewal.id,approve,confirm:true});

test('renouvellement : proposé par un responsable, confirmé par un autre, effectif d’un seul coup',()=>{
 let s=act(base(),'p','proposeManagers',team('a','b','c'));
 assert.equal(roles(s).p,'president');assert.equal(roles(s).a,'member');
 assert.throws(()=>answer(s,'p'),/autre gestionnaire/);assert.throws(()=>answer(s,'a'),/Réservé/);
 assert.throws(()=>act(s,'f','proposeManagers',team('f','a','b')),/attend déjà/);
 const before=s;s=answer(s,'f');
 assert.deepEqual(roles(s),{p:'member',f:'member',d:'member',a:'president',b:'financial_secretary',c:'investment_director'});
 assert.equal(s.renewal,undefined);assert.deepEqual([s.mandates[0].by,s.mandates[0].confirmedBy],['p','f']);
 assert.deepEqual(movedOffices(before,s).map(m=>m.id),['p','f','d','a','b','c']);
});
test('l’ancien bureau perd tout droit et garde son espace de membre',()=>{
 let s=base();s.entries=[{id:'e',memberId:'a',amount:100,kind:'gold',account:'gold'}];
 s=answer(act(s,'f','proposeManagers',team('a','b','c')),'d');
 for(const id of ['p','f','d']){
  assert.equal(signedMember(s,mail(id)).id,id);
  const view=visibleState(s,s.members.find(m=>m.id===id));
  assert.deepEqual(view.members.map(m=>m.id),[id]);assert.equal(view.entries.length,0);assert.equal(view.mandates,undefined);assert.equal(view.audit.length,0);
  for(const action of ['proposeManagers','fine','addMember','secureAccount','message'])assert.throws(()=>act(s,id,action,team('p','f','d')));
 }
 assert.equal(visibleState(s,s.members.find(m=>m.id==='a')).entries.length,1);
});
test('un responsable peut rester ou changer de fonction ; seuls les droits changés demandent une nouvelle connexion',()=>{
 const before=act(base(),'p','proposeManagers',team('f','a','d')),s=answer(before,'d');
 assert.deepEqual(roles(s),{p:'member',f:'president',d:'investment_director',a:'financial_secretary',b:'member',c:'member'});
 assert.deepEqual(movedOffices(before,s).map(m=>m.id),['p','f','a']);
});
test('trois personnes différentes, actives, chacune avec son adresse vérifiée',()=>{
 const refuse=(change,t=team('a','b','c'))=>{const s=base();change(s);assert.throws(()=>act(s,'p','proposeManagers',t));};
 refuse(()=>{},team('a','a','c'));refuse(()=>{},team('p','f','d'));refuse(()=>{},team('a','b','x'));
 refuse(()=>{},{...team('a','b','c'),reference:'court'});refuse(()=>{},{...team('a','b','c'),confirm:false});
 refuse(s=>{s.members[3].accessVerified=false;});refuse(s=>{s.members[3].accessSuspended=true;});refuse(s=>{s.members[3].active=false;});refuse(s=>{s.members[3].email=s.members[4].email;});
 const s=act(base(),'p','proposeManagers',team('a','b','c'));s.members[3].accessSuspended=true;assert.throws(()=>answer(s,'f'),/e-mail vérifiée/);
});
test('une proposition se refuse ou se retire, et le bureau reste en place',()=>{
 for(const id of ['p','d']){const s=answer(act(base(),'p','proposeManagers',team('a','b','c')),id,false);assert.equal(s.renewal,undefined);assert.equal(s.mandates,undefined);assert.equal(roles(s).p,'president');}
});
test('premier bureau : la présidence seule nomme, puis il faut toujours deux personnes',()=>{
 let s=base();s.members[1].role='member';s.members[2].role='member';
 s=act(s,'p','proposeManagers',team('p','f','d'));
 assert.equal(roles(s).d,'investment_director');assert.equal(s.mandates[0].confirmedBy,undefined);
 s=act(s,'p','proposeManagers',team('p','a','b'));assert.ok(s.renewal);assert.equal(roles(s).a,'member');
});
test('aucun autre chemin ne donne une fonction',()=>{
 const s=base();
 for(const role of ['president','financial_secretary','treasurer'])assert.throws(()=>act(s,'p','updateMember',{id:'a',role,confirm:true,reason:'Nomination directe'}),/confirmée à deux/);
 for(const action of ['requestAdminAccess','decideAdminAccess'])assert.throws(()=>act(s,'a',action,{role:'treasurer',reason:'Mandat'}),/inconnue/);
 assert.equal(act(s,'p','updateMember',{id:'a',docs:true}).members[3].role,'member');
});
test('les anciennes fonctions enregistrées ne donnent plus aucun droit',()=>{
 const s=base();['treasurer','secretary','censor'].forEach((r,i)=>s.members[3+i].role=r);s.adminAccessRequests=[{id:'r',memberId:'a',role:'treasurer',status:'pending'}];
 retireOffices(s);
 assert.deepEqual(['a','b','c'].map(id=>roles(s)[id]),['member','member','member']);assert.equal(s.adminAccessRequests,undefined);assert.equal(roles(s).d,'investment_director');
});
test('aucun gestionnaire n’est au-dessus du constat de défaut : les deux autres signent',()=>{
 for(const [who,first,second,third] of [['d','p','f','d'],['f','d','p','f'],['p','f','d','p']]){
  let s=base();s.loans=[{id:'l',memberId:who,principal:100000,interest:0,paid:0,status:'active',due:'2026-12-01',weights:[]}];
  s=act(s,first,'declareDefault',{memberId:who,kind:'loan',loanId:'l',reference:'Relances faites, décision du bureau'});
  const id=s.defaults[0].id;assert.throws(()=>act(s,third,'decideDefault',{id,approve:true,confirm:true}));
  assert.equal(act(s,second,'decideDefault',{id,approve:true,confirm:true}).defaults[0].status,'confirmed');
 }
});
test('une sortie pour un signataire est préparée par lui-même, puis approuvée par l’autre',()=>{
 const s=base();s.cycles=[{id:'c',name:'C',start:'2027-01-02',end:'2027-12-31',status:'active',amount:100000,sessions:[]}];s.entries=[{id:'e',amount:500000,kind:'operating',account:'association'}];
 const p={kind:'expense',amount:1000,memo:'Remboursement de frais'};
 assert.throws(()=>act(s,'f','proposeExpense',{...p,memberId:'p'}),/prépare sa propre demande/);
 const next=act(s,'p','proposeExpense',{...p,memberId:'p'}),id=next.proposals[0].id;
 assert.throws(()=>act(next,'p','approveExpense',{id}),/indépendante/);
 assert.equal(act(next,'f','approveExpense',{id}).proposals[0].status,'approved');
});

const withManager=()=>answer(act(base(),'p','proposeManagers',team('p','f','d',['a'])),'f');
test('un ou deux gestionnaires s’ajoutent, avec la même double confirmation',()=>{
 const before=act(base(),'p','proposeManagers',team('p','f','d',['a','b']));assert.equal(roles(before).a,'member');
 let s=answer(before,'d');
 assert.deepEqual(roles(s),{p:'president',f:'financial_secretary',d:'investment_director',a:'manager',b:'manager',c:'member'});
 assert.deepEqual(movedOffices(before,s).map(m=>m.id),['a','b']);assert.deepEqual(s.mandates[0].added,['a','b']);
 for(const bad of [['a','b','c'],['a','a'],['p'],['x']])assert.throws(()=>act(base(),'p','proposeManagers',team('p','f','d',bad)));
 s=answer(act(s,'f','proposeManagers',team('p','f','d',['b'])),'p');assert.equal(roles(s).a,'member');assert.equal(roles(s).b,'manager');
});
test('un gestionnaire ajouté voit et corrige les données, sans contacts ni correspondance',()=>{
 let s=withManager();s.cycles=[{id:'c',name:'C',start:'2027-01-02',end:'2027-12-31',status:'active',amount:100000,participants:['b'].map(memberId=>({memberId,shares:1,groups:[1]})),sessions:[]}];
 s.dossiers=[{id:'x',subject:'Confidentiel',createdBy:'p',createdAt:now,messages:[]}];
 s=act(s,'a','receipt',{memberId:'b',kind:'savings',amount:5000});const id=s.entries[0].id;
 s=act(s,'a','reverse',{id,reason:'Erreur de saisie'});assert.equal(s.entries.reduce((n,e)=>n+e.amount,0),0);
 s=act(s,'a','fine',{memberId:'b',reason:'noise'});assert.equal(s.fines.length,1);
 const view=visibleState(s,s.members.find(m=>m.id==='a'));
 assert.equal(view.members.length,6);assert.equal(view.entries.length,2);assert.equal(view.dossiers.length,0);assert.equal(view.members.find(m=>m.id==='b').email,'');
 assert.equal(visibleState(s,s.members.find(m=>m.id==='d')).members.find(m=>m.id==='b').managerReady,true);
});
test('un gestionnaire ajouté prépare une sortie, mais ne signe rien et ne change aucun accès',()=>{
 let s=withManager();s.cycles=[{id:'c',name:'C',start:'2027-01-02',end:'2027-12-31',status:'active',amount:100000,sessions:[]}];s.entries=[{id:'e',amount:500000,kind:'operating',account:'association'}];
 const p={kind:'expense',amount:1000,memo:'Salle de réunion'};
 s=act(s,'f','proposeExpense',p);const other=s.proposals[0].id;
 s=act(s,'a','proposeExpense',p);const mine=s.proposals[1].id;
 assert.throws(()=>act(s,'a','approveExpense',{id:other}));assert.throws(()=>act(s,'a','reject',{id:other,reason:'Non'}),/propres demandes/);
 assert.equal(act(s,'a','reject',{id:mine,reason:'Erreur'}).proposals[1].status,'rejected');
 assert.equal(act(s,'p','approveExpense',{id:mine}).proposals[1].status,'approved');
 s.loans=[{id:'l',memberId:'b',principal:100000,interest:0,paid:0,status:'pending',due:'2027-04-01',createdBy:'p',weights:[]}];
 for(const [action,q] of [['approveLoan',{id:'l',amount:100000,present:true}],['proposeManagers',team('a','f','d')],['decideManagers',{id:'x',approve:true,confirm:true}],['secureAccount',{id:'b',operation:'verify',email:'b@example.test',reason:'Vérifié en personne',confirm:true}],['draw',{}],['swap',{}],['closeSession',{id:'x'}],['settleGoldPeriod',{confirm:true}],['setCreditPolicy',{}],['openDossier',{subject:'x',text:'x'}],['declareDefault',{memberId:'b',kind:'loan',loanId:'l',reference:'Relances faites'}],['updateMember',{id:'b'}],['acceptRules',{confirm:true}],['waiveFine',{}],['setLoanFunding',{}],['reactivateMember',{id:'b',reason:'x'}],['closeCycle',{}]])
  assert.throws(()=>act(s,'a',action,q),e=>e.status===403,action);
});
