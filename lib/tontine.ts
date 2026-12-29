import {CHARTER} from './charter.ts';
import {ordinary,turns} from './beneficiary-order.ts';
import type {Cycle,Session,State,Entry} from './domain.ts';

type Ticket=Session['beneficiaries'][number];
export const dueFor=(c:Cycle,weight:number)=>Math.round(c.amount*CHARTER.rounds*weight);

// Inputs are in draw order. Reserve room for members who still need many
// distinct dates. Work in hundredths of a share; never break a full ticket.
export function assignTurns(rounds:Session[],tickets:Ticket[]){
 const left=new Set(tickets),units=(b:Ticket)=>Math.round(b.weight*100);
 const total=tickets.reduce((n,b)=>n+units(b),0),count=rounds.length;
 const halves=tickets.filter(t=>t.weight===.5);
 const pairs=new Map<Ticket,Ticket>();
 for(let i=0;i+1<halves.length;i+=2){pairs.set(halves[i],halves[i+1]);pairs.set(halves[i+1],halves[i]);}
 let paid=0;
 for(const [index,x] of rounds.entries()){
  const available=Math.floor(total*(index+1)/count),future=count-index-1;
  const buckets=new Map<string,Ticket[]>();
  for(const b of left){
   const group=buckets.get(b.memberId)||[];
   group.push(b);buckets.set(b.memberId,group);
  }
  const taken=new Set<string>();x.beneficiaries=[];
  const place=(b:Ticket)=>{taken.add(b.memberId);left.delete(b);paid+=units(b);x.beneficiaries.push(b);};
  // A mandatory turn can use the smaller ticket first when funds are tight.
  for(const group of buckets.values()){
   if(group.length>future+1)return false;
   if(group.length>future)place(group.find(b=>b.weight<1)||group[0]);
  }
  if(paid>available)return false;
  // Leave enough money at every later date to pay all unavoidable turns.
  let room=available-paid;
  for(let j=1;j<future&&room>0;j++){
   let needed=0;
   for(const group of buckets.values()){
    const n=group.length-Number(taken.has(group[0].memberId))-(future-j);
    if(n>0)needed+=100*n-group.filter(b=>left.has(b)).reduce((sum,b)=>sum+100-units(b),0);
   }
   room=Math.min(room,Math.floor(total*(index+1+j)/count)-paid-needed);
  }
  for(const b of left){
   if(taken.has(b.memberId))continue;
   const mate=pairs.get(b),pair=mate&&left.has(mate)&&!taken.has(mate.memberId)?mate:null;
   const cost=units(b)+(pair?units(pair):0);
   if(cost>room)break;
   place(b);if(pair)place(pair);room-=cost;
  }
 }
 return !left.size;
}

// The imported attendance order is frozen. A recorded disbursement is
// evidence of payment, not permission to replace the approved calendar.
export function alignImportedTurns(c:Cycle){
 if(!c.takeover||!c.callOrder?.length||!c.participants)return;
 const remaining=new Map(c.participants.map(p=>[p.memberId,Math.round(c.amount*p.shares)]));
 for(const x of ordinary(c)){
  const slots=c.callOrder.filter(v=>v.date===x.date);
  x.beneficiaries=slots.map(v=>{
   const value=Math.min(c.amount,remaining.get(v.memberId)||0);
   remaining.set(v.memberId,(remaining.get(v.memberId)||0)-value);
   return {memberId:v.memberId,weight:value/c.amount,ticket:'rank-'+v.rank};
  });
 }
}

export function payoutEntries(s:State,c:Cycle,id?:string){
 const groups=new Map<string,Entry>();
 for(const e of s.entries){
  if(e.cycleId!==c.id||e.kind!=='payout'||(id&&e.memberId!==id))continue;
  const key=e.relatedId?.startsWith('source-import:')?e.relatedId:e.id;
  groups.set(key,{...e,amount:(groups.get(key)?.amount||0)+e.amount});
 }
 return [...groups.values()].filter(e=>e.amount<0);
}
export function payoutIssue(s:State,c:Cycle,x:Session,id:string):[string,string]|null{
 const slots=x.beneficiaries.filter(b=>b.memberId===id);
 if(x.type!=='ordinary'||slots.length!==1||!(slots[0].weight>0&&slots[0].weight<=1))
  return ['Un seul passage de 1 part maximum par séance.','Only one turn of at most one share per meeting.'];
 if(c.callOrder&&!c.callOrder.some(t=>t.memberId===id&&t.date===x.date&&!t.review))
  return ['Rang à confirmer au centre de commande.','Verify rank in the command center.'];
 const history=payoutEntries(s,c,id);
 if(history.some(e=>e.sessionId===x.id||e.date===x.date))
  return ['Versement déjà enregistré.','Payout already recorded.'];
 const shares=c.participants?.find(m=>m.memberId===id)?.shares??s.members.find(m=>m.id===id)?.shares??0;
 if(history.reduce((n,e)=>n-e.amount,0)+dueFor(c,slots[0].weight)>dueFor(c,shares))
  return ['Dépassement des droits du cycle.','Exceeds cycle entitlement.'];
 return null;
}

