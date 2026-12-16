import type {Cycle} from './domain.ts';
import {ordinary} from './beneficiary-order.ts';
import {CHARTER} from './charter.ts';

// Compare every intermediate balance, not only the end of the cycle.
// Never infer imported commitments from the present-day membership list.
export function swapImpact(c:Cycle,a:string,b:string){
 const rounds=ordinary(c),first=rounds.find(x=>x.id===a),second=rounds.find(x=>x.id===b);
 if(!first||!second||first===second||!c.participants?.length)return null;
 const expected=c.participants.reduce((sum,m)=>sum+Math.round(c.amount*m.shares),0);
 const pot=(x:typeof first)=>x.beneficiaries.reduce((n,y)=>n+Math.round(c.amount*CHARTER.rounds*y.weight),0);
 let old=0,next=0;
 for(const x of rounds){
  old+=expected-pot(x);
  next+=expected-pot(x===first?second:x===second?first:x);
  if(next<Math.min(0,old))return {date:x.date,shortfall:-next};
 }
 return {date:'',shortfall:0};
}

export function syncDecision(local:{version:number;id:string;role:string;day:string;dirty:boolean;busy:boolean},
 remote:{version:number;id:string;role:string;day:string}){
 if(local.busy||remote.version<local.version)return 'ignore';
 if(local.id!==remote.id||local.role!==remote.role)return 'reset';
 if(local.version===remote.version&&local.day===remote.day)return 'ignore';
 return local.dirty?'hold':'apply';
}
