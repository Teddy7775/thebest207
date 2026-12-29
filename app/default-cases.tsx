'use client';
import {recorders} from '@/lib/roles';
import React from 'react';
import {ShieldCheck} from 'lucide-react';
import {balance,type Member,type State} from '@/lib/domain';
import {arrearsOf,defaultAdvance,defaultOutstanding,tontineEntitlement,type DefaultCase} from '@/lib/defaults';
import {canDecide,jointPair} from '@/lib/dossiers';
import {lateOwed} from '@/lib/late-interest';
import {goldHolding} from '@/lib/gold-operations';
type Field={name:string;label:string;type?:string;value?:string|number|boolean;options?:{value:string;label:string}[];required?:boolean;help?:string};
export type OpenForm=(m:{title:string;description?:string;fields?:Field[];action:string;payload?:Record<string,unknown>;confirm?:string;submit?:string})=>void;
type Props={state:State;actor:Member;lang:'fr'|'en';day:string;open:OpenForm};
const tools=(lang:'fr'|'en')=>({t:(f:string,e:string)=>lang==='fr'?f:e,fmt:(n:number)=>new Intl.NumberFormat(lang==='fr'?'fr-FR':'en-US',{style:'currency',currency:'USD'}).format(n/100)});
const finance=(m:Member)=>['president','financial_secretary'].includes(m.role);

