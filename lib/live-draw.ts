import {assignTurns} from './tontine.ts';
import type {Category} from './enrollment.ts';
import {ordinary} from './beneficiary-order.ts';
import {check,cycleParticipants,type Cycle,type Session,type State} from './domain.ts';

// A draw nobody can steer. Before anyone takes part, the server publishes the
// fingerprint of its secret. Members then each add a word or number. The order
// comes from the list, the secret and every contribution together, so anyone
// can recompute it afterwards from the proof.
export type DrawTicket={ticket:string;memberId:string;weight:number;group:number};
export type DrawList={cycleId:string;rounds:string[];tickets:DrawTicket[]};
export type Contribution={memberId:string;value:string;by:string};
export type Rank={rank:number;group:number;memberId:string;weight:number;date:string};
export type DrawProof={format:'thebest237-draw-v1';id:string;rehearsal:boolean;cycle:string;openedAt:string;drawnAt:string;list:DrawList;listHash:string;commitment:string;secret:string;contributions:Contribution[];attempt:number;ranks:Rank[];names:Record<string,string>;categories?:Category[];cancelled:{at:string;by:string;reason:string}[]};
export const REVEAL_DELAY=6000,REVEAL_STEP=3000,MIN_CONTRIBUTIONS=2;

export async function sha256(value:string){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),n=>n.toString(16).padStart(2,'0')).join('');
}
export const newSecret=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
export const cleanValue=(v:unknown)=>String(v??'').normalize('NFC').replace(/\p{C}/gu,'').trim().slice(0,40);

export function drawList(s:State,cycle:Cycle,rehearsal=false):DrawList{
 const tickets=cycleParticipants(s,cycle).flatMap(m=>{
  const list:DrawTicket[]=[];
  for(let left=Math.round(m.shares*100),i=0;left>0;i++,left-=100){
   const group=m.groups[i]??(rehearsal?9:0);
   check(group>=1&&group<=9,'Catégorie manquante pour '+m.name+'.','Missing category for '+m.name+'.');
   list.push({ticket:`${cycle.id}:${m.id}:${i+1}`,memberId:m.id,weight:Math.min(100,left)/100,group});
  }
  return list;
 }).sort((a,b)=>a.ticket<b.ticket?-1:1);
 check(tickets.length>0,'Aucun participant dans ce cycle.','No participants in this cycle.');
 return {cycleId:cycle.id,rounds:ordinary(cycle).map(x=>x.date),tickets};
}
export const listHash=(list:DrawList)=>sha256(JSON.stringify([list.cycleId,list.rounds,list.tickets.map(t=>[t.ticket,t.memberId,t.weight,t.group])]));

// Same inputs, same order. Another attempt is used only when an order cannot be
// paid with the cash available at each meeting; the proof states which one.
export async function resolveDraw(list:DrawList,secret:string,contributions:Contribution[]){
 const parts=contributions.map(c=>[c.memberId,c.value]).sort((a,b)=>a[0]<b[0]?-1:1);
 const seed=await sha256(JSON.stringify(['THEBEST237',await listHash(list),secret,parts]));
 for(let attempt=0;attempt<100;attempt++){
  const keyed=await Promise.all(list.tickets.map(async t=>({t,key:await sha256(seed+':'+attempt+':'+t.ticket)})));
  const tickets=keyed.sort((a,b)=>a.t.group-b.t.group||(a.key<b.key?-1:1)).map(v=>v.t);
  const rounds=list.rounds.map(date=>({date,beneficiaries:[]}) as unknown as Session);
  if(!assignTurns(rounds,tickets))continue;
  let rank=0;
  return {attempt,tickets,ranks:rounds.flatMap(x=>x.beneficiaries.map(b=>({rank:++rank,group:(b as unknown as DrawTicket).group,memberId:b.memberId,weight:b.weight,date:x.date})))};
 }
 check(false,'Tirage impossible : vérifiez les engagements et la trésorerie par séance.','Cannot schedule turns: review commitments and cash available per meeting.');
 throw Error('unreachable');
}
export async function verifyDraw(p:DrawProof){
 const result=await resolveDraw(p.list,p.secret,p.contributions);
 return {list:await listHash(p.list)===p.listHash,secret:await sha256(p.secret)===p.commitment,
  order:result.attempt===p.attempt&&JSON.stringify(result.ranks)===JSON.stringify(p.ranks)};
}
// Every screen shows the same rank at the same moment, from the server clock.
export function revealed(total:number,revealAt:string,now:number){
 return Math.max(0,Math.min(total,Math.floor((now-Date.parse(revealAt))/REVEAL_STEP)+1));
}
// Tell the committee before the meeting, not in front of everyone.
export const assertDrawable=(list:DrawList)=>resolveDraw(list,'',[]);
