import {ordinary,turns} from './beneficiary-order.ts';
import {categoryLabel} from './enrollment.ts';
import {cycleParticipants,payoutAmount,type Cycle,type State} from './domain.ts';
import type {DrawProof} from './live-draw.ts';

// The minutes of the draw and the calendar it sets, for paper and spreadsheet.
// Names and amounts only: no contact details, loans or private notes.
export type ReportName={rank:number;name:string;weight:number;date:string;amount:number};
export type CalendarLine={date:string;type:'ordinary'|'age';number:number;closed:boolean;expected:number;paid:number;balance:number;gold:number;names:Omit<ReportName,'date'>[]};
export type DrawReport={cycle:string;start:string;end:string;share:number;drawnAt?:string;by?:string;members:number;shares:number;goldPerMember:number;
 categories:{group:number;fr:string;en:string;rule:string;names:ReportName[]}[];calendar:CalendarLine[];changed:boolean;officers:{role:string;name:string}[];
 live?:{id:string;commitment:string;listHash:string;contributions:number;expected:number;byCommittee:number;cancelled:DrawProof['cancelled']}};

export function reportCycle(s:State,id?:string|null){
 return s.cycles.filter(c=>c.drawn&&(!id||c.id===id)).sort((a,b)=>b.start.localeCompare(a.start))[0];
}
export function liveProof(c:Cycle):DrawProof|undefined{
 try{const p=JSON.parse(c.drawProof||'null');return p?.format==='thebest237-draw-v1'?p:undefined;}catch{return undefined;}
}
export function drawReport(s:State,c:Cycle):DrawReport{
 const proof=liveProof(c),roster=cycleParticipants(s,c),shares=Math.round(roster.reduce((n,m)=>n+m.shares*100,0))/100;
 const name=(id:string)=>s.members.find(m=>m.id===id)?.name||proof?.names[id]||'—';
 const order=turns(c),current=ordinary(c).flatMap(x=>x.beneficiaries.map(b=>({memberId:b.memberId,date:x.date,weight:b.weight,rank:order.find(t=>t.memberId===b.memberId&&t.date===x.date)?.rank||0})));
 // What came out on the day, even if ranks were swapped later.
 const result=c.drawResult||current.map(v=>({...v,group:0}));
 const groups=[...new Set(result.map(v=>v.group))].sort((a,b)=>a-b);
 const expected=roster.reduce((n,m)=>n+Math.round(c.amount*m.shares),0);
 let balance=0,round=0,age=0;
 const calendar=[...c.sessions].sort((a,b)=>a.date.localeCompare(b.date)).map(x=>{
  const names=current.filter(v=>x.type==='ordinary'&&v.date===x.date).map(v=>({rank:v.rank,name:name(v.memberId),weight:v.weight,amount:payoutAmount(c.amount,v.weight)}));
  const paid=names.reduce((n,v)=>n+v.amount,0);
  // No tontine at an AGE: loans come back and every member pays into GOLD.
  if(x.type==='age')return {date:x.date,type:x.type,number:++age,closed:x.status==='closed',expected:0,paid:0,balance,gold:roster.length*s.settings.goldPerAge,names};
  balance+=expected-paid;
  return {date:x.date,type:x.type,number:++round,closed:x.status==='closed',expected,paid,balance,gold:0,names};
 });
 const key=(v:{memberId:string;date:string})=>v.memberId+v.date;
 return {cycle:c.name,start:c.start,end:c.end,share:c.amount,drawnAt:c.drawAt,by:c.drawBy,members:roster.length,shares,goldPerMember:s.settings.goldPerAge,
  categories:groups.map(group=>({group,fr:group?categoryLabel(c.categories,group,'fr'):'Catégories non enregistrées',en:group?categoryLabel(c.categories,group,'en'):'Categories not recorded',rule:c.categories?.[group-1]?.rule||'',
   names:result.filter(v=>v.group===group).map(v=>({rank:v.rank,name:name(v.memberId),weight:v.weight,date:v.date,amount:payoutAmount(c.amount,v.weight)}))})),
  calendar,changed:!!c.drawResult&&JSON.stringify(c.drawResult.map(key).sort())!==JSON.stringify(current.map(key).sort()),
  officers:s.members.filter(m=>m.active&&['president','secretary','treasurer','censor'].includes(m.role)).map(m=>({role:m.role,name:m.name})),
  live:proof&&{id:proof.id,commitment:proof.commitment,listHash:proof.listHash,contributions:proof.contributions.length,expected:Object.keys(proof.names).length,byCommittee:proof.contributions.filter(v=>v.by!==v.memberId).length,cancelled:proof.cancelled}};
}
const money=(cents:number)=>cents/100;
export function calendarRows(r:DrawReport,lang:'fr'|'en'){
 const t=(f:string,e:string)=>lang==='fr'?f:e;
 return [[t('Date','Date'),t('Séance','Meeting'),t('Rang','Rank'),t('Bénéficiaire','Beneficiary'),t('Part','Share'),t('À recevoir (USD)','To receive (USD)'),t('Cotisations attendues (USD)','Expected contributions (USD)'),t('GOLD à collecter (USD)','GOLD to collect (USD)')],
  ...r.calendar.flatMap(x=>x.type==='age'?[[x.date,ageTitle(x.number,lang),'','','','','',money(x.gold)]]
   :(x.names.length?x.names:[null]).map((v,i)=>[x.date,'Tontine '+x.number,v?.rank??'',v?.name??t('Aucun bénéficiaire','No beneficiary'),v?.weight??'',v?money(v.amount):'',i?'':money(x.expected),'']))];
}
export function resultRows(r:DrawReport,lang:'fr'|'en'){
 const t=(f:string,e:string)=>lang==='fr'?f:e;
 return [[t('Catégorie','Category'),t('Rang','Rank'),t('Nom','Name'),t('Part','Share'),t('Date de passage','Turn date'),t('À recevoir (USD)','To receive (USD)')],
  ...r.categories.flatMap(c=>c.names.map(v=>[c[lang],v.rank,v.name,v.weight,v.date,money(v.amount)]))];
}
export function ageTitle(number:number,lang:'fr'|'en'){
 return 'AGE '+number+' · '+(lang==='fr'?(number===1?'Ouverture, tirage, ':'')+'grand remboursement et collecte GOLD':(number===1?'opening, draw, ':'')+'loan repayments and GOLD collection');
}
