import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {ledgerBatches,appendSql} from '../lib/ledger-store.ts';
import {exampleArchive} from './example-archive.mjs';
import {emptyState} from '../lib/domain.ts';
import {incorporateCurrentCycle} from '../lib/sources/current-cycle.ts';
import {importSources} from '../lib/sources/import.ts';
test('parallel ledger: full import, signed cents, stale writer, immutable history and reversal',()=>{
 const a=exampleArchive();
 const s=incorporateCurrentCycle(importSources(emptyState(),a,'test'),a,'test');
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE communities(id text,version integer); INSERT INTO communities VALUES('test',4)");
 db.exec(readFileSync('drizzle/0001_ledger_entries.sql','utf8'));
 const append=db.prepare(appendSql);
 for(const chunk of ledgerBatches(s,[])){
  assert.equal(append.run(4,chunk,'test',3).changes,0);
  append.run(5,chunk,'test',4);
 }
 const prior=db.prepare('SELECT data FROM ledger_entries ORDER BY rowid').all().map(r=>r.data);
 assert.equal(prior.length,s.entries.length);
 assert.deepEqual(ledgerBatches(JSON.parse(JSON.stringify(s)),prior),[]);
 const sql=db.prepare("SELECT sum(cents) total FROM ledger_entries WHERE account='tontine' AND kind IN ('contribution','payout')");
 assert.equal(sql.get().total,s.entries.filter(e=>e.account==='tontine'&&['contribution','payout'].includes(e.kind)).reduce((n,e)=>n+e.amount,0));
 s.entries.push({...s.entries[0],id:'reversal',amount:-s.entries[0].amount});
 assert.equal(ledgerBatches(s,prior).length,1);
 s.entries[0].amount++;
 assert.throws(()=>ledgerBatches(s,prior));
 db.close();
});
