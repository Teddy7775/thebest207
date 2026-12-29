import type {Entry,State} from './domain.ts';

// Reading helpers for the transaction journal. Nothing here writes.
export type JournalRow=Entry&{workbook?:boolean};
export type JournalFilter={cycleId:string;sessionId:string;memberId:string;kind:string;account:string;query:string};
export const emptyFilter:JournalFilter={cycleId:'',sessionId:'',memberId:'',kind:'',account:'',query:''};
const plain=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const sessionOf=(e:Entry)=>e.obligationSessionId||e.sessionId;
// Rows taken from the workbook are evidence: listed and flagged, never counted.
export function journalRows(s:State):JournalRow[]{
 const imported=s.cycles.flatMap(c=>(c.sheetReference?.rows||[]).filter(r=>!s.entries.some(e=>e.relatedId===r.relatedId)).map(r=>({...r,workbook:true})));
 return [...s.entries.filter(e=>e.account!=='membership_paid'),...imported].sort((a,b)=>b.date.localeCompare(a.date)||b.at.localeCompare(a.at));
}
export function filterJournal(s:State,rows:JournalRow[],f:JournalFilter){
 const names=new Map(s.members.map(m=>[m.id,plain(m.name+' '+(m.memberCode||''))])),query=plain(f.query.trim());
 return rows.filter(e=>(!f.cycleId||e.cycleId===f.cycleId)&&(!f.sessionId||e.sessionId===f.sessionId||e.obligationSessionId===f.sessionId)&&(!f.memberId||e.memberId===f.memberId)
  &&(!f.kind||e.kind===f.kind)&&(!f.account||e.account===f.account)&&(!query||plain(e.memo+' '+e.date+' '+(e.amount/100).toFixed(2)).includes(query)||(names.get(e.memberId||'')||'').includes(query)));
}
export function journalTotals(rows:JournalRow[]){
 const own=rows.filter(e=>!e.workbook);
 return {count:own.length,workbook:rows.length-own.length,credit:own.reduce((n,e)=>e.amount>0?n+e.amount:n,0),debit:own.reduce((n,e)=>e.amount<0?n-e.amount:n,0),net:own.reduce((n,e)=>n+e.amount,0)};
}
const cell=(x:unknown)=>{let v=String(x??'');if(typeof x!=='number'&&/^[\s\u0000-\u001f]*[=+@\-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"';};
export const toCsv=(lines:unknown[][])=>'\uFEFF'+lines.map(r=>r.map(cell).join(',')).join('\r\n');

// Compare the relational journal with the working state, cycle by cycle.
export type JournalCount={cycle:string;count:number;cents:number};
export function journalCheck(s:State,stored:JournalCount[]){
 const kept=new Map(stored.map(v=>[v.cycle,v])),held=new Map<string,{count:number;cents:number}>();
 for(const e of s.entries){const v=held.get(e.cycleId)||{count:0,cents:0};held.set(e.cycleId,{count:v.count+1,cents:v.cents+e.amount});}
 return [...new Set([...s.cycles.map(c=>c.id),...held.keys(),...kept.keys()])].map(id=>{
  const a=held.get(id)||{count:0,cents:0},b=kept.get(id)||{count:0,cents:0};
  return {id,name:s.cycles.find(c=>c.id===id)?.name||id,count:b.count,expected:a.count,ok:a.count===b.count&&a.cents===b.cents};
 });
}
