import type {State, Member, Entry} from '../domain.ts';
import {activeCycle,visibleState} from '../domain.ts';
import type {SourceArchive} from './model.ts';
import {correctedRecords} from './corrections.ts';

// This is an authenticated financial reader's projection only. Never put these
// rows into the operational journal, approval checks or the available cash.
export function sheetState(s:State,actor:Member,a:SourceArchive){
 const view=visibleState(s,actor);
 if(!['president','treasurer','financial_secretary','investment_director','auditor'].includes(actor.role))return view;
 const c=activeCycle(view),u=a.tontineUpdate;
 if(!c||!u||u.through!==a.retrievedAt||c.takeover?.source!==u.source)return view;
 const dates=new Map(c.sessions.filter(x=>x.type==='ordinary').map(x=>[x.date,x.id]));
 const source=a.cycles.find(v=>v.id===u.source);
 if(!source||!dates.has(u.through)||source.sessions.some(x=>x.type==='ordinary'&&x.date<=u.through&&!dates.has(x.date)))return view;
 const raw=a.records.filter(r=>r.source===u.source&&r.date&&r.date<=u.through&&!r.values.requiresReview&&
  (r.category==='tontine_receipt'||r.category==='payout'));
 const sum=(k:string)=>raw.reduce((n,r)=>n+(r.category===k?(r.amount??0):0),0);
 if(sum('tontine_receipt')!==u.collected||sum('payout')!==u.paid||new Set(raw.map(r=>r.id)).size!==raw.length)return view;
 const members=new Map(s.members.filter(m=>m.sourceKey).map(m=>[m.sourceKey,m.id]));
 const rows:Entry[]=[];
 for(const r of correctedRecords(raw,s.sourceCorrections)){
  if(!r.amount)continue;
  const date=r.date,memberId=members.get(r.memberKey||''),payout=r.category==='payout';
  if(!date||!dates.has(date)||date>u.through||!Number.isSafeInteger(r.amount)||r.amount<0)return view;
  rows.push({id:'import-'+r.id,relatedId:'source-import:'+r.id,date,at:date+'T00:00:00Z',sessionId:dates.get(date),
   cycleId:c.id,memberId,account:'tontine',kind:payout?'payout':'contribution',amount:payout?-r.amount:r.amount,
   memo:r.sheet+'!'+r.refs.join(', '),actor:'workbook'});
 }
 c.sheetReference={through:u.through,rows};
 return view;
}