// Buttons shown next to one overdue line of the follow-up table.
export function ArrearActions({state:s,actor,lang,day,open,row}:Props&{row:{memberId:string;kind:string;id:string;sessionId?:string;remaining:number}}){
 const {t,fmt}=tools(lang),m=s.members.find(m=>m.id===row.memberId),cases=(s.defaults||[]).filter(d=>d.memberId===row.memberId&&d.status!=='rejected');
 if(!m)return null;
 const rows=arrearsOf(s,row.memberId).filter(r=>r.kind===row.kind),total=rows.reduce((n,r)=>n+r.remaining,0),closed=rows.some(r=>r.sessionId===row.sessionId);
 const meetings=s.cycles.filter(c=>c.status==='active').flatMap(c=>c.sessions).filter(x=>x.status==='planned'&&x.date<=day);
 const loanId=row.kind==='loan'?row.id.slice(5):undefined,known=cases.some(d=>loanId?d.loanId===loanId:d.items?.some(v=>v.sessionId===row.sessionId));
 const canDeclare=(finance(actor)||actor.role==='investment_director')&&actor.id!==m.id&&!known&&(row.kind==='contribution'&&closed||row.kind==='loan');
 return <>{recorders.includes(actor.role)&&closed&&<button className="text-button" onClick={()=>open({title:t('Encaisser un arriéré','Receive arrears'),action:'arrearsPayment',payload:{memberId:m.id,kind:row.kind,method:'cash'},
   description:m.name+' · '+t('Total des arriérés : ','Total arrears: ')+fmt(total)+'. '+t('Le versement règle d’abord la séance la plus ancienne.','The payment settles the oldest meeting first.'),
   fields:[{name:'amount',label:t('Montant reçu (USD)','Amount received (USD)'),type:'number',value:row.remaining/100},
    ...(meetings.length?[{name:'sessionId',label:t('Reçu pendant','Received during'),type:'select',value:meetings.find(x=>x.date===day)?.id||'none',options:[{value:'none',label:t('Hors séance','Outside a meeting')},...meetings.map(x=>({value:x.id,label:t('Séance du ','Meeting of ')+x.date}))]}]:[]),
    {name:'memo',label:t('Référence','Reference'),required:false},
    ...(row.kind==='contribution'?[{name:'denominationConfirmed',type:'checkbox',label:t('Espèces reçues, coupures de 20 $ et plus.','Cash received, banknotes of $20 or more.')}]:[])]})}>{t('Encaisser','Receive')}</button>}
 {canDeclare&&<button className="text-button" onClick={()=>open({title:t('Constater un défaut de paiement','Record a payment default'),action:'declareDefault',payload:{memberId:m.id,kind:row.kind,loanId},
   description:m.name+' · '+fmt(loanId?row.remaining:total)+'. '+t('Le constat prend effet après la validation d’une seconde personne. Il faut le gestionnaire des fonds et la présidence ou le secrétaire financier.','It takes effect once a second person approves. It requires the project director and a committee finance officer.'),
   fields:[{name:'reference',type:'textarea',label:t('Relances effectuées et référence de la décision','Reminders sent and decision reference')}]})}>{t('Constater le défaut','Record default')}</button>}</>;
}
export default function DefaultCases({state:s,actor,lang,day,open}:Props){
 const {t,fmt}=tools(lang),list=(s.defaults||[]).filter(d=>d.status!=='rejected').slice().reverse(),rule=s.settings.lateInterest,officer=finance(actor)||actor.role==='investment_director';
 const name=(id:string)=>s.members.find(m=>m.id===id)?.name||t('Bureau','Committee');
 const nature=(d:DefaultCase)=>d.kind==='loan'?t('Prêt échu','Overdue loan'):t('Cotisations impayées','Unpaid contributions')+' ('+(d.items?.length||0)+')';
 function seize(d:DefaultCase,source:'gold'|'tontine',max:number,due:number){
  open({title:t('Proposer : ','Propose: ')+(source==='gold'?t('Saisir sur le GOLD','Seize from GOLD'):t('Saisir sur la tontine','Seize from tontine')),action:'seizeDefault',payload:{id:d.id,source},submit:t('Envoyer pour signature','Send for signature'),
   description:name(d.memberId)+' · '+t('Reste dû : ','Still due: ')+fmt(due)+' · '+t('Disponible : ','Available: ')+fmt(max)+'. '+(source==='gold'?t('Après la seconde signature, le solde GOLD du membre baisse.','After the second signature, the member’s GOLD balance drops.'):t('Après la seconde signature, le montant sera retenu sur son prochain bénéfice.','After the second signature, the amount is withheld from their next payout.')),
   fields:[{name:'amount',type:'number',label:t('Montant à saisir (USD)','Amount to seize (USD)'),value:Math.min(max,due)/100},{name:'reference',type:'textarea',label:t('Référence de la décision','Decision reference')}],
   confirm:t('Je propose cette saisie, prévue par le règlement.','I propose this seizure, as allowed by the rules.')});
 }
 return <section className="panel padded default-cases"><h2><ShieldCheck size={20}/>{t('Défauts de paiement','Payment defaults')}</h2>
 <p className="muted">{rule?t('Intérêts de retard : 5 % du principal restant par trimestre entamé, depuis le ','Late interest: 5% of remaining principal per period started, since ')+rule.from+' · '+rule.reference:t('Intérêts de retard : non activés. Un vote en AGE est nécessaire.','Late interest: not active. An AGE vote is required.')}
  {actor.role==='president'&&<button className="text-button" onClick={()=>open({title:rule?t('Arrêter les intérêts de retard','Stop late interest'):t('Activer les intérêts de retard','Start late interest'),action:'setLateInterest',payload:{enabled:!rule},
   description:rule?t('Les montants déjà comptés restent dus.','Amounts already charged remain due.'):t('Un prêt en défaut constaté portera 5 % de son principal restant à chaque trimestre entamé après l’échéance. Un trimestre va d’une AGE à la suivante. Aucun trimestre commencé avant aujourd’hui n’est compté.','A loan in recorded default will bear 5% of its remaining principal for each period started after its due date. A period runs from one AGE to the next. No period started before today is charged.'),
   fields:[{name:'reference',type:'textarea',label:t('Référence du vote en AGE','AGE vote reference')}],confirm:t('Je confirme que l’assemblée a voté cette règle.','I confirm that the assembly voted this rule.')})}>{rule?t('Arrêter','Stop'):t('Activer','Activate')}</button>}</p>
 {!list.length&&<p className="muted">{t('Aucun défaut constaté.','No defaults recorded.')}</p>}
 {list.map(d=>{
  const due=defaultOutstanding(s,d),advanced=defaultAdvance(s,d),held=goldHolding(s,d.memberId,day),turns=tontineEntitlement(s,d.memberId),act=officer&&d.memberId!==actor.id;
  const first=s.members.find(m=>m.id===d.createdBy),second=act&&actor.id!==d.createdBy&&jointPair(first,actor,s.members.find(m=>m.id===d.memberId));
  const file=s.dossiers?.find(v=>v.defaultId===d.id),pending=file?.messages.find(m=>m.decision?.status==='pending'&&m.decision.seizure),loan=s.loans.find(l=>l.id===d.loanId);
  const sign=(approve:boolean)=>open({title:approve?t('Signer la saisie','Sign the seizure'):t('Rejeter la saisie','Reject the seizure'),action:'decideDossier',payload:{id:file!.id,messageId:pending!.id,approve},description:name(d.memberId)+' · '+pending!.text,submit:approve?t('Signer et exécuter','Sign and execute'):t('Rejeter','Reject'),confirm:approve?t('J’approuve. La saisie sera exécutée immédiatement.','I approve. The seizure runs immediately.'):t('Je confirme le rejet.','I confirm the rejection.')});
  return <article className="intention-card" key={d.id}><div className="panel-heading"><strong>{name(d.memberId)} · {fmt(due)}</strong><span className={'status '+(d.status==='pending'?'gold':due?'red':'green')}>{d.status==='pending'?t('En attente du second avis','Awaiting second approval'):due?t('Défaut constaté','Default recorded'):t('Réglé','Settled')}</span></div>
  <p>{nature(d)} · {t('montant constaté','recorded amount')} {fmt(d.amount)}</p>
  <small>{d.reference} · {name(d.createdBy)}{d.decidedBy?' + '+name(d.decidedBy):''}</small>
  {advanced>0&&<small>{t('Avance temporaire du bureau, à lui rembourser','Temporary committee advance, to be repaid')} : <b>{fmt(advanced)}</b></small>}
  {due>0&&!!d.tontineHold&&<small>{t('À retenir sur le prochain bénéfice','To withhold from the next payout')} : <b>{fmt(Math.min(due,d.tontineHold))}</b></small>}
  {act&&d.status==='pending'&&<div className="row-actions">{second&&<button className="button primary small" onClick={()=>open({title:t('Valider le constat','Approve default'),action:'decideDefault',payload:{id:d.id,approve:true},description:name(d.memberId)+' · '+fmt(due)+'. '+(d.kind==='contribution'?t('La caisse du bureau avancera le déficit, dans la limite de son solde : ','The committee fund will advance the deficit, up to its balance: ')+fmt(Math.min(due,Math.max(0,balance(s,'association')))):t('Le GOLD et la tontine du membre pourront être saisis.','The member’s GOLD and tontine may then be seized.')),confirm:t('J’ai vérifié la dette et les relances.','I have verified the debt and the reminders.'),submit:t('Valider','Approve')})}>{t('Valider le constat','Approve')}</button>}
   <button className="text-button" onClick={()=>open({title:t('Rejeter le constat','Reject default'),action:'decideDefault',payload:{id:d.id,approve:false},description:name(d.memberId),confirm:t('Je confirme le rejet.','I confirm the rejection.'),submit:t('Rejeter','Reject')})}>{t('Rejeter','Reject')}</button></div>}
  {!!loan?.late?.length&&<small>{t('Dont intérêts de retard','Of which late interest')} : <b>{fmt(lateOwed(loan))}</b></small>}
  {pending&&<div className="decision-note"><b>{t('Saisie à signer','Seizure to sign')}</b> · {pending.text} · {name(pending.by)}{act&&<div className="row-actions">{canDecide(s,actor,pending)&&<button className="button primary small" onClick={()=>sign(true)}>{t('Signer et exécuter','Sign and execute')}</button>}{(canDecide(s,actor,pending)||pending.by===actor.id)&&<button className="text-button" onClick={()=>sign(false)}>{pending.by===actor.id?t('Retirer','Withdraw'):t('Rejeter','Reject')}</button>}</div>}</div>}
  {act&&d.status==='confirmed'&&due>0&&!pending&&<div className="row-actions">
   <button className="button secondary small" disabled={!held||held<0} title={held===null?t('Solde GOLD à rapprocher','GOLD balance to reconcile'):''} onClick={()=>seize(d,'gold',held||0,due)}>{t('Saisir sur le GOLD','Seize GOLD')} · {held===null?t('à rapprocher','to reconcile'):fmt(held)}</button>
   <button className="button secondary small" disabled={!turns} onClick={()=>seize(d,'tontine',turns,due)}>{t('Saisir sur la tontine','Seize tontine')} · {fmt(turns)}</button>
   {finance(actor)&&d.kind==='contribution'&&advanced<due&&balance(s,'association')>0&&<button className="text-button" onClick={()=>open({title:t('Compléter l’avance du bureau','Complete the committee advance'),action:'coverDefault',payload:{id:d.id},description:t('Montant : ','Amount: ')+fmt(Math.min(due-advanced,balance(s,'association'))),confirm:t('Je confirme cette avance temporaire.','I confirm this temporary advance.')})}>{t('Compléter l’avance','Complete advance')}</button>}</div>}
  </article>;})}
 </section>;
}
