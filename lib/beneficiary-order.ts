import type {Cycle,Member,State} from './domain.ts';
import type {SourceArchive} from './sources/model.ts';

export type Turn={rank:number;memberId:string;date:string;review?:boolean};
export function ordinary(c:Cycle){
 return c.sessions.filter(x=>x.type==='ordinary').sort((a,b)=>a.date.localeCompare(b.date));
}
export function orderLocked(c:Cycle){
 const rounds=ordinary(c);
 return c.status==='closed'||rounds[2]?.status==='closed'||rounds.filter(x=>x.status==='closed').length>=3;
}
// Article 29: no swap after three rounds. The third round counts once it is
// closed, or once its day is over even if the committee has not closed it yet.
export const swapsClosed=(c:Cycle,day:string)=>orderLocked(c)||(ordinary(c)[2]?.date??'9999')<day;
// Keep the original ordinal even when the member can only see their own turns.
export function turns(c:Cycle):Turn[]{
 if(c.callOrder)return c.callOrder;
 let rank=0;
 return ordinary(c).flatMap(x=>x.beneficiaries.map(b=>({memberId:b.memberId,date:x.date,rank:++rank})));
}
export function byTurn(c:Cycle,roster:Member[]){
 const first=new Map<string,number>();
 for(const t of turns(c))if(!first.has(t.memberId))first.set(t.memberId,t.rank);
 return [...roster].sort((a,b)=>(first.get(a.id)??Infinity)-(first.get(b.id)??Infinity));
}
export function ranks(c:Cycle,id:string){
 return turns(c).filter(t=>t.memberId===id).map(t=>'#'+t.rank+(t.review?' *':'')).join(' · ');
}
// The ledger records actual transfers, not the order for taking attendance.
// Use the third collection sheet, cross-check the draw, never amend the ledger.
export function restoreCallOrder(s:State,c:Cycle,a:SourceArchive){
 if(!c.takeover||c.callOrder||!orderLocked(c))return;
 const source=a.cycles.find(x=>x.id===c.takeover!.source);
 const third=source?.sessions.find(x=>x.date===ordinary(c)[2]?.date);
 if(!third?.sheet||!source)return;
 const records=a.records.filter(r=>r.source===source.id);
 const lines=records.filter(r=>r.sheet===third.sheet&&r.category==='tontine_line');
 const draw=records.filter(r=>r.category==='draw');
 const order:Turn[]=[];
 for(const x of source.sessions){
  for(const rank of x.rankSlots){
   const line=lines.find(r=>r.refs.includes('R'+(rank+3)+':U'+(rank+3)));
   const initial=draw.find(r=>r.values.rank===rank);
   const key=line?.memberKey||initial?.memberKey;
   const m=key&&s.members.find(m=>m.sourceKey===key);
   if(m)order.push({memberId:m.id,rank,date:x.date,review:!line?.memberKey||initial?.memberKey!==line.memberKey});
  }
 }
 if(order.length){c.callOrder=order.sort((a,b)=>a.rank-b.rank);c.orderSheet=third.sheet;}
}
