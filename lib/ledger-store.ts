import {check,type State} from './domain.ts';

// Keep the compatible snapshot during parallel running. Only append to the
// relational journal. Any change to an already written row requires a reversal.
// Returns groups of serialized entries still to be written, in journal order.
export function ledgerBatches(s:State,previous:string[]){
 const lines=s.entries.map(e=>JSON.stringify(e));
 check(previous.length<=lines.length&&previous.every((line,i)=>lines[i]===line),'Historique modifié. Rapprochement requis.','Journal history changed. Reconciliation required.',409);
 const ids=new Set<string>(),groups:string[][]=[];
 let group:string[]=[],bytes=0;
 for(let i=0;i<lines.length;i++){
  const e=s.entries[i];
  check(e.id&&!ids.has(e.id)&&Number.isSafeInteger(e.amount)&&e.account&&e.kind&&e.cycleId&&e.date,'Écriture invalide ou en double.','Invalid or duplicate journal entry.');
  ids.add(e.id);
  if(i<previous.length)continue;
  const n=new TextEncoder().encode(lines[i]).length;
  if(bytes+n>90000&&group.length){groups.push(group);group=[];bytes=0;}
  group.push(lines[i]);bytes+=n+1;
 }
 if(group.length)groups.push(group);
 return groups;
}
// Column order of the ledger_entries INSERT in store.ts.
export function ledgerRow(line:string,revision:number){
 const e=JSON.parse(line);
 return [e.id,e.cycleId,e.obligationSessionId??e.sessionId??null,e.memberId??null,e.kind,e.account,e.amount,e.date,revision,e.relatedId??null,line];
}
