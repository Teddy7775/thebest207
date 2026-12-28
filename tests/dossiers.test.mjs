import assert from 'node:assert/strict';
import {test} from 'node:test';
import {emptyState,applyAction,visibleState} from '../lib/domain.ts';
import {attachFiles,fileType,safeName} from '../lib/dossiers.ts';
import {emptyFilter,filterJournal,journalCheck,journalRows,journalTotals,toCsv} from '../lib/journal.ts';

const now='2026-07-06T21:00:00Z';
const act=(s,id,a,p,at=now)=>applyAction(s,id,a,p,at);
const refuses=(fn,pattern)=>assert.throws(fn,e=>pattern.test(e.message)||assert.fail(e.message));
function fixture(){
 const s=emptyState();
 s.members=[['p','president'],['t','treasurer'],['f','financial_secretary'],['d','investment_director'],['s','secretary'],['u','auditor'],['c','censor'],['a','member']].map(([id,role])=>({id,name:'Nom '+id,email:id+'@example.com',role,shares:1,groups:[1],active:true,completedCycles:2,joined:'2024-01-01',docs:true,consent:false}));
 return s;
}
const opened=(p={})=>act(fixture(),'d','openDossier',{subject:'Projet immobilier',text:'Premier message',...p});
const files=(s,id)=>visibleState(s,s.members.find(m=>m.id===id)).dossiers.length;

test('un dossier est lisible par le bureau, jamais par un membre ni par la personne concernée',()=>{
 const s=opened();
 assert.deepEqual(['p','t','f','d','s','u','c','a'].map(id=>files(s,id)),[1,1,1,1,1,1,0,0]);
 assert.deepEqual(['p','t'].map(id=>files(opened({memberId:'t'}),id)),[1,0]);
 refuses(()=>act(opened({memberId:'t'}),'t','postDossier',{id:opened().dossiers[0].id,text:'x'}),/introuvable/);
 refuses(()=>act(s,'u','postDossier',{id:s.dossiers[0].id,text:'x'}),/introuvable/);
 for(const id of ['a','c','u'])refuses(()=>act(fixture(),id,'openDossier',{subject:'x',text:'x'}),/réservé/);
});
test('une décision est adoptée par le gestionnaire des fonds et un responsable financier',()=>{
 let s=opened();const id=s.dossiers[0].id;
 s=act(s,'t','postDossier',{id,text:'Réserver 10 000 $',decision:true});
 const messageId=s.dossiers[0].messages[1].id,yes={id,messageId,approve:true,confirm:true};
 for(const who of ['t','p','f','s'])refuses(()=>act(s,who,'decideDossier',yes),/deux personnes/);
 refuses(()=>act(s,'p','closeDossier',{id,closed:true}),/attend encore/);
 s=act(s,'d','decideDossier',yes);
 assert.deepEqual([s.dossiers[0].messages[1].decision.status,s.dossiers[0].messages[1].decision.by],['adopted','d']);
 refuses(()=>act(s,'d','decideDossier',{...yes,approve:false}),/en attente/);
 refuses(()=>act(s,'s','postDossier',{id,text:'x',decision:true}),/responsable financier/);
 s=act(s,'p','closeDossier',{id,closed:true});
 refuses(()=>act(s,'d','postDossier',{id,text:'x'}),/classé/);
});
test('ni le texte ni l’objet d’un dossier ne fuitent dans le journal de contrôle ou les avis',()=>{
 let s=opened({subject:'Secret alpha',text:'Contenu bravo'});
 s=act(s,'t','postDossier',{id:s.dossiers[0].id,text:'Réponse charlie'});
 assert.doesNotMatch(JSON.stringify([s.audit,s.notices]),/alpha|bravo|charlie/);
});
test('les pièces viennent du serveur et leur format est vérifié sur le contenu',()=>{
 const s=opened({files:[{id:'faux',name:'x.pdf'}]});
 assert.deepEqual(s.dossiers[0].messages[0].files,[]);
 attachFiles(s,'d',now,[{id:'1',name:'pv.pdf',type:'application/pdf',size:4,sha256:'x'}]);
 assert.equal(s.dossiers[0].messages[0].files.length,1);
 const b=(...v)=>new Uint8Array(v);
 assert.equal(fileType('pv.pdf',b(0x25,0x50,0x44,0x46)),'application/pdf');
 assert.equal(fileType('pv.pdf',new TextEncoder().encode('<script>')),undefined);
 assert.equal(fileType('archive.zip',b(0x50,0x4b,3,4)),undefined);
 assert.match(fileType('pv.docx',b(0x50,0x4b,3,4)),/wordprocessingml/);
 assert.equal(safeName('../../a"b\n.pdf'),'.._.._a_b_.pdf');
});
test('le journal se filtre par cycle, séance, membre et texte, sans compter le classeur',()=>{
 const s=fixture(),e=(id,cycleId,amount,extra={})=>({id,at:now,date:'2026-07-04',cycleId,kind:'contribution',account:'tontine',amount,memo:'Reçu '+id,actor:'t',...extra});
 s.members[7].name='Élodie';
 s.cycles=[{id:'c1',name:'Un',sessions:[]},{id:'c2',name:'Deux',sessions:[],sheetReference:{through:'2026-07-04',rows:[e('w','c2',500,{relatedId:'source-import:w'})]}}];
 s.entries=[e('1','c1',100,{sessionId:'x',memberId:'a'}),e('2','c2',-40,{sessionId:'y',obligationSessionId:'x'}),e('3','c2',70,{account:'membership_paid'})];
 const rows=journalRows(s),ids=f=>filterJournal(s,rows,{...emptyFilter,...f}).map(r=>r.id).sort();
 assert.deepEqual(ids({}),['1','2','w']);
 assert.deepEqual(ids({cycleId:'c2'}),['2','w']);assert.deepEqual(ids({sessionId:'x'}),['1','2']);
 assert.deepEqual(ids({memberId:'a'}),['1']);assert.deepEqual(ids({query:'elodie'}),['1']);
 assert.deepEqual(journalTotals(rows),{count:2,workbook:1,credit:100,debit:40,net:60});
 assert.match(toCsv([['=1+1','a"b',-5]]),/"'=1\+1","a""b","-5"/);
});
test('le contrôle signale tout cycle dont la copie en base diffère',()=>{
 const s=fixture();s.cycles=[{id:'c1',name:'Un',sessions:[]}];
 s.entries=[{id:'1',cycleId:'c1',amount:100},{id:'2',cycleId:'c1',amount:-30}];
 assert.equal(journalCheck(s,[{cycle:'c1',count:2,cents:70}])[0].ok,true);
 assert.equal(journalCheck(s,[{cycle:'c1',count:2,cents:71}])[0].ok,false);
 assert.equal(journalCheck(s,[])[0].ok,false);
 assert.equal(journalCheck(s,[{cycle:'c1',count:2,cents:70},{cycle:'perdu',count:1,cents:5}])[1].ok,false);
});
