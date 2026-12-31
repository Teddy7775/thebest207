// Needs a disposable MySQL/MariaDB database: TEST_DB_NAME, TEST_DB_USER, TEST_DB_PASSWORD, TEST_DB_PORT.
// Its tables are emptied, so the name must end in _test.
import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {openStore,commitState,first,run} from '../lib/store.ts';
import {requestCode,verifyCode,sessionUser,endSession,normalizeEmail,MAX_ATTEMPTS,EMAIL_HOURLY,TOTAL_HOURLY,CODE_MINUTES,SESSION_DAYS} from '../lib/auth.ts';
import {encodeState,decodeState} from '../lib/codec.ts';
import {emptyState} from '../lib/domain.ts';
import {exampleArchive} from './example-archive.mjs';
import {incorporateCurrentCycle} from '../lib/sources/current-cycle.ts';
import {importSources} from '../lib/sources/import.ts';

const e=process.env,name=e.TEST_DB_NAME;
if(name&&!name.endsWith('_test'))throw Error('TEST_DB_NAME must end in _test');
const options={skip:name?false:'TEST_DB_NAME is not set'};
const secret='s'.repeat(40),now=Date.parse('2026-06-01T12:00:00Z'),email='member@example.test';
let db;
before(async()=>{if(name)db=await openStore({DB_HOST:e.TEST_DB_HOST,DB_PORT:e.TEST_DB_PORT,DB_NAME:name,DB_USER:e.TEST_DB_USER,DB_PASSWORD:e.TEST_DB_PASSWORD});});
after(async()=>{await db?.end();});
beforeEach(async()=>{if(db)for(const t of ['communities','archives','ledger_entries','users','login_codes','login_sessions'])await run(db,'DELETE FROM '+t);});

const entry=(id,amount=100,more={})=>({id,cycleId:'c',kind:'contribution',account:'tontine',amount,date:'2026-06-01',...more});
const state=(...entries)=>({...emptyState(),entries});
async function start(version=0){await run(db,'INSERT INTO communities(id,owner,state,version,updated_at) VALUES (?,?,?,?,?)',['x','o','{}',version,'now']);}
const save=async(version,s,archive)=>commitState(db,{id:'x',version,encoded:await encodeState(s),journal:s,archive});
const count=async t=>(await first(db,'SELECT COUNT(*) n FROM '+t)).n;
const version=async()=>(await first(db,'SELECT version FROM communities WHERE id=?',['x'])).version;

