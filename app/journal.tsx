'use client';
import React,{useEffect,useMemo,useState} from 'react';
import {CheckCircle2,AlertCircle,Download,ChevronLeft,ChevronRight} from 'lucide-react';
import {activeCycle,type Member,type State} from '@/lib/domain';
import {emptyFilter,filterJournal,journalRows,journalTotals,sessionOf,toCsv} from '@/lib/journal';
type Check={cycles:{id:string;name:string;count:number;expected:number;ok:boolean}[];backups:{key:string;at:string;size:number}[]};
const PAGE=50;
export default function Journal({state:s,actor,lang,demo,label}:{state:State;actor:Member;lang:'fr'|'en';demo:boolean;label:(key:string)=>string}){
 const fr=lang==='fr',t=(f:string,e:string)=>fr?f:e,fmt=(n:number)=>new Intl.NumberFormat(fr?'fr-FR':'en-US',{style:'currency',currency:'USD'}).format(n/100);
 const [filter,setFilter]=useState(()=>({...emptyFilter,cycleId:activeCycle(s)?.id||s.cycles.at(-1)?.id||''})),[page,setPage]=useState(0),[saved,setSaved]=useState<Check|null>(null),[failed,setFailed]=useState('');
 const reader=['president','treasurer','auditor','financial_secretary','investment_director'].includes(actor.role);
 const all=useMemo(()=>journalRows(s),[s]),rows=useMemo(()=>filterJournal(s,all,filter),[s,all,filter]),sum=journalTotals(rows);
 useEffect(()=>{if(demo||!reader)return;let live=true;fetch('/api/journal',{cache:'no-store'}).then(async r=>{const d=await r.json() as Check&{error?:string};if(!r.ok)throw Error(d.error);if(live)setSaved(d);}).catch((e:Error)=>{if(live)setFailed(e.message);});return()=>{live=false;};},[demo,reader,s]);
 const set=(patch:Partial<typeof filter>)=>{setFilter({...filter,...patch});setPage(0);};
 const inCycle=all.filter(e=>!filter.cycleId||e.cycleId===filter.cycleId),values=(key:'kind'|'account')=>[...new Set(inCycle.map(e=>e[key]))].map(v=>[v,label(v)] as const).sort((a,b)=>a[1].localeCompare(b[1]));
 const meetings=new Map(s.cycles.flatMap(c=>c.sessions).map(x=>[x.id,x])),names=new Map(s.members.map(m=>[m.id,m.name])),cycles=new Map(s.cycles.map(c=>[c.id,c.name]));
 const sessions=(s.cycles.find(c=>c.id===filter.cycleId)?.sessions||[]).slice().sort((a,b)=>a.date.localeCompare(b.date));
 const pages=Math.max(1,Math.ceil(rows.length/PAGE)),shown=rows.slice(page*PAGE,(page+1)*PAGE);
 function csv(){
  const lines=[[t('Référence','Reference'),'Date',t('Cycle','Cycle'),t('Séance','Meeting'),t('Membre','Member'),t('Nature','Type'),t('Compte','Account'),t('Montant USD','Amount USD'),t('Motif','Memo'),t('Enregistré par','Recorded by'),t('Source','Source')],
   ...rows.map(e=>[e.id,e.date,cycles.get(e.cycleId)||e.cycleId,meetings.get(sessionOf(e)||'')?.date||'',names.get(e.memberId||'')||'',label(e.kind),label(e.account),e.amount/100,e.memo,names.get(e.actor)||e.actor,e.workbook?t('Classeur','Workbook'):t('Application','Application')])];
  const url=URL.createObjectURL(new Blob([toCsv(lines)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
  a.href=url;a.download='THEBEST237-journal.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const pick=(name:string,value:string,onChange:(v:string)=>void,options:(readonly [string,string])[],every:string)=><label className="form-field"><span>{name}</span><select value={value} onChange={e=>onChange(e.target.value)}><option value="">{every}</option>{options.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>;
 const bad=saved?.cycles.filter(c=>!c.ok)||[],stored=saved?.cycles.reduce((n,c)=>n+c.count,0)||0;
 return <div className="journal">
 {!demo&&reader&&<section className="panel padded"><h2>{t('Sauvegarde','Backup')}</h2>
  {failed?<p className="journal-state" role="alert"><AlertCircle size={18}/>{failed.split(' | ')[fr?0:1]||failed}</p>:!saved?<p>{t('Vérification…','Checking…')}</p>:<>
  <p className="journal-state">{bad.length?<AlertCircle size={18}/>:<CheckCircle2 size={18}/>}{bad.length?t('La copie en base diffère pour : ','The stored copy differs for: ')+bad.map(c=>`${c.name} (${c.count} / ${c.expected})`).join(', '):`${stored} ${t('lignes en base, identiques au registre.','rows stored, identical to the register.')}`}</p>
  <p>{saved.backups.length?t('Dernière copie complète : ','Last full copy: ')+new Date(saved.backups[0].at).toLocaleString(fr?'fr-FR':'en-US',{timeZone:s.settings.timezone}):t('Une copie complète sera créée à la prochaine clôture de séance.','A full copy will be created when the next meeting closes.')}</p>
  {saved.backups.length>0&&<details><summary>{t('Copies conservées','Stored copies')} ({saved.backups.length})</summary><ul>{saved.backups.map(b=>{const [cycle,file]=b.key.split('/').slice(1);return <li key={b.key}>{cycles.get(cycle)||cycle} · {file.slice(0,10)}{actor.role==='president'&&<a className="text-button" href={'/api/journal?backup='+encodeURIComponent(b.key)}>{t('Télécharger','Download')}</a>}</li>;})}</ul></details>}</>}
 </section>}
 <section className="panel padded"><div className="journal-filters">
  {pick(t('Cycle','Cycle'),filter.cycleId,v=>set({cycleId:v,sessionId:''}),s.cycles.map(c=>[c.id,c.name] as const).reverse(),t('Tous les cycles','All cycles'))}
  {pick(t('Séance','Meeting'),filter.sessionId,v=>set({sessionId:v}),sessions.map(x=>[x.id,x.date+(x.type==='age'?' · AGE':'')] as const),t('Toutes','All'))}
  {reader&&pick(t('Membre','Member'),filter.memberId,v=>set({memberId:v}),s.members.map(m=>[m.id,m.name] as const).sort((a,b)=>a[1].localeCompare(b[1])),t('Tous','All'))}
  {pick(t('Nature','Type'),filter.kind,v=>set({kind:v}),values('kind'),t('Toutes','All'))}
  {pick(t('Compte','Account'),filter.account,v=>set({account:v}),values('account'),t('Tous','All'))}
  <label className="form-field"><span>{t('Rechercher','Search')}</span><input value={filter.query} placeholder={t('Nom, motif, date, montant','Name, memo, date, amount')} onChange={e=>set({query:e.target.value})}/></label>
 </div>
 <div className="journal-sum"><span><b>{sum.count}</b> {t('écritures','entries')}</span><span>{t('Entrées','In')} <b>{fmt(sum.credit)}</b></span><span>{t('Sorties','Out')} <b>{fmt(sum.debit)}</b></span><span>{t('Solde','Net')} <b>{fmt(sum.net)}</b></span><button className="button secondary small" disabled={!rows.length} onClick={csv}><Download size={15}/>{t('Exporter (CSV)','Export (CSV)')}</button></div>
 {sum.workbook>0&&<p className="muted">{sum.workbook} {t('lignes viennent du classeur. Elles sont affichées, mais pas comptées dans ces totaux.','rows come from the workbook. They are listed but not counted in these totals.')}</p>}
 {!shown.length?<p className="muted">{t('Aucune écriture pour ces critères.','No entries match these filters.')}</p>:<div className="table-container"><table className="journal-table"><thead><tr>{[t('Date','Date'),t('Séance','Meeting'),t('Membre','Member'),t('Nature','Type'),t('Compte','Account'),t('Montant','Amount'),t('Motif et auteur','Memo and author')].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>
 {shown.map(e=><tr key={e.id}><td>{e.date}</td><td>{meetings.get(sessionOf(e)||'')?.date||'—'}</td><td>{names.get(e.memberId||'')||'—'}</td><td>{label(e.kind)}</td><td>{label(e.account)}</td><td className={e.amount<0?'negative':'positive'}>{fmt(e.amount)}</td><td><span>{e.memo}</span><small>{e.workbook?t('Classeur','Workbook'):names.get(e.actor)||(e.actor==='payment-provider'?t('Paiement en ligne','Online payment'):e.actor==='workbook'?t('Classeur','Workbook'):t('Bureau','Committee'))}</small></td></tr>)}</tbody></table></div>}
 {pages>1&&<div className="journal-pages"><button className="button secondary small" disabled={!page} onClick={()=>setPage(page-1)}><ChevronLeft size={15}/>{t('Précédent','Previous')}</button><span>{page+1} / {pages}</span><button className="button secondary small" disabled={page+1>=pages} onClick={()=>setPage(page+1)}>{t('Suivant','Next')}<ChevronRight size={15}/></button></div>}
 </section></div>;
}
