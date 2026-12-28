import {allocate,check,type State,type Member} from './domain.ts';
import type {SourceArchive} from './sources/model.ts';
import {correctedRecords} from './sources/corrections.ts';

export const goldReaders=['president','treasurer','financial_secretary','investment_director','auditor'];
type Control={ref:string;message:string;memberId?:string;difference?:number};
export type GoldPeriod={id:string;date:string;factor:number|null;factorRef:string;factorFormula:string;marketSheet:string;pool:number|null;deployed:number|null;marketInterest:number|null;managementExpected:number|null;principal:number|null;interest:number|null;repaid:number|null;due:number|null;nextPrincipal:number|null;nextInterest:number|null;checks:Control[]};
export type GoldAllocation={id:string;accountId:string;periodId:string;opening:number;net:number;sourceNet:number;sourceInterest:number;interest:number;closing:number;factor:number|null;refs:string[];movementIds:string[];formula:string;issues:Control[]};
export type GoldMovement={id:string;accountId:string;periodId:string|null;date:string|null;kind:string;amount:number;refs:string[];corrected:boolean};
export type GoldAccount={id:string;memberId:string;memberCode:string;name:string;opening:number;sourceClosing:number;recalculatedClosing:number;net:number;interest:number;ref:string;issues:Control[]};
export type GoldRepayment={id:string;accountId:string;periodId:string;ref:string;principal:number;interest:number;total:number;repaid:number;remaining:number};
export type GoldBook={id:string;asOf:string;accounts:GoldAccount[];periods:GoldPeriod[];allocations:GoldAllocation[];movements:GoldMovement[];repayments:GoldRepayment[];checks:Control[];totals:{opening:number;sourceClosing:number;recalculatedClosing:number;net:number;interest:number}|null};
export function goldLiveDelta(s:State,bookId:string,asOf:string,memberId:string){
 const cycleIds=new Set(s.cycles.filter(c=>c.takeover?.source===bookId||c.id===bookId||c.id==='source-cycle-'+bookId).map(c=>c.id));
 return s.entries.filter(e=>cycleIds.has(e.cycleId)&&e.memberId===memberId&&e.date>asOf&&!e.relatedId?.startsWith('source-import:')&&['gold','gold_withdrawal','gold_seizure','dividend'].includes(e.kind)).reduce((n,e)=>n+e.amount,0);
}
const cents=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?Math.round(v*100):0;
// Normalized read model. Source snapshots are evidence, never spendable cash entries.
export function goldBooks(archive:SourceArchive,s:State,actor:Member):GoldBook[]{
 const bureau=goldReaders.includes(actor.role);check(bureau||actor.role==='member','Accès GOLD non autorisé.','GOLD access denied.',403);
 const records=correctedRecords(archive.records,s.sourceCorrections);
 const result=archive.books.filter(b=>b.sheets.some(x=>x.name==='Gold')).map(book=>{
  const sheet=book.sheets.find(x=>x.name==='Gold')!,cells=new Map(sheet.cells.map(c=>[c.ref,c])),value=(ref:string)=>cells.get(ref)?.effective,formula=(ref:string)=>String(cells.get(ref)?.value??''),checks:Control[]=[];
  const statements=records.filter(r=>r.source===book.id&&r.category==='gold_statement');
  const periods:GoldPeriod[]=['E','G','I'].map((col,i)=>{
   const marketSheet=book.id==='2026-2027'?['G1','G2','G3'][i]:['GR16AUG2025','GR22NOV2025','GR14MARS2026'][i],market=book.sheets.find(x=>x.name===marketSheet),mc=new Map(market?.cells.map(c=>[c.ref,c])||[]),num=(r:string)=>typeof mc.get(r)?.effective==='number'?cents(mc.get(r)!.effective):null;
   const factor=typeof value(col+'4')==='number'?value(col+'4') as number:null;
   const p:GoldPeriod={id:book.id+'-G'+(i+1),date:statements[0]?.values.dates?.[i]||'',factor,factorRef:'Gold!'+col+'4',factorFormula:formula(col+'4'),marketSheet,pool:num('D48'),deployed:num('F48'),marketInterest:num('G48'),managementExpected:num('F48')===null?null:Math.round(num('F48')!*.01),principal:num('I49'),interest:num('J49'),repaid:num('L49'),due:num('M49'),nextPrincipal:num('O49'),nextInterest:num('P49'),checks:[]};
   // Current workbook totals contain collective recap rows. Only named borrowers enter debt totals.
   if(book.id==='2026-2027'){
    const namedRows=Array.from({length:42},(_,i)=>i+6).filter(r=>typeof mc.get('C'+r)?.effective==='string'&&String(mc.get('C'+r)?.effective).trim());
    const namedSum=(col:string)=>Math.round(namedRows.reduce((total,r)=>total+(typeof mc.get(col+r)?.effective==='number'?Number(mc.get(col+r)?.effective):0),0)*100);
    for(const [field,col] of [['principal','I'],['interest','J'],['repaid','L'],['due','M'],['nextPrincipal','O'],['nextInterest','P']] as const){const source=p[field],detail=namedSum(col);if(source!==null&&Math.abs(source-detail)>1)p.checks.push({ref:marketSheet+'!'+col+'49',message:'collective_double_count',difference:source-detail});p[field]=detail;}
    if((num('M49')||0)<0)p.checks.push({ref:marketSheet+'!M49',message:'negative_due',difference:num('M49')!});
    p.due=namedRows.reduce((total,r)=>total+Math.max(0,(num('I'+r)||0)-(num('L'+r)||0)),0);
    p.checks.push({ref:marketSheet+'!K6:M48',message:'withheld_interest_debt'});
    if(i===1&&formula('G4').includes('G1'))p.checks.push({ref:'Gold!G4',message:'wrong_period_factor'});
    if(i===2){p.pool=null;p.deployed=null;p.marketInterest=null;p.managementExpected=null;p.checks.push({ref:'G3!D47:D49',message:'mixed_funds',difference:(num('D47')||0)+(num('D48')||0)});}
   }
   if(p.pool&&p.deployed!==null&&factor!==null&&Math.abs(p.deployed/p.pool-factor)>0.0001)p.checks.push({ref:p.factorRef,message:'coefficient_market',difference:Math.round((p.deployed/p.pool-factor)*10000)});
   if(mc.get('S43')?.effective&&typeof mc.get('S43')?.effective!=='number')p.checks.push({ref:marketSheet+'!S43',message:'market_factor_error'});
   const rowPrincipal=Array.from({length:43},(_,i)=>num('I'+(i+6))||0).reduce((a,b)=>a+b,0);if(p.principal!==null&&Math.abs(rowPrincipal-p.principal)>1)p.checks.push({ref:marketSheet+'!I49',message:'principal_range',difference:rowPrincipal-p.principal});
   if(factor===0)p.checks.push({ref:p.factorRef,message:'zero_factor'});
   if(p.principal!==null&&p.interest!==null&&Math.abs(Math.round(p.principal*.05)-p.interest)>1)p.checks.push({ref:marketSheet+'!I49:J49',message:'loan_interest_total',difference:p.interest-Math.round(p.principal*.05)});
   if(p.due!==null&&p.due<0)p.checks.push({ref:marketSheet+'!M49',message:'negative_due',difference:p.due});
   return p;
  });
  const accounts:GoldAccount[]=statements.flatMap(r=>{const m=s.members.find(m=>m.sourceKey===r.memberKey);if(!m)return [];const row=Number(r.refs[0]?.match(/B(\d+)/)?.[1]);return [{id:book.id+':'+m.id,memberId:m.id,memberCode:m.memberCode||m.id,name:m.name,opening:cents(value('C'+row)),sourceClosing:cents(value('J'+row)),recalculatedClosing:cents(value('C'+row)),net:0,interest:0,ref:'Gold!B'+row+':J'+row,issues:[]}];});
  const movements:GoldMovement[]=[],allocations:GoldAllocation[]=[];
  for(const [i,p] of periods.entries()){
   const netCol=['D','F','H'][i],intCol=['E','G','I'][i];
   const drafts=accounts.map(a=>{
    const row=Number(a.ref.match(/B(\d+)/)![1]),m=s.members.find(m=>m.id===a.memberId)!,f=formula(netCol+row),refs=[...f.matchAll(/'([^']+)'!\$?([A-Z]+)\$?(\d+)/g)].map(match=>({sheet:match[1],cell:match[2]+match[3]})),sheets=new Set(refs.map(r=>r.sheet));
    const linked=records.filter(r=>r.source===book.id&&r.memberKey===m.sourceKey&&sheets.has(r.sheet)&&['gold_deposit','gold_withdrawal'].includes(r.category));
    const net=linked.reduce((n,r)=>n+(r.category==='gold_withdrawal'?-1:1)*(r.amount||0),0),sourceNet=cents(value(netCol+row)),issues:Control[]=[];
    // Link by stable member ID, not by spreadsheet row position.
    for(const ref of refs){const other=archive.records.find(r=>r.source===book.id&&r.sheet===ref.sheet&&r.refs.includes(ref.cell)&&['gold_deposit','gold_withdrawal'].includes(r.category)&&r.memberKey&&r.memberKey!==m.sourceKey);if(other)issues.push({ref:ref.sheet+'!'+ref.cell,message:'other_member_reference',memberId:m.id});}
    if(net!==sourceNet)issues.push({ref:'Gold!'+netCol+row,message:'movement_difference',difference:net-sourceNet,memberId:m.id});
    for(const r of linked)movements.push({id:r.id,accountId:a.id,periodId:p.id,date:r.date,kind:r.category,amount:(r.category==='gold_withdrawal'?-1:1)*(r.amount||0),refs:r.refs.map(ref=>r.sheet+'!'+ref),corrected:!!r.values.corrected});
    return {a,row,net,sourceNet,opening:a.recalculatedClosing,base:Math.max(0,a.recalculatedClosing+net),linked,issues,f};
   });
   const totalBase=drafts.reduce((n,r)=>n+r.base,0),target=p.factor!==null?Math.round(totalBase*p.factor*.04):0,parts=totalBase>0?allocate(target,drafts.map(r=>({id:r.a.id,amount:r.base}))):[];
   for(const d of drafts){const interest=parts.find(v=>v.id===d.a.id)?.amount||0,closing=d.opening+d.net+interest,sourceInterest=cents(value(intCol+d.row));
    if(d.opening+d.net<0)d.issues.push({ref:'Gold!'+netCol+d.row,message:'negative_base',memberId:d.a.memberId});
    allocations.push({id:p.id+':'+d.a.memberId,accountId:d.a.id,periodId:p.id,opening:d.opening,net:d.net,sourceNet:d.sourceNet,sourceInterest,interest,closing,factor:p.factor,refs:['Gold!'+netCol+d.row,'Gold!'+intCol+d.row],movementIds:d.linked.map(r=>r.id),formula:formula(intCol+d.row),issues:d.issues});d.a.net+=d.net;d.a.interest+=interest;d.a.recalculatedClosing=closing;d.a.issues.push(...d.issues);
   }
  }
  for(const a of accounts){const row=Number(a.ref.match(/B(\d+)/)![1]),cross=[...formula('J'+row).matchAll(/[C-I](\d+)/g)].some(m=>Number(m[1])!==row);if(cross)a.issues.push({ref:'Gold!J'+row,message:'cross_row_total',memberId:a.memberId});if(Math.abs(a.sourceClosing-a.recalculatedClosing)>2)a.issues.push({ref:'Gold!J'+row,message:'closing_difference',difference:a.recalculatedClosing-a.sourceClosing,memberId:a.memberId});}
  // Keep a deposit omitted by the source formulas visible rather than silently discarding it.
  for(const r of records.filter(r=>r.source===book.id&&['gold_deposit','gold_withdrawal'].includes(r.category)&&!movements.some(m=>m.id===r.id))){const a=accounts.find(a=>s.members.find(m=>m.id===a.memberId)?.sourceKey===r.memberKey);if(a){movements.push({id:r.id,accountId:a.id,periodId:null,date:r.date,kind:r.category,amount:(r.category==='gold_withdrawal'?-1:1)*(r.amount||0),refs:r.refs.map(ref=>r.sheet+'!'+ref),corrected:!!r.values.corrected});a.issues.push({ref:r.sheet+'!'+r.refs.join(','),message:'unallocated_movement',memberId:a.memberId});}}
  const totals={opening:accounts.reduce((n,a)=>n+a.opening,0),sourceClosing:accounts.reduce((n,a)=>n+a.sourceClosing,0),recalculatedClosing:accounts.reduce((n,a)=>n+a.recalculatedClosing,0),net:accounts.reduce((n,a)=>n+a.net,0),interest:accounts.reduce((n,a)=>n+a.interest,0)};
  if(Math.abs(cents(value('J45'))-totals.sourceClosing)>2)checks.push({ref:'Gold!J45',message:'rounding_total',difference:totals.sourceClosing-cents(value('J45'))});
  totals.sourceClosing=cents(value('J45'));
  const visible=accounts.filter(a=>bureau||a.memberId===actor.id),ids=new Set(visible.map(a=>a.id));
  const repayments:GoldRepayment[]=records.filter(r=>r.source===book.id&&r.category==='credit_statement').flatMap(r=>{const account=visible.find(a=>s.members.find(m=>m.id===a.memberId)?.sourceKey===r.memberKey),period=periods.find(p=>p.marketSheet===r.sheet);if(!account||!period)return [];return [{id:r.id,accountId:account.id,periodId:period.id,ref:r.sheet+'!'+r.refs.join(', '),principal:r.values.principal||0,interest:r.values.interest||0,total:book.id==='2026-2027'?(r.values.principal||0):(r.values.total||0),repaid:r.values.repaid||0,remaining:book.id==='2026-2027'?Math.max(0,(r.values.principal||0)-(r.values.repaid||0)):(r.values.remaining||0)}];});
  return {id:book.id,asOf:archive.tontineUpdate?.prior??archive.retrievedAt,accounts:visible,periods:periods.map(p=>bureau?p:{...p,pool:null,deployed:null,marketInterest:null,managementExpected:null,principal:null,interest:null,repaid:null,due:null,nextPrincipal:null,nextInterest:null,checks:[]}),allocations:allocations.filter(r=>ids.has(r.accountId)),movements:movements.filter(r=>ids.has(r.accountId)),repayments,checks:bureau?checks:[],totals:bureau?totals:null};
 });
 for(let i=1;i<result.length;i++)for(const a of result[i].accounts){const previous=result[i-1].accounts.find(p=>p.memberId===a.memberId);if(previous&&Math.abs(a.opening-previous.sourceClosing)>1)a.issues.push({ref:a.ref,message:'opening_carry',memberId:a.memberId,difference:a.opening-previous.sourceClosing});}
 return result;
}
