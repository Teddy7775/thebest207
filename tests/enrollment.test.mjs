import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyAction,emptyState,schedule} from '../lib/domain.ts';
import {suggestDates,emptyCategories,parseNames,placeNames,renumber,sameName} from '../lib/enrollment.ts';
import {calendarRows,drawReport,reportCycle,resultRows} from '../lib/draw-report.ts';

const now='2027-01-30T18:00:00Z',dates={start:'2027-01-30',end:'2027-12-18',ageDates:['2027-01-30','2027-05-15','2027-08-21']};
function base(){
 const s=emptyState();
 s.members=[['p','president','Paul Exemple'],['s','secretary','Sara Exemple'],['m','member','Marthe Élise Exemple']].map(([id,role,name],i)=>({id,name,role,email:id+'@example.test',memberCode:'TB237-0000'+(i+1),shares:1,groups:[1],active:true,completedCycles:1,joined:'2024-01-01',docs:true,consent:false}));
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
 let k=0;const key=()=>'n'+(++k),row=(name,selected,shares,groups)=>({memberId:name,selected,shares,groups,name,code:''});
 const rows=[row('Awa',true,'1',[0]),row('Ben',false,'2',[1,1]),row('Cleo',true,'1.5',[1,2]),row('Dan',true,'2',[1,0])];
 const a=placeNames(rows,parseNames('Awa\nBen\nCleo\nDan\nEve\nEve\nFay'),3,'place',['Fay'],key);
 assert.deepEqual(a.rows.map(r=>[r.name,r.shares,r.groups]),[['Awa','1',[3]],['Ben','1',[3]],['Cleo','1.5',[1,2]],['Dan','2',[1,3]],['Eve','1',[3]]]);
 assert.deepEqual(a.created,['Eve']);assert.deepEqual(a.skipped.map(v=>v.name+':'+v.reason),['Cleo:several','Eve:already','Fay:inactive']);
 const b=placeNames(a.rows,parseNames('Cleo'),3,'extra',[],key).rows[2];
 assert.deepEqual([b.shares,b.groups],['2.5',[1,3,2]]);
 assert.deepEqual(renumber([b],g=>g===1?0:g-1)[0].groups,[0,2,1]);assert.equal(emptyCategories().length,9);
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
