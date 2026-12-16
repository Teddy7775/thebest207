import {activeCycle,type State} from './domain.ts';
import type {SourceArchive} from './sources/model.ts';
import {correctedRecords} from './sources/corrections.ts';

export type MarketReference={id:string;source:string;sheet:string;goldDate:string|null;creditDate:string|null;gold:number|null;savings:number|null;principal:number|null;paid:number|null;due:number|null};
const value=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)?n:null;
// Source statements can contain collective totals, estimated interest and future dates.
// They are only reference data and do not create loans or overwrite the ledger.
export function marketReferences(s:State,archive:SourceArchive,id?:string):MarketReference[]{
 const source=activeCycle(s)?.takeover?.source||s.cycles.filter(c=>c.takeover).at(-1)?.takeover?.source;
 if(!source)return [];
 const rows=correctedRecords(archive.records.filter(r=>r.source===source&&r.memberKey&&['gold_statement','credit_statement'].includes(r.category)),s.sourceCorrections);
 const last=rows.filter(r=>r.category==='credit_statement'&&r.date).sort((a,b)=>b.date!.localeCompare(a.date!))[0];
 return s.members.filter(m=>m.sourceKey&&(!id||m.id===id)).flatMap(m=>{
  const statement=rows.find(r=>r.memberKey===m.sourceKey&&r.category==='gold_statement');
  const loan=rows.find(r=>r.memberKey===m.sourceKey&&r.category==='credit_statement'&&r.sheet===last?.sheet);
  if(!statement&&!loan)return [];
  const principal=value(loan?.values.principal),paid=value(loan?.values.repaid);
  return [{id:m.id,source,sheet:last?.sheet||'GOLD',goldDate:statement?.values.dates?.at(-1)||null,creditDate:loan?.date||null,
   gold:value(statement?.values.closing),savings:value(loan?.values.savingsBalance),principal,paid,
   due:principal!==null&&paid!==null&&paid<=principal?principal-paid:null}];
 });
}