// Use the meeting to which a receipt is credited, including online refunds.
// Cash holds and other funds do not form part of the contribution ledger.
export function meetingTontine(s:State,c:Cycle,x:Session){
 const dates=new Map(ordinary(c).map(v=>[v.id,v.date]));
 let opening=0,collected=0,paid=0,advanced=0;
 for(const e of s.entries){
  if(e.cycleId!==c.id||e.account!=='tontine'||!['contribution','payout','deficit_advance'].includes(e.kind))continue;
  const date=dates.get(e.obligationSessionId||e.sessionId||'')||e.date;
  if(date<x.date)opening+=e.amount;
  if(date===x.date){if(e.kind==='contribution')collected+=e.amount;else if(e.kind==='payout')paid-=e.amount;else advanced+=e.amount;}
 }
 const payments=payoutEntries(s,c).filter(e=>e.sessionId===x.id||(!e.sessionId&&e.date===x.date));
 const roster=x.beneficiaries.map(b=>{
  const rank=turns(c).find(t=>t.memberId===b.memberId&&t.date===x.date);
  return {id:b.memberId,rank:rank?.rank,review:!!rank?.review,weight:b.weight,amount:dueFor(c,b.weight)};
 });
 const pending=roster.reduce((n,r)=>n+Math.max(0,r.amount+payments.filter(e=>e.memberId===r.id).reduce((a,e)=>a+e.amount,0)),0);
 return {opening,collected,paid,advanced,net:collected-paid,remaining:opening+collected+advanced-paid,pending,roster,
  payments:payments.map(e=>({memberId:e.memberId,amount:-e.amount,date:e.paidOn||e.date,method:e.payoutMethod}))};
}

export function personalTontine(s:State,id:string,day:string){
 return s.cycles.slice().sort((a,b)=>b.start.localeCompare(a.start)).flatMap(c=>{
  const history=payoutEntries(s,c,id).filter(e=>(e.paidOn||e.date)<=day);
  const rows=s.entries.filter(e=>e.memberId===id&&e.cycleId===c.id&&e.kind==='contribution'&&e.date<=day);
  const own=ordinary(c).flatMap(x=>x.beneficiaries.filter(b=>b.memberId===id).map(b=>({
   id:x.id,date:x.date,amount:dueFor(c,b.weight),closed:x.status==='closed',
   review:!!c.callOrder?.find(t=>t.date===x.date&&t.memberId===id)?.review
  })));
  if(!history.length&&!rows.length&&!own.length&&!(c.participants?c.participants.some(p=>p.memberId===id):s.members.some(m=>m.id===id&&m.active)))return [];
  const payments=history.map(e=>({date:e.paidOn||e.date,amount:-e.amount,method:e.payoutMethod})).sort((a,b)=>b.date.localeCompare(a.date));
  const received=payments.reduce((a,p)=>a+p.amount,0);
  const shares=c.participants?.find(p=>p.memberId===id)?.shares??s.members.find(m=>m.id===id)?.shares;
  const remaining=shares==null?null:Math.max(0,dueFor(c,shares)-received);
  const open=c.status==='closed'||remaining===0?[]:own.filter(x=>!x.closed&&!history.some(e=>e.sessionId===x.id||e.date===x.date));
  const next=open.find(x=>x.date>=day&&x.amount>0&&(remaining===null||x.amount<=remaining));
  return [{id:c.id,name:c.name,asOf:day,contributed:rows.reduce((n,e)=>n+e.amount,0),received,payments,next:next||null,
   overdue:open.filter(x=>x.date<day).map(x=>x.date),closed:c.status==='closed',remaining}];
 });
}
export type PersonalTontine=ReturnType<typeof personalTontine>;
export type MeetingTontine=ReturnType<typeof meetingTontine>;

// Keep the official workbook history distinct from cash, and chain new
// confirmed sessions onto its closing amount. Never sum the two histories.
export function sheetLedger(s:State,c:Cycle){
 const ref=c.sheetReference;
 if(!ref)return {state:s,conflict:false};
 const dates=new Map(ordinary(c).map(x=>[x.id,x.date]));
 const prior:Entry[]=[],later:Entry[]=[];
 for(const e of s.entries){
  const date=dates.get(e.obligationSessionId||e.sessionId||'')||e.date;
  if(e.cycleId===c.id&&e.account==='tontine'&&['contribution','payout'].includes(e.kind)&&date<=ref.through&&(e.date<=ref.through||!e.sessionId&&e.actor==='payment-provider'))prior.push(e);
  else later.push(e);
 }
 const diff=new Map<string,number>();
 function count(e:Entry,sign:number){
  const date=dates.get(e.obligationSessionId||e.sessionId||'')||e.date;
  const key=JSON.stringify([date,e.kind,e.memberId]);
  diff.set(key,(diff.get(key)||0)+sign*e.amount);
 }
 for(const e of prior)count(e,-1);
 for(const e of ref.rows)count(e,1);
 const conflict=ref.rows.some(e=>!e.memberId)||[...diff.values()].some(n=>n!==0);
 return {state:conflict?{...s,entries:[...ref.rows,...later]}:s,conflict};
}
export function sheetDetails(s:State,c:Cycle,x:Session){
 const {state,conflict}=sheetLedger(s,c);
 const daily=x.type==='ordinary'?meetingTontine(state,c,x):null;
 const local=conflict&&daily?meetingTontine(s,c,x):null;
 const historical=!!(daily&&c.sheetReference&&x.date<=c.sheetReference.through);
 const entries=state.entries.filter(e=>(e.sessionId===x.id||e.obligationSessionId===x.id)&&e.account!=='membership_paid');
 return {state,daily,local,historical,entries};
}
export function defaultSheet(c:Cycle|undefined,day?:string){
 const sessions=c?.sessions||[],through=c?.sheetReference?.through;
 const open=sessions.filter(x=>x.status==='planned'&&(!through||x.date>through||x.type==='age'));
 return (day&&open.find(x=>x.date===day))||open[0]||sessions.find(x=>x.date===day)||sessions.at(-1);
}
