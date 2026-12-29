'use client';
import React,{useCallback,useEffect,useState} from 'react';
import {ArrowLeft,FileSpreadsheet,Printer} from 'lucide-react';
import EmailLogin from '../../email-login';
import {ageTitle,calendarRows,resultRows,type DrawReport} from '@/lib/draw-report';
import {toCsv} from '@/lib/journal';
type Lang='fr'|'en';
export default function Report(){
 const [lang,setLang]=useState<Lang>('fr'),[r,setReport]=useState<DrawReport|null>(null),[blocked,setBlocked]=useState<{status:number;error:string}|null>(null);
 const t=(f:string,e:string)=>lang==='fr'?f:e;
 const load=useCallback(async()=>{
  try{
   const cycle=new URLSearchParams(location.search).get('cycle'),x=await fetch('/api/draw/report'+(cycle?'?cycle='+encodeURIComponent(cycle):''),{cache:'no-store'}),d=await x.json() as {report?:DrawReport;error?:string};
   if(x.ok){setReport(d.report!);setBlocked(null);}else setBlocked({status:x.status,error:d.error||''});
  }catch{setBlocked({status:0,error:'Connexion impossible. Réessayez. | Could not connect. Try again.'});}
 },[]);
 useEffect(()=>{if(localStorage.getItem('thebest237-language')==='en')setLang('en');load();},[load]);
 const fmt=(cents:number)=>new Intl.NumberFormat(lang==='fr'?'fr-FR':'en-US',{style:'currency',currency:'USD',minimumFractionDigits:cents%100?2:0}).format(cents/100);
 const date=(d:string)=>new Intl.DateTimeFormat(lang==='fr'?'fr-FR':'en-US',{weekday:'short',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
 const role:Record<string,string>={president:t('Présidence','President'),financial_secretary:t('Secrétaire financier','Financial secretary'),investment_director:t('Directeur des projets','Project director')};
 function save(rows:unknown[][],name:string){const url=URL.createObjectURL(new Blob([toCsv(rows)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 if(!r)return <div className="rp"><main className="rp-wait">{blocked?<><h1>{t('Rapport du tirage','Draw report')}</h1><p>{blocked.status===401?t('Connectez-vous pour l’ouvrir.','Sign in to open it.'):blocked.error.split(' | ')[lang==='fr'?0:1]||blocked.error}</p>{blocked.status===401?<EmailLogin lang={lang} returnTo="/tirage/rapport" onDone={load}/>:<a className="rp-button" href="/"><ArrowLeft size={16}/>{t('Retour à mon espace','Back to my space')}</a>}</>:<p>{t('Ouverture…','Opening…')}</p>}</main></div>;
 const share=(w:number)=>w<1?' ('+String(w).replace('.',lang==='fr'?',':'.')+')':'';
 return <div className="rp"><nav className="rp-tools"><a className="rp-button" href="/"><ArrowLeft size={16}/>{t('Mon espace','My space')}</a>
  <button className="rp-button" onClick={()=>save(resultRows(r,lang),'THEBEST237-tirage.csv')}><FileSpreadsheet size={16}/>{t('Tirage pour Excel','Draw for Excel')}</button>
  <button className="rp-button" onClick={()=>save(calendarRows(r,lang),'THEBEST237-calendrier.csv')}><FileSpreadsheet size={16}/>{t('Calendrier pour Excel','Calendar for Excel')}</button>
  <button className="rp-button main" onClick={()=>window.print()}><Printer size={16}/>{t('Imprimer ou enregistrer en PDF','Print or save as PDF')}</button></nav>
 <main className="rp-sheet">
  <header><img src="/thebest-logo.png" alt=""/><div><h1>{t('Rapport du tirage','Draw report')}</h1><p>THEBEST237 · {r.cycle}</p></div></header>
  <dl className="rp-facts">{([[t('Date du tirage','Draw date'),r.drawnAt?date(new Date(r.drawnAt).toLocaleDateString('en-CA')):t('Non enregistrée','Not recorded')],[t('Conduit par','Run by'),r.by||'—'],[t('Cycle','Cycle'),date(r.start)+' → '+date(r.end)],[t('Participants','Participants'),r.members+' '+t('membres','members')+' · '+String(r.shares).replace('.',lang==='fr'?',':'.')+' '+t('noms','names')],[t('Cotisation par nom','Contribution per name'),fmt(r.share)+' '+t('par tontine','per meeting')],[t('GOLD par membre','GOLD per member'),fmt(r.goldPerMember)+' '+t('à chaque AGE','at each AGE')]]).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
  {r.changed&&<p className="rp-note">{t('Des rangs ont été permutés après le tirage. La première partie montre le résultat du jour ; le calendrier montre l’ordre actuel.','Ranks were swapped after the draw. The first part shows the original result; the calendar shows the current order.')}</p>}
  <section><h2>{t('Résultat par catégorie','Result by category')}</h2>
   {r.categories.map(c=><div className="rp-category" key={c.group}><h3>{c[lang]} <span>{c.names.length} {c.names.length>1?t('noms','names'):t('nom','name')}</span></h3>{c.rule&&<p>{c.rule}</p>}
    <table><thead><tr><th>{t('Rang','Rank')}</th><th>{t('Nom','Name')}</th><th>{t('Passage','Turn')}</th><th className="n">{t('À recevoir','To receive')}</th></tr></thead><tbody>{c.names.map(v=><tr key={v.rank}><td>{v.rank}</td><td>{v.name}{share(v.weight)}</td><td>{date(v.date)}</td><td className="n">{fmt(v.amount)}</td></tr>)}</tbody></table></div>)}</section>
  <section className="rp-calendar"><h2>{t('Calendrier des bénéficiaires','Beneficiary calendar')}</h2>
   <p>{t('Aucune tontine les jours d’AGE : grand remboursement des prêts et collecte GOLD.','No tontine on AGE days: loans are repaid and GOLD is collected.')}</p>
   <table><thead><tr><th>{t('Date','Date')}</th><th>{t('Séance','Meeting')}</th><th>{t('Bénéficiaires','Beneficiaries')}</th><th className="n">{t('À collecter','To collect')}</th><th className="n">{t('À verser','To pay out')}</th><th className="n">{t('Solde prévu','Expected balance')}</th></tr></thead>
   <tbody>{r.calendar.map(x=>x.type==='age'?<tr className="age" key={x.date}><td>{date(x.date)}</td><td colSpan={2}><b>{ageTitle(x.number,lang)}</b><small>{r.members} × {fmt(r.goldPerMember)}</small></td><td className="n" data-k={t('À collecter : ','To collect: ')}>{fmt(x.gold)}</td><td className="n"/><td className="n"/></tr>
    :<tr key={x.date}><td>{date(x.date)}</td><td>Tontine {x.number}</td><td>{x.names.length?x.names.map(v=><span className="rp-name" key={v.rank}><b>{v.rank}</b> {v.name}{share(v.weight)}</span>):t('Aucun','None')}</td><td className="n" data-k={t('À collecter : ','To collect: ')}>{fmt(x.expected)}</td><td className="n" data-k={t('À verser : ','To pay out: ')}>{fmt(x.paid)}</td><td className="n" data-k={t('Solde prévu : ','Expected balance: ')}>{fmt(x.balance)}</td></tr>)}</tbody></table>
   <p>{t('Montants prévus, si chacun cotise à temps. Les prêts du dernier trimestre se remboursent à l’AGE d’ouverture du cycle suivant.','Expected amounts, if everyone pays on time. Loans of the last quarter are repaid at the next cycle’s opening AGE.')}</p></section>
  <section className="rp-end"><h2>{t('Contrôle et signatures','Checks and signatures')}</h2>
   {r.live?<><p>{t('Tirage en direct : ','Live draw: ')}{r.live.contributions} {t('participations sur','contributions out of')} {r.live.expected} {t('membres','members')}{r.live.byCommittee>0&&', '+t('dont ','including ')+r.live.byCommittee+t(' saisies par le bureau',' entered by the committee')}. {t('Chaque membre peut refaire le calcul depuis la page du tirage.','Every member can redo the calculation from the draw page.')}</p>
    <p className="rp-hash">{t('Empreinte du secret : ','Secret fingerprint: ')}{r.live.commitment}<br/>{t('Empreinte de la liste : ','List fingerprint: ')}{r.live.listHash}</p>
    {r.live.cancelled.map(c=><p key={c.at}>{t('Tirage annulé auparavant par ','Earlier draw cancelled by ')}{c.by} : {c.reason}</p>)}</>:<p>{t('Tirage fait en un clic par le bureau, sans participation des membres ni preuve vérifiable.','One-click draw by the committee, without member contributions or a verifiable proof.')}</p>}
   <div className="rp-sign">{['president','financial_secretary','investment_director'].map(k=><div key={k}><b>{role[k]}</b><span>{r.officers.filter(o=>o.role===k).map(o=>o.name).join(', ')||' '}</span></div>)}</div></section>
 </main></div>;
}
