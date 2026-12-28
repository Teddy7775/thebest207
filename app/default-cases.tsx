'use client';
import React from 'react';
import {ShieldCheck} from 'lucide-react';
import {balance,type Member,type State} from '@/lib/domain';
import {arrearsOf,defaultAdvance,defaultOutstanding,tontineEntitlement,type DefaultCase} from '@/lib/defaults';
import {goldHolding} from '@/lib/gold-operations';
type Field={name:string;label:string;type?:string;value?:string|number|boolean;options?:{value:string;label:string}[];required?:boolean;help?:string};
export type OpenForm=(m:{title:string;description?:string;fields?:Field[];action:string;payload?:Record<string,unknown>;confirm?:string;submit?:string})=>void;
type Props={state:State;actor:Member;lang:'fr'|'en';day:string;open:OpenForm};
const tools=(lang:'fr'|'en')=>({t:(f:string,e:string)=>lang==='fr'?f:e,fmt:(n:number)=>new Intl.NumberFormat(lang==='fr'?'fr-FR':'en-US',{style:'currency',currency:'USD'}).format(n/100)});
const finance=(m:Member)=>['president','treasurer','financial_secretary'].includes(m.role);

// Buttons shown next to one overdue line of the follow-up table.
export function ArrearActions({state:s,actor,lang,day,open,row}:Props&{row:{memberId:string;kind:string;id:string;sessionId?:string;remaining:number}}){
 const {t,fmt}=tools(lang),m=s.members.find(m=>m.id===row.memberId),cases=(s.defaults||[]).filter(d=>d.memberId===row.memberId&&d.status!=='rejected');
 if(!m)return null;
 const rows=arrearsOf(s,row.memberId).filter(r=>r.kind===row.kind),total=rows.reduce((n,r)=>n+r.remaining,0),closed=rows.some(r=>r.sessionId===row.sessionId);
 const meetings=s.cycles.filter(c=>c.status==='active').flatMap(c=>c.sessions).filter(x=>x.status==='planned'&&x.date<=day);
 const loanId=row.kind==='loan'?row.id.slice(5):undefined,known=cases.some(d=>loanId?d.loanId===loanId:d.items?.some(v=>v.sessionId===row.sessionId));
 const canDeclare=(finance(actor)||actor.role==='investment_director')&&actor.id!==m.id&&!known&&(row.kind==='contribution'&&closed||row.kind==='loan');
 return <>{finance(actor)&&closed&&<button className="text-button" onClick={()=>open({title:t('Encaisser un arriéré','Receive arrears'),action:'arrearsPayment',payload:{memberId:m.id,kind:row.kind,method:'cash'},
   description:m.name+' · '+t('Total des arriérés : ','Total arrears: ')+fmt(total)+'. '+t('Le versement règle d’abord la séance la plus ancienne.','The payment settles the oldest meeting first.'),
   fields:[{name:'amount',label:t('Montant reçu (USD)','Amount received (USD)'),type:'number',value:row.remaining/100},
    ...(meetings.length?[{name:'sessionId',label:t('Reçu pendant','Received during'),type:'select',value:meetings.find(x=>x.date===day)?.id||'none',options:[{value:'none',label:t('Hors séance','Outside a meeting')},...meetings.map(x=>({value:x.id,label:t('Séance du ','Meeting of ')+x.date}))]}]:[]),
    {name:'memo',label:t('Référence','Reference'),required:false},
    ...(row.kind==='contribution'?[{name:'denominationConfirmed',type:'checkbox',label:t('Espèces reçues, coupures de 20 $ et plus.','Cash received, banknotes of $20 or more.')}]:[])]})}>{t('Encaisser','Receive')}</button>}
 {canDeclare&&<button className="text-button" onClick={()=>open({title:t('Constater un défaut de paiement','Record a payment default'),action:'declareDefault',payload:{memberId:m.id,kind:row.kind,loanId},
   description:m.name+' · '+fmt(loanId?row.remaining:total)+'. '+t('Le constat prend effet après la validation d’une seconde personne. Il faut le gestionnaire des fonds et un responsable financier du bureau.','It takes effect once a second person approves. It requires the project director and a committee finance officer.'),
   fields:[{name:'reference',type:'textarea',label:t('Relances effectuées et référence de la décision','Reminders sent and decision reference')}]})}>{t('Constater le défaut','Record default')}</button>}</>;
}
export default function DefaultCases({state:s,actor,lang,day,open}:Props){
 const {t,fmt}=tools(lang),list=(s.defaults||[]).filter(d=>d.status!=='rejected').slice().reverse(),officer=finance(actor)||actor.role==='investment_director';
 if(!list.length)return null;
 const name=(id:string)=>s.members.find(m=>m.id===id)?.name||t('Bureau','Committee');
 const nature=(d:DefaultCase)=>d.kind==='loan'?t('Prêt échu','Overdue loan'):t('Cotisations impayées','Unpaid contributions')+' ('+(d.items?.length||0)+')';
 function seize(d:DefaultCase,source:'gold'|'tontine',max:number,due:number){
  open({title:source==='gold'?t('Saisir sur le GOLD','Seize from GOLD'):t('Saisir sur la tontine','Seize from tontine'),action:'seizeDefault',payload:{id:d.id,source},submit:t('Confirmer la saisie','Confirm seizure'),
   description:name(d.memberId)+' · '+t('Reste dû : ','Still due: ')+fmt(due)+' · '+t('Disponible : ','Available: ')+fmt(max)+'. '+(source==='gold'?t('Le solde GOLD du membre baisse tout de suite.','The member’s GOLD balance drops immediately.'):t('Le montant sera retenu sur son prochain bénéfice.','The amount will be withheld from their next payout.')),
   fields:[{name:'amount',type:'number',label:t('Montant à saisir (USD)','Amount to seize (USD)'),value:Math.min(max,due)/100},{name:'reference',type:'textarea',label:t('Référence de la décision','Decision reference')}],
   confirm:t('Je confirme cette saisie, prévue par le règlement.','I confirm this seizure, as allowed by the rules.')});
 }
 return <section className="panel padded default-cases"><h2><ShieldCheck size={20}/>{t('Défauts de paiement','Payment defaults')}</h2>
 {list.map(d=>{
  const due=defaultOutstanding(s,d),advanced=defaultAdvance(s,d),held=goldHolding(s,d.memberId,day),turns=tontineEntitlement(s,d.memberId),act=officer&&d.memberId!==actor.id;
  const first=s.members.find(m=>m.id===d.createdBy),second=act&&actor.id!==d.createdBy&&(first?.role==='investment_director'?finance(actor):actor.role==='investment_director');
  return <article className="intention-card" key={d.id}><div className="panel-heading"><strong>{name(d.memberId)} · {fmt(due)}</strong><span className={'status '+(d.status==='pending'?'amber':due?'red':'green')}>{d.status==='pending'?t('En attente du second avis','Awaiting second approval'):due?t('Défaut constaté','Default recorded'):t('Réglé','Settled')}</span></div>
  <p>{nature(d)} · {t('montant constaté','recorded amount')} {fmt(d.amount)}</p>
  <small>{d.reference} · {name(d.createdBy)}{d.decidedBy?' + '+name(d.decidedBy):''}</small>
  {advanced>0&&<small>{t('Avance temporaire du bureau, à lui rembourser','Temporary committee advance, to be repaid')} : <b>{fmt(advanced)}</b></small>}
  {due>0&&!!d.tontineHold&&<small>{t('À retenir sur le prochain bénéfice','To withhold from the next payout')} : <b>{fmt(Math.min(due,d.tontineHold))}</b></small>}
  {act&&d.status==='pending'&&<div className="row-actions">{second&&<button className="button primary small" onClick={()=>open({title:t('Valider le constat','Approve default'),action:'decideDefault',payload:{id:d.id,approve:true},description:name(d.memberId)+' · '+fmt(due)+'. '+(d.kind==='contribution'?t('La caisse du bureau avancera le déficit, dans la limite de son solde : ','The committee fund will advance the deficit, up to its balance: ')+fmt(Math.min(due,Math.max(0,balance(s,'association')))):t('Le GOLD et la tontine du membre pourront être saisis.','The member’s GOLD and tontine may then be seized.')),confirm:t('J’ai vérifié la dette et les relances.','I have verified the debt and the reminders.'),submit:t('Valider','Approve')})}>{t('Valider le constat','Approve')}</button>}
   <button className="text-button" onClick={()=>open({title:t('Rejeter le constat','Reject default'),action:'decideDefault',payload:{id:d.id,approve:false},description:name(d.memberId),confirm:t('Je confirme le rejet.','I confirm the rejection.'),submit:t('Rejeter','Reject')})}>{t('Rejeter','Reject')}</button></div>}
  {act&&d.status==='confirmed'&&due>0&&<div className="row-actions">
   <button className="button secondary small" disabled={!held||held<0} title={held===null?t('Solde GOLD à rapprocher','GOLD balance to reconcile'):''} onClick={()=>seize(d,'gold',held||0,due)}>{t('Saisir sur le GOLD','Seize GOLD')} · {held===null?t('à rapprocher','to reconcile'):fmt(held)}</button>
   <button className="button secondary small" disabled={!turns} onClick={()=>seize(d,'tontine',turns,due)}>{t('Saisir sur la tontine','Seize tontine')} · {fmt(turns)}</button>
   {finance(actor)&&d.kind==='contribution'&&advanced<due&&balance(s,'association')>0&&<button className="text-button" onClick={()=>open({title:t('Compléter l’avance du bureau','Complete the committee advance'),action:'coverDefault',payload:{id:d.id},description:t('Montant : ','Amount: ')+fmt(Math.min(due-advanced,balance(s,'association'))),confirm:t('Je confirme cette avance temporaire.','I confirm this temporary advance.')})}>{t('Compléter l’avance','Complete advance')}</button>}</div>}
  </article>;})}
 </section>;
}
