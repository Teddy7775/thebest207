import React from 'react';
import type {PersonalTontine,MeetingTontine} from '@/lib/tontine';

type Lang='fr'|'en';
export function paymentName(method:string|undefined,lang:Lang){
 const fr=lang==='fr';
 return method==='cash'?(fr?'Espèces':'Cash'):method==='bank_transfer'?(fr?'Virement bancaire':'Bank transfer'):(fr?'Non renseigné':'Not recorded');
}
function labels(lang:Lang){
 const loc=lang==='fr'?'fr-FR':'en-US';
 const currency=new Intl.NumberFormat(loc,{style:'currency',currency:'USD'});
 return {t:(f:string,e:string)=>lang==='fr'?f:e,money:(n:number)=>currency.format(n/100),date:(d:string)=>new Date(d+'T12:00:00Z').toLocaleDateString(loc,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})};
}

export function TontineCard({items,lang}:{items:PersonalTontine;lang:Lang}){
 const {t,money,date}=labels(lang);
 if(!items?.length)return null;
 return <section className="tb-turn panel padded">
 {items.map((r,i)=>{
  const content=<>
   <div className="tb-figures">
    <div><span>{t('Cotisations versées','Contributions paid')}</span><b>{money(r.contributed)}</b></div>
    <div><span>{t('Total perçu','Total received')}</span><b>{money(r.received)}</b></div>
    <div className="tb-accent"><span>{t('Prochain bénéfice prévu','Next scheduled payout')}</span>
     {r.next?<><b>{date(r.next.date)}</b><small>{money(r.next.amount)}{r.next.review?' · '+t('Rang à confirmer','Rank to verify'):''}</small></>:<b>{r.closed?t('Cycle clos','Closed cycle'):r.remaining===0?t('Tout perçu','Paid in full'):t('Aucune date à venir','No upcoming date')}</b>}</div>
   </div>
   {!!r.overdue.length&&<p className="tb-review">{t('Passage sans versement enregistré','Turn with no payment recorded')} : {r.overdue.map(date).join(' · ')}</p>}
   {!!r.payments.length&&<><h3>{t('Versements reçus','Payouts received')}</h3>
    {r.payments.map((p,k)=><div className="tb-row" key={k}><time dateTime={p.date}>{date(p.date)}</time><span>{paymentName(p.method,lang)}</span><b>{money(p.amount)}</b></div>)}</>}
  </>;
  return i?<details key={r.id}><summary>{r.name} · {money(r.received)}</summary>{content}</details>:<div key={r.id}>
   <div className="tb-title"><h2>Tontine · {r.name}</h2><small>{t('Situation au','As of')} {date(r.asOf)}</small></div>{content}</div>;
 })}
 </section>;
}

export function DayTontine({data:d,lang,name,open,finance=true}:{data:MeetingTontine;lang:Lang;name:(id:string)=>string;open?:(id:string)=>void;finance?:boolean}){
 const {t,money,date}=labels(lang);
 return <section className="tb-turn panel padded">
 <div className="tb-title"><h2>{t('Bénéficiaires du jour','Today’s beneficiaries')}</h2><small>{t('Calendrier du cycle','Cycle schedule')}</small></div>
 <div className="tb-roster">{d.roster.map((b,i)=>{
  const text=<>{b.rank&&<span>#{b.rank}</span>} {name(b.id)} {finance&&<b>{money(b.amount)}</b>}{b.review&&<small className="tb-review">{t('À confirmer','To verify')}</small>}</>;
  return open?<button type="button" key={i} onClick={()=>open(b.id)}>{text}</button>:<div key={i}>{text}</div>;
 })}{!d.roster.length&&<span>{t('Aucun passage programmé pour cette séance.','No payout scheduled for this meeting.')}</span>}</div>
 {finance&&<>
 <div className="tb-figures tb-day">
 <div><span>{t('Report antérieur','Carried forward')}</span><b>{money(d.opening)}</b></div>
 <div><span>{t('Cotisations de la séance','Meeting contributions')}</span><b>{money(d.collected)}</b></div>
 <div><span>{t('Versé aux bénéficiaires','Paid to beneficiaries')}</span><b>{money(d.paid)}</b></div>
 {!!d.advanced&&<div><span>{t('Avance du bureau','Committee advance')}</span><b>{money(d.advanced)}</b></div>}<div className="tb-accent"><span>{t('Reliquat tontine','Tontine balance')}</span><b>{money(d.remaining)}</b>{d.remaining<0&&<small>{t('Report négatif conservé','Negative balance carried forward')}</small>}</div></div>
 <p>{t('Solde du jour','Net for this meeting')} : <b>{money(d.net)}</b> · {t('Prévu, sans paiement correspondant','Scheduled without matching payment')} : <b>{money(d.pending)}</b></p>
 {d.pending>0&&<p>{t('Après les versements prévus, à collecte inchangée : ','After scheduled payouts, with no further collections: ')}<b>{money(d.remaining-d.pending)}</b></p>}<small>{t('Reliquat du cycle = report + cotisations créditées − versements enregistrés. La caisse disponible peut différer si des fonds restent à rapprocher.','Cycle balance = carry + credited contributions − recorded payouts. Available cash may differ while funds await reconciliation.')}</small>
 {!!d.payments.length&&<><h3>{t('Versements enregistrés','Recorded payouts')}</h3>{d.payments.map((p,i)=><div key={i} className="tb-row"><strong>{name(p.memberId||'')}</strong><span>{date(p.date)} · {paymentName(p.method,lang)}</span><b>{money(p.amount)}</b></div>)}</>}
 </>}
 </section>;
}
