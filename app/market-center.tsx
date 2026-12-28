'use client';
import React,{useState,useEffect} from 'react';
import {ArrowUpRight,CalendarDays,ChartPie,Plus,Search,Wallet} from 'lucide-react';
import {activeCycle,businessDay,outstanding,type State,type Member} from '@/lib/domain';
import {marketHolding,marketLiquidity,type MarketStatement} from '@/lib/gold-operations';
import {goldPool,withheldFee} from '@/lib/charter';
import LoanTerms,{modeOptions,type InterestMode} from './loan-terms';
import type {MarketReference} from '@/lib/market-source';
import GoldOperations from './gold-operations';

type Lang='fr'|'en';
function locale(lang:Lang){
 const money=new Intl.NumberFormat(lang==='fr'?'fr-FR':'en-US',{style:'currency',currency:'USD'});
 return {t:(fr:string,en:string)=>lang==='fr'?fr:en,fmt:(n?:number|null)=>n==null?'—':money.format(n/100)};
}
function Metrics({items}:{items:[string,string][]}){
 return <div className="mm-metrics">{items.map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>;
}
function Reference({r,lang}:{r:MarketReference;lang:Lang}){
 const {t,fmt}=locale(lang);
 return <div className="mm-note"><b>{t('Classeur à rapprocher','Workbook to reconcile')} · {r.source} / {r.sheet}</b>
 <p>GOLD : {fmt(r.gold)} · {t('Épargne','Savings')} : {fmt(r.savings)} · {t('Principal restant selon la feuille','Principal left per worksheet')} : {fmt(r.due)}</p>
 {t('Référence uniquement, sans ajout au solde ni à la dette enregistrée.','Reference only, not added to posted balances or loans.')}
 {r.goldDate!==r.creditDate&&<p>{t('Dates à confirmer','Dates to confirm')} : {r.sheet} · {r.creditDate} / GOLD · {r.goldDate}</p>}</div>;
}
const movement:Record<string,[string,string]>={
 gold:['Apport GOLD','GOLD deposit'],gold_withdrawal:['Retrait GOLD','GOLD withdrawal'],dividend:['Intérêt crédité en GOLD','Interest credited to GOLD'],gold_seizure:['Saisie sur GOLD pour dette','GOLD seized for debt'],savings_interest:['Intérêt crédité sur l’épargne','Interest credited to savings'],savings:['Versement épargne','Savings deposit'],savings_withdrawal:['Retrait épargne','Savings withdrawal'],loan_interest:['Intérêt du prêt perçu par la caisse','Loan interest collected'],loan_disbursement:['Net remis à l’emprunteur','Net paid to borrower'],loan_principal:['Principal remboursé','Principal repaid']
};
const statuses:Record<string,[string,string]>={pending:['À valider','Pending'],active:['En cours','Active'],paid:['Soldé','Paid'],renewed:['Reconduit','Renewed'],rejected:['Refusé','Declined']};
export function PersonalMarket({data:d,reference,lang}:{data:MarketStatement;reference?:MarketReference;lang:Lang}){
 const {t,fmt}=locale(lang);
 return <section className="mm panel padded">
 <div className="mm-row"><h2><Wallet size={21}/>{t('Épargne et emprunts','Savings and loans')}</h2><b>{t('Total des avoirs','Total holdings')} · {d.amount===null?t('À vérifier','To verify'):fmt(d.amount)}</b></div>
 <Metrics items={[[t('Épargne volontaire','Voluntary savings'),fmt(d.savings)],['GOLD',fmt(d.gold)],[t('Dont intérêts crédités','Of which interest credited'),fmt(d.earned)],[t('Emprunts à rembourser','Loans outstanding'),fmt(d.debt)]]}/>
 {d.preview&&<p className="mm-tip">{t('Intérêts estimés à la prochaine répartition','Estimated interest at next distribution')} · {d.preview.date} : <b>{d.preview.amount===null?t('Rapprochement requis','Reconciliation required'):fmt(d.preview.amount)}</b></p>}
 {reference&&<Reference r={reference} lang={lang}/>}
 {d.loans.map(l=><div className="mm-loan" key={l.id}>
 <div className="mm-row"><b>{l.renewed?t('Reconduction','Renewal'):t('Prêt','Loan')} · {fmt(l.principal)}</b><b className={l.late?'mm-late':''}>{l.late?t('En retard','Overdue'):t(...statuses[l.status])} · {l.due}</b></div>
 {!['pending','rejected'].includes(l.status)&&<p>{t('Net reçu','Net received')} {fmt(l.net)} · {l.added?t('Intérêts ajoutés','Interest added'):t('Intérêts retenus au départ','Interest withheld upfront')} {fmt(l.added?l.interest:l.withheld)} · {t('Total à rembourser','Total to repay')} {fmt(l.total)} · {t('Remboursé','Repaid')} {fmt(l.paid)} · <b>{t('Reste','Outstanding')} {fmt(l.remaining)}</b></p>}</div>)}
 <details><summary>{t('Historique des mouvements','Transaction history')} ({d.transactions.length})</summary>
 <div className="mm-scroll">{d.transactions.map(e=><div className="mm-line" key={e.id}><time>{e.date}</time><span>{t(...movement[e.kind])}</span><b>{fmt(e.kind==='loan_disbursement'?-e.amount:e.amount)}</b></div>)}</div></details>
 </section>;
}
type Props={state:State;actor:Member;lang:Lang;demo:boolean;day?:string;act:(action:string,p:any)=>Promise<boolean>;go:(page:string)=>void;profile:(id:string)=>void;deposit:()=>void;withdraw:()=>void};

export default function MarketCenter({state:s,actor,lang,demo,day,act,go,profile,deposit,withdraw}:Props){
 const {t,fmt}=locale(lang),cycle=activeCycle(s),date=day||businessDay(undefined,s.settings.timezone);
 const [q,setQ]=useState(''),[amount,setAmount]=useState('1000'),[references,setReferences]=useState<MarketReference[]>([]),[failed,setFailed]=useState(false),[mode,setMode]=useState<InterestMode>('withheld'),[reason,setReason]=useState('');
 const writer=['president','treasurer','financial_secretary'].includes(actor.role);
 useEffect(()=>{
  let active=true;setReferences([]);setFailed(false);
  if(s.cycles.some(c=>c.takeover))fetch(demo?'/api/gold?mode=trial':'/api/gold',{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error();const data=await r.json() as {references:MarketReference[]};if(active)setReferences(data.references);}).catch(()=>{if(active)setFailed(true);});
  return ()=>{active=false;};
 },[s,demo]);
 const cash=marketLiquidity(s),ages=cycle?.sessions.filter(x=>x.type==='age'&&x.status==='planned').sort((a,b)=>a.date.localeCompare(b.date))||[],next=ages.find(x=>x.date>date)??(s.cyclePlan&&s.cyclePlan.start>date?{date:s.cyclePlan.start}:null),grand=ages.some(x=>x.date===date);
 const rows=s.members.map(m=>({...marketHolding(s,m.id,date),m,
   interest:s.entries.reduce((n,e)=>['dividend','savings_interest'].includes(e.kind)&&e.memberId===m.id&&e.date<=date?n+e.amount:n,0),
   debt:s.loans.filter(l=>l.memberId===m.id&&l.status==='active').reduce((n,l)=>n+outstanding(l),0)
 })).sort((a,b)=>a.m.name.localeCompare(b.m.name));
 const sum=(field:'savings'|'gold'|'debt'|'interest')=>rows.reduce((a,r)=>a+(r[field]||0),0);
 const missing=rows.filter(r=>r.amount===null).length;
 const ref=references.find(r=>r.creditDate&&r.goldDate&&r.goldDate!==r.creditDate);
 const filter=(v:string)=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const matches=rows.filter(({m})=>filter(m.name+' '+(m.memberCode||m.id)).includes(filter(q.trim())));
 const principal=Math.round(Number(amount)*100),valid=principal>0&&principal<=100000000&&Number.isSafeInteger(principal),fees=valid?withheldFee(principal):0,pool=goldPool(fees);
 return <div className="mm mm-stack">
 <section className="mm-cover">
 <div className="mm-row"><span>{cycle?.name||'THEBEST237'} · MONEY MARKET</span><span><CalendarDays size={16}/>{grand?t('Grand remboursement aujourd’hui','Grand repayment today'):next?'AGE · '+next.date:t('Prochaine AGE à fixer','Next AGE to schedule')}</span></div>
 <h1>{t('Épargne & placements','Savings & investments')}</h1>
 <Metrics items={[[t('Épargne volontaire','Voluntary savings'),fmt(sum('savings'))],[t('GOLD rapproché','Verified GOLD'),fmt(sum('gold'))],[t('Encours enregistré','Posted loan balance'),fmt(sum('debt'))],[t('Disponible à prêter','Available to lend'),fmt(cash.available)]]}/>
 <div className="mm-actions">
 {writer&&<button className="button light" onClick={deposit}><Plus size={16}/>{t('Versement épargne','Savings deposit')}</button>}
 {writer&&grand&&<button className="button light" onClick={withdraw}>{t('Retrait épargne','Savings withdrawal')}</button>}
 {(['loans','gold','cash'] as const).map((id,i)=><button className="button" key={id} onClick={()=>go(id)}>{[t('Gérer les prêts','Manage loans'),'GOLD Membership',t('Caisse','Treasury')][i]}<ArrowUpRight size={16}/></button>)}
 </div></section>
 {(!!missing||!next||failed||ref)&&<div className="mm-note">
 {!!missing&&<p><b>{missing} {t('soldes à rapprocher','balances to reconcile')}</b> · {t('Les valeurs absentes ne sont pas comptées dans le GOLD rapproché.','Missing amounts are excluded from verified GOLD.')}</p>}
 {failed&&<p>{t('Références du classeur indisponibles.','Workbook references unavailable.')}</p>}
 {ref&&<p>{t('Dates divergentes','Date mismatch')} : {ref.sheet} · {ref.creditDate} / GOLD · {ref.goldDate}.</p>}
 {!next&&<p>{t('Aucune prochaine AGE confirmée. Les nouveaux prêts nécessitent une échéance validée.','No upcoming AGE confirmed. A confirmed due date is required before lending.')} <button onClick={()=>go('command')}>{t('Centre de commande','Command center')} ↗</button></p>}</div>}
 <section className="panel padded">
 <div className="mm-row"><h2>{t('Comptes individuels','Individual statements')}</h2><label className="mm-search"><Search size={16}/><input value={q} onChange={e=>setQ(e.target.value)} aria-label={t('Rechercher','Search')} placeholder={t('Nom ou identifiant','Name or member ID')}/></label></div>
 <div className="mm-scroll"><table><thead><tr>{[t('Membre','Member'),t('Épargne','Savings'),'GOLD',t('Avoir total','Total holdings'),t('Dont intérêts','Of which interest'),t('Reste dû','Outstanding')].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{matches.map(r=><tr key={r.id}><td><button onClick={()=>profile(r.id)}>{r.m.name} ↗<small>{r.m.memberCode}</small></button></td><td>{fmt(r.savings)}</td><td>{r.gold===null?t('À vérifier','To verify'):fmt(r.gold)}</td><td><b>{fmt(r.amount)}</b></td><td>{fmt(r.interest)}</td><td>{fmt(r.debt)}</td></tr>)}</tbody></table></div>
 {!matches.length&&<p>{t('Aucun membre trouvé.','No member found.')}</p>}
 <p className="mm-tip">{t('Les intérêts crédités sont déjà inclus dans le GOLD. Les dettes du classeur à vérifier sont séparées des prêts enregistrés.','Posted interest is included in GOLD. Unverified workbook debts are separate from recorded loans.')}</p>
 {!!references.length&&<details><summary>{t('Comparer avec le classeur','Compare with workbook')}</summary><div className="mm-scroll">{matches.map(r=>{const a=references.find(v=>v.id===r.id);return a?<div key={r.id}><h3>{r.m.name}</h3><Reference r={a} lang={lang}/></div>:null;})}</div></details>}
 </section>

 <section className="panel padded">
 <div className="mm-row"><h2><ChartPie size={21}/>{t('Trésorerie du marché','Market liquidity')}</h2><button onClick={()=>go('credit')}>{t('Capacité et demandes','Capacity and requests')} ↗</button></div>
 <Metrics items={[[t('Caisse GOLD','GOLD cash'),fmt(cash.gold)],[t('Caisse épargne','Savings cash'),fmt(cash.savings)],[t('Réserve','Reserve'),fmt(cash.reserve)],[t('Retraits en attente','Pending withdrawals'),fmt(cash.reserved)]]}/>
 <p className="mm-tip">{t('Retraits le jour du grand remboursement, après deux cycles et un préavis de 14 jours. Les prêts mobilisent la trésorerie sans diminuer les avoirs individuels.','Withdrawals on grand repayment day after two cycles and 14 days’ notice. Loans use cash without reducing individual holdings.')}</p>
 <p className="mm-note">{cash.savingsOnly?t('Les prêts sont financés par l’épargne des membres. Les 4 % reviennent aux épargnants.','Loans are funded by member savings. Savers receive the 4%.'):t('Les prêts sont financés par le GOLD, puis par l’épargne s’il est épuisé. Les 4 % reviennent aux membres dont l’argent a été prêté.','Loans are funded by GOLD, then by savings once it runs out. The 4% goes to the members whose money was lent.')}</p>
 {['president','investment_director'].includes(actor.role)&&<details><summary>{cash.savingsOnly?t('Utiliser de nouveau le GOLD pour les prêts','Use GOLD for loans again'):t('Réserver le GOLD à un projet d’investissement','Reserve GOLD for an investment project')}</summary>
 <form className="compact-form" onSubmit={async e=>{e.preventDefault();if(await act('setLoanFunding',{source:cash.savingsOnly?'gold':'savings',reference:reason}))setReason('');}}><label className="form-field"><span>{t('Référence de la décision','Decision reference')}</span><input required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label><button className="button secondary">{cash.savingsOnly?t('Financer les prêts par le GOLD','Fund loans from GOLD'):t('Financer les prêts par l’épargne','Fund loans from savings')}</button></form></details>}
 <details><summary>{t('Simuler un prêt à 5 %','Simulate a 5% loan')}</summary>
 <label className="form-field"><span>{t('Montant du prêt ($)','Loan amount ($)')}</span><input type="number" min="0.01" max="1000000" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
 <label className="form-field"><span>{t('Intérêts de 5 %','5% interest')}</span><select value={mode} onChange={e=>setMode(e.target.value as InterestMode)}>{modeOptions(lang).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
 {valid&&<LoanTerms principal={principal} mode={mode} due={next?.date} lang={lang}/>}
 {valid&&<Metrics items={[[t('Aux membres','To members'),fmt(pool)],[t('Fonctionnement','Operations'),fmt(fees-pool)]]}/>}</details></section>
 <GoldOperations state={s} actor={actor} lang={lang} act={act} day={date}/>
 </div>;
}
