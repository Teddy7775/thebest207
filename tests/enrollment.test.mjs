import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyAction,emptyState,schedule,visibleState} from '../lib/domain.ts';
import {article28,article28Categories,deviations,followsArticle28,refile,standingFor,suggestDates,parseNames,placeNames,renumber,sameName} from '../lib/enrollment.ts';
import {calendarRows,drawReport,reportCycle,resultRows} from '../lib/draw-report.ts';

const now='2027-01-30T18:00:00Z',dates={start:'2027-01-30',end:'2027-12-18',ageDates:['2027-01-30','2027-05-15','2027-08-21']};
function base(){
 const s=emptyState();
 s.members=[['p','president','Paul Exemple'],['s','financial_secretary','Sara Exemple'],['m','member','Marthe Élise Exemple']].map(([id,role,name],i)=>({id,name,role,email:id+'@example.test',memberCode:'TB237-0000'+(i+1),shares:1,groups:[1],active:true,completedCycles:1,joined:'2024-01-01',docs:true,consent:false}));
 return s;
}
const categories=[{name:'Anciens',rule:'Article 28'},{name:'Seconds noms',rule:''},{name:'Nouveaux',rule:''}];
const plan=(extra={})=>({name:'Cycle 2027',...dates,amount:100000,categories,reference:'PV du 30 janvier',participants:[{memberId:'p',shares:1.5,groups:[1,2]},{memberId:'s',shares:1,groups:[1]},{memberId:'m',shares:.5,groups:[2]},{memberId:'n1',shares:1,groups:[3]}],newMembers:[{key:'n1',name:'Nadia Exemple',phone:'202 555 0100',email:''}],...extra});
function drawn(){
 let s=applyAction(base(),'s','saveCyclePlan',plan(),now);
 s=applyAction(s,'p','openCyclePlan',{planId:s.cyclePlan.id,confirm:true},now);s=applyAction(s,'p','acceptRules',{confirm:true},now);
 return applyAction(s,'s','draw',{},now);
}
test('coller une liste : numéros, téléphone et e-mail reconnus, lignes vides ignorées',()=>{
 assert.deepEqual(parseNames('1. Awa Exemple, 202 555 0100, AWA@example.com\n\n2\tBen Exemple\t2025550101.0\nCléo'),[
  {name:'Awa Exemple',phone:'202 555 0100',email:'awa@example.com'},{name:'Ben Exemple',phone:'2025550101',email:''},{name:'Cléo',phone:'',email:''}]);
});
test('la même personne est reconnue malgré la casse, les accents, l’ordre ou les espaces',()=>{
 for(const n of ['MARTHE ELISE EXEMPLE','MartheÉliseExemple','Exemple Marthe Élise'])assert.ok(sameName(n,'Marthe Élise Exemple'),n);
 assert.ok(!sameName('Marthe Exemple','Marthe Élise Exemple'));assert.ok(!sameName('','-'));
});
test('classer des noms : création, second nom, demi-nom en dernier, rien n’est doublé par erreur',()=>{
 let k=0;const key=()=>'n'+(++k),row=(name,selected,shares,groups)=>({memberId:name,selected,shares,groups,name,code:'',standing:{seniority:'',absent:false,failed:false}});
 const rows=[row('Awa',true,'1',[0]),row('Ben',false,'2',[1,1]),row('Cleo',true,'1.5',[1,2]),row('Dan',true,'2',[1,0])];
 const a=placeNames(rows,parseNames('Awa\nBen\nCleo\nDan\nEve\nEve\nFay'),3,'place',['Fay'],key);
 assert.deepEqual(a.rows.map(r=>[r.name,r.shares,r.groups]),[['Awa','1',[3]],['Ben','1',[3]],['Cleo','1.5',[1,2]],['Dan','2',[1,3]],['Eve','1',[3]]]);
 assert.deepEqual(a.created,['Eve']);assert.deepEqual(a.skipped.map(v=>v.name+':'+v.reason),['Cleo:several','Eve:already','Fay:inactive']);
 const b=placeNames(a.rows,parseNames('Cleo'),3,'extra',[],key).rows[2];
 assert.deepEqual([b.shares,b.groups],['2.5',[1,3,2]]);
 assert.deepEqual(renumber([b],g=>g===1?0:g-1)[0].groups,[0,2,1]);
});
test('une préparation incomplète s’enregistre mais ne s’ouvre pas',()=>{
 const p=plan();p.participants[1].groups=[0];
 const s=applyAction(base(),'s','saveCyclePlan',p,now);
 assert.throws(()=>applyAction(s,'p','openCyclePlan',{planId:s.cyclePlan.id,confirm:true},now),/catégorie.*Sara/);
 p.participants[1].groups=[4];assert.throws(()=>applyAction(base(),'s','saveCyclePlan',p,now),/catégories/);
 assert.throws(()=>applyAction(base(),'s','saveCyclePlan',plan({categories:[]}),now));
});
test('les nouveaux entrent au registre avec la préparation, sans doublon ni e-mail obligatoire',()=>{
 const s=applyAction(base(),'s','saveCyclePlan',plan(),now),nadia=s.members.at(-1);
 assert.deepEqual([nadia.name,nadia.memberCode,nadia.email,nadia.phone,nadia.role,nadia.accessVerified],['Nadia Exemple','TB237-00004','','202 555 0100','member',false]);
 assert.equal(s.cyclePlan.participants[3].memberId,nadia.id);
 assert.throws(()=>applyAction(s,'s','saveCyclePlan',plan({planId:s.cyclePlan.id}),now),/déjà ce nom/);
 for(const bad of [{name:'ELISE MARTHE EXEMPLE'},{name:'Zoé',email:'p@example.test'},{name:'Zoé',email:'faux'},{name:''}])
  assert.throws(()=>applyAction(base(),'s','saveCyclePlan',plan({newMembers:[{key:'n1',phone:'',email:'',...bad}]}),now));
 assert.throws(()=>applyAction(base(),'m','saveCyclePlan',plan(),now),/rôle/);
});
test('rapport : chaque nom dans sa catégorie, AGE sans tontine, 500 $ GOLD par membre, comptes équilibrés',()=>{
 const s=drawn(),r=drawReport(s,reportCycle(s));
 assert.deepEqual(r.categories.map(c=>[c.fr,c.names.length]),[['Catégorie 1 · Anciens',2],['Catégorie 2 · Seconds noms',2],['Catégorie 3 · Nouveaux',1]]);
 assert.equal(r.by,'Sara Exemple');assert.equal(r.members,4);assert.equal(r.shares,4);assert.equal(r.live,undefined);assert.equal(r.changed,false);
 assert.equal(r.calendar.length,23);const ages=r.calendar.filter(x=>x.type==='age');
 assert.deepEqual(ages.map(x=>[x.number,x.gold,x.names.length,x.expected]),[[1,200000,0,0],[2,200000,0,0],[3,200000,0,0]]);
 const rounds=r.calendar.filter(x=>x.type==='ordinary');
 assert.equal(rounds.length,20);assert.ok(rounds.every(x=>x.balance>=0));assert.equal(rounds.at(-1).balance,0);
 assert.equal(rounds.reduce((n,x)=>n+x.paid,0),4*20*100000);assert.equal(rounds.flatMap(x=>x.names).length,5);
 assert.doesNotMatch(JSON.stringify(r),/example\.test|555/);
 assert.equal(calendarRows(r,'fr').filter(x=>String(x[1]).startsWith('AGE')).length,3);assert.equal(resultRows(r,'en').length,6);
});
test('après une permutation, le rapport garde le résultat du jour et le calendrier suit l’ordre actuel',()=>{
 const s=drawn(),c=s.cycles[0],before=drawReport(s,c),x=c.sessions.filter(v=>v.beneficiaries.length);
 [x[0].beneficiaries,x[1].beneficiaries]=[x[1].beneficiaries,x[0].beneficiaries];
 const after=drawReport(s,c);assert.deepEqual(after.categories,before.categories);assert.equal(after.changed,true);assert.notDeepEqual(after.calendar,before.calendar);
});
test('calendrier proposé : une séance tous les 14 jours, chaque AGE à la place d’une tontine',()=>{
 for(const start of ['2027-01-30','2028-02-05']){
  const d=suggestDates(start),list=schedule(d.start,d.end,d.ageDates);
  assert.equal(list.length,23);assert.deepEqual(list.map((x,i)=>x.type==='age'?i:-1).filter(i=>i>=0),[0,8,15]);
  assert.ok(list.every((x,i)=>!i||Date.parse(x.date)-Date.parse(list[i-1].date)===14*86400000));assert.equal(list.at(-1).date,d.end);
 }
});
const is=(seniority,absent=false,failed=false)=>({seniority,absent,failed});
test('article 28 : chaque nom dans la bonne catégorie, et rien d’inventé quand l’article se tait',()=>{
 const files=(p)=>[1,2,3,4].map(n=>article28(p,n));
 assert.deepEqual(files(is('senior')),[1,4,7,0]);assert.deepEqual(files(is('senior',true)),[2,4,0,0]);
 assert.deepEqual(files(is('one')),[3,7,0,0]);assert.deepEqual(files(is('one',true)),[5,7,0,0]);
 assert.deepEqual(files(is('new')),[6,8,0,0]);assert.deepEqual(files(is('new',true)),[0,8,0,0]);
 for(const p of ['senior','one','new',''])assert.deepEqual(files(is(p,false,true)),[9,9,9,9]);
 assert.deepEqual(files(is('')),[0,0,0,0]);
 const c=article28Categories();assert.equal(c.length,9);assert.ok(followsArticle28(c)&&!followsArticle28(c.slice(1))&&!followsArticle28(undefined));
 assert.ok(c.every(v=>v.name.length<=60));
});
test('le reclassement garde les choix du bureau et signale les écarts',()=>{
 const row={memberId:'a',selected:true,shares:'2',groups:[6,0],name:'Awa',code:'',standing:is('senior')};
 assert.deepEqual(refile(row).groups,[6,4]);assert.deepEqual(refile(row,true).groups,[1,4]);
 assert.deepEqual(deviations([refile(row)]),[{name:'Awa',nth:1,group:6,expected:1}]);assert.deepEqual(deviations([refile(row,true),{...row,selected:false}]),[]);
});
test('ancienneté : un tour de plus à chaque cycle, inconnue pour un membre importé, deux échecs distincts comptés',()=>{
 const s=drawn(),c=s.cycles[0],r=c.sessions.filter(x=>x.type==='ordinary'),n=s.members.at(-1).id;
 assert.equal(standingFor(s,'p',c).seniority,'senior');assert.equal(standingFor(s,n,c).seniority,'one');
 c.standings={[n]:is('one'),p:is('new')};assert.equal(standingFor(s,n,c).seniority,'senior');assert.equal(standingFor(s,'p',c).seniority,'one');
 s.members[1].sourceKey='x';s.members[1].completedCycles=0;assert.equal(standingFor(s,'s',c).seniority,'');
 const fine=(sessionId,reason='failure_before',waived=false)=>s.fines.push({id:'f'+s.fines.length,memberId:'m',sessionId,reason,amount:5000,paid:0,due:'2027-03-01',doubled:false,waived});
 fine(r[0].id);fine(r[0].id,'failure_after');fine(r[1].id,'tontine_late');fine(r[2].id,'failure_before',true);assert.equal(standingFor(s,'m',c).failed,false);
 fine(r[3].id,'failure_after');assert.equal(standingFor(s,'m',c).failed,true);
});
test('ancienneté et échecs suivent le dossier du nouveau membre et restent cachés aux membres',()=>{
 let s=applyAction(base(),'s','saveCyclePlan',plan({standings:{n1:is('new'),p:is('senior',true),zz:is('one')}}),now);
 const id=s.members.at(-1).id;assert.deepEqual(s.cyclePlan.standings,{p:is('senior',true),[id]:is('new')});
 s=applyAction(s,'p','openCyclePlan',{planId:s.cyclePlan.id,confirm:true},now);assert.deepEqual(s.cycles[0].standings[id],is('new'));
 assert.equal(visibleState(s,s.members.find(m=>m.id==='m')).cycles[0].standings,undefined);
 assert.throws(()=>applyAction(base(),'s','saveCyclePlan',plan({standings:{p:is('roi')}}),now),/Ancienneté/);
});
