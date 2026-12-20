import {check,type State} from './domain.ts';

// Keep the compatible snapshot during parallel running. Only append to the
// relational journal. Any change to an already written row requires a reversal.
export function ledgerBatches(s:State,previous:string[]){
 const lines=s.entries.map(e=>JSON.stringify(e));
 check(previous.length<=lines.length&&previous.every((line,i)=>lines[i]===line),'Historique modifié. Rapprochement requis.','Journal history changed. Reconciliation required.',409);
 const ids=new Set<string>(),chunks:string[]=[];
 let group:string[]=[],bytes=0;
 for(let i=0;i<lines.length;i++){
  const e=s.entries[i];
  check(e.id&&!ids.has(e.id)&&Number.isSafeInteger(e.amount)&&e.account&&e.kind&&e.cycleId&&e.date,'Écriture invalide ou en double.','Invalid or duplicate journal entry.');
  ids.add(e.id);
  if(i<previous.length)continue;
  const n=new TextEncoder().encode(lines[i]).length;
  if(bytes+n>90000&&group.length){chunks.push('['+group.join(',')+']');group=[];bytes=0;}
  group.push(lines[i]);bytes+=n+1;
 }
 if(group.length)chunks.push('['+group.join(',')+']');
 return chunks;
}
export const appendSql=`INSERT INTO ledger_entries(id,cycle,session,member,kind,account,cents,day,revision,source,data)
 SELECT json_extract(value,'$.id'),json_extract(value,'$.cycleId'),
 coalesce(json_extract(value,'$.obligationSessionId'),json_extract(value,'$.sessionId')),
 json_extract(value,'$.memberId'),json_extract(value,'$.kind'),json_extract(value,'$.account'),
 json_extract(value,'$.amount'),json_extract(value,'$.date'),?,json_extract(value,'$.relatedId'),value
 FROM json_each(?) WHERE EXISTS(SELECT 1 FROM communities WHERE id=? AND version=?) ORDER BY key`;