test('full import keeps order, signed cents and exact text, and is not written twice',options,async()=>{
 const a=exampleArchive(),s=incorporateCurrentCycle(importSources(emptyState(),a,'test'),a,'test');
 s.entries.push(entry('odd',-12345,{memo:`Séance d’été "l'an" \\ % ? 💰\n${'é'.repeat(500)}`,obligationSessionId:'o1',sessionId:'s1'}));
 await start();
 assert.equal(await save(0,s),true);
 assert.equal(await save(1,s),true);
 const [rows]=await db.query('SELECT * FROM ledger_entries ORDER BY seq');
 assert.deepEqual(rows.map(r=>r.data),s.entries.map(x=>JSON.stringify(x)));
 assert.equal(rows.reduce((n,r)=>n+r.cents,0),s.entries.reduce((n,x)=>n+x.amount,0));
 assert.equal(rows.at(-1).session,'o1');assert.ok(rows.every(r=>r.revision===1));
 const stored=await first(db,'SELECT state FROM communities WHERE id=?',['x']);
 assert.deepEqual(await decodeState(stored.state),JSON.parse(JSON.stringify(s)));
});
test('of ten simultaneous writers exactly one succeeds and nothing else is kept',options,async()=>{
 await start(3);
 const results=await Promise.all(Array.from({length:10},(_,i)=>save(3,state(entry('w'+i)))));
 assert.equal(results.filter(Boolean).length,1);
 assert.equal(await count('ledger_entries'),1);assert.equal(await version(),4);
 assert.equal(await save(3,state(entry('late'))),false);
 assert.equal(await count('ledger_entries'),1);
});
test('a failure in the middle of a save leaves journal, archive and state untouched',options,async()=>{
 await start();const s=state(entry('a')),archive={id:'c1',cycle:'Cycle',content:await encodeState(s)};
 assert.equal(await save(0,s,archive),true);
 await assert.rejects(save(1,state(entry('a'),entry('b')),archive));
 assert.equal(await count('ledger_entries'),1);assert.equal(await version(),1);
 await assert.rejects(save(1,state(entry('a',999))),/Historique/);
 await assert.rejects(save(1,state(entry('a'),entry('b',1,{kind:'k'.repeat(65)}))),/too long/i);
 assert.equal(await count('ledger_entries'),1);assert.equal(await version(),1);
 assert.deepEqual((await decodeState((await first(db,'SELECT content FROM archives')).content)).entries,s.entries);
});
test('a code opens one session for one stable account, and sign-out closes it',options,async()=>{
 const one=await requestCode(db,secret,email,now),a=await verifyCode(db,secret,one.challenge,one.code,now+1000);
 assert.ok(a);
 assert.equal(await verifyCode(db,secret,one.challenge,one.code,now+2000),null);
 const two=await requestCode(db,secret,email,now+3000),b=await verifyCode(db,secret,two.challenge,two.code,now+4000);
 assert.equal(a.userId,b.userId);assert.notEqual(a.token,b.token);
 assert.equal((await sessionUser(db,a.token,now+5000)).email,email);
 await endSession(db,a.token);
 assert.equal(await sessionUser(db,a.token,now+5000),null);
 assert.ok(await sessionUser(db,b.token,now+5000));
 assert.equal(await sessionUser(db,b.token,now+SESSION_DAYS*86400000+5000),null);
 const stored=JSON.stringify([(await db.query('SELECT * FROM login_sessions'))[0],(await db.query('SELECT * FROM login_codes'))[0]]);
 for(const value of [a.token,b.token,one.code,two.code])assert.equal(stored.includes(value),false);
});
test('wrong, expired, foreign and exhausted codes are refused, also in parallel',options,async()=>{
 const wrong=c=>String((Number(c)+1)%1e8).padStart(8,'0');
 const late=await requestCode(db,secret,email,now);
 assert.equal(await verifyCode(db,secret,late.challenge,late.code,now+CODE_MINUTES*60000+1),null);
 const mine=await requestCode(db,secret,email,now),other=await requestCode(db,secret,'other@example.test',now);
 if(mine.code!==other.code)assert.equal(await verifyCode(db,secret,other.challenge,mine.code,now),null);
 for(const bad of [undefined,'',{},'x'.repeat(64)])assert.equal(await verifyCode(db,secret,bad,mine.code,now),null);
 for(const bad of [undefined,'123','abcdefgh',12345678])assert.equal(await verifyCode(db,secret,mine.challenge,bad,now),null);
 await Promise.all(Array.from({length:20},()=>verifyCode(db,secret,mine.challenge,wrong(mine.code),now)));
 assert.equal((await first(db,'SELECT attempts FROM login_codes WHERE id=?',[mine.challenge])).attempts,MAX_ATTEMPTS);
 assert.equal(await verifyCode(db,secret,mine.challenge,mine.code,now),null);
 assert.equal(await count('login_sessions'),0);
 const race=await requestCode(db,secret,email,now);
 const opened=await Promise.all(Array.from({length:5},()=>verifyCode(db,secret,race.challenge,race.code,now)));
 assert.equal(opened.filter(Boolean).length,1);
});
test('requests are limited per address and overall, and recover after an hour',options,async()=>{
 const burst=await Promise.all(Array.from({length:30},()=>requestCode(db,secret,email,now)));
 assert.ok(burst.filter(Boolean).length<=EMAIL_HOURLY);
 while(await requestCode(db,secret,email,now));
 assert.equal(await count('login_codes'),EMAIL_HOURLY);
 assert.ok(await requestCode(db,secret,'other@example.test',now));
 await db.query('INSERT INTO login_codes(id,email,code_hash,created_at,expires_at) VALUES ?',[Array.from({length:TOTAL_HOURLY},(_,i)=>['f'+i,'f'+i+'@example.test','0',now,now])]);
 assert.equal(await requestCode(db,secret,'third@example.test',now),null);
 assert.ok(await requestCode(db,secret,email,now+3600001));
});
test('addresses are normalized and unsafe ones refused',()=>{
 assert.equal(normalizeEmail('  Member@Example.TEST '),email);
 for(const bad of [null,{},'a','a@b','a@b.c\nBcc: x@y.zz','a b@c.dd','"a"@b.cc','a@b.cc,d@e.ff','a'.repeat(65)+'@b.cc','é@b.cc'])assert.equal(normalizeEmail(bad),null);
});
