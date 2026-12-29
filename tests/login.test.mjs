import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyAction,emptyState} from '../lib/domain.ts';
import {signedMember,submitAdmission} from '../lib/admissions.ts';
import {cleanEmail,codeMessage,digest,mailUserId,newCode} from '../lib/login.ts';

const u=email=>({userId:mailUserId(email),email});
function base(){
 const s=emptyState();
 s.members=[['p','president'],['s','financial_secretary'],['t','investment_director'],['a','member'],['b','member']].map(([id,role],i)=>({id,name:'Nom '+id,role,email:id+'@example.test',memberCode:'TB237-0000'+(i+1),active:true,shares:1,groups:[1],accessVerified:id==='p'?undefined:true,userId:id==='p'?'login-p':undefined}));
 return s;
}
const verify=(s,actor,id,email)=>applyAction(s,actor,'secureAccount',{operation:'verify',id,email,reason:'Appel au numéro connu',confirm:true});

test('l’adresse vérifiée par le bureau ouvre le bon dossier, et rien d’autre',()=>{
 const s=base();
 assert.equal(signedMember(s,u('a@example.test')).id,'a');assert.equal(signedMember(s,u('p@example.test')).id,'p');
 assert.equal(signedMember(s,u('inconnu@example.test')),undefined);assert.equal(signedMember(s,u('')),undefined);
 for(const patch of [{accessVerified:false},{accessVerified:undefined},{accessSuspended:true},{active:false}]){
  const x=base();Object.assign(x.members[3],patch);assert.equal(signedMember(x,u('a@example.test')),undefined);
 }
 const twice=base();twice.members[4].email='A@example.test';assert.equal(signedMember(twice,u('a@example.test')),undefined);
 const imported=base();imported.members[0].accessVerified=false;assert.equal(signedMember(imported,u('p@example.test')),undefined);
});
test('un identifiant de l’hébergeur ne passe pas pour une adresse, ni l’inverse',()=>{
 const s=base();s.members[3].userId='login-a';
 assert.equal(signedMember(s,{userId:'a@example.test'}),undefined);
 assert.equal(signedMember(s,{userId:'login-a'}).id,'a');assert.equal(signedMember(s,u('login-a')),undefined);
});
test('remplacer une adresse vérifiée : présidence seule, bureau prévenu, ancienne adresse fermée',()=>{
 const s=base();
 assert.throws(()=>verify(s,'s','a','pirate@example.test'),/présidence/);assert.throws(()=>verify(s,'t','a','x@example.test'));
 const next=verify(s,'p','t','nouveau@example.test');
 assert.equal(signedMember(next,u('t@example.test')),undefined);assert.equal(signedMember(next,u('nouveau@example.test')).id,'t');
 const notice=next.notices.at(-1);assert.deepEqual(notice.to,['p','s']);assert.doesNotMatch(JSON.stringify(notice),/@example/);
 assert.equal(verify(s,'s','a','a@example.test').notices.length,s.notices.length);
});
test('le secrétariat vérifie une première adresse et la demande en attente est réglée',()=>{
 let s=base();Object.assign(s.members[3],{email:'',accessVerified:false});
 s=submitAdmission(s,u('alice@example.test'),{name:'Alice',mode:'existing',existingCode:'TB237-00004',phone:'2025550100',accept:true});
 assert.equal(signedMember(s,u('alice@example.test')),undefined);
 s=verify(s,'s','a','alice@example.test');
 assert.equal(signedMember(s,u('alice@example.test')).id,'a');assert.equal(s.admissions[0].status,'approved');
 assert.throws(()=>submitAdmission(s,u('alice@example.test'),{name:'Alice',phone:'2025550100',accept:true}),/déjà rattaché/);
});
test('codes : six chiffres, répartis également, message sans ambiguïté',async()=>{
 const first=Array(10).fill(0);
 for(let i=0;i<20000;i++){const c=newCode();assert.match(c,/^\d{6}$/);first[c[0]]++;}
 for(const n of first)assert.ok(Math.abs(n-2000)<260,String(first));
 assert.notEqual(await digest('a','123456'),await digest('b','123456'));assert.notEqual(await digest('a','b'),await digest('ab',''));
 assert.match(codeMessage('012345','fr').subject,/012345/);assert.match(codeMessage('012345','en').text,/012345/);
});
test('adresses : normalisées, injections refusées',()=>{
 assert.equal(cleanEmail('  Alice@Example.TEST '),'alice@example.test');
 for(const bad of ['','a','a@b','a@b.c,d@e.f','a b@c.d','<a@b.c>','a@b.c\nBcc: x@y.z','x'.repeat(250)+'@b.fr'])assert.throws(()=>cleanEmail(bad));
});
