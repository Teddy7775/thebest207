'use client';
import React,{useState} from 'react';
import {ShieldCheck,AlertCircle} from 'lucide-react';
import type {State,Member} from '@/lib/domain';
import {BUREAU,inBureau,type Holders,type Office} from '@/lib/bureau';

const names:Record<Office,[string,string]>={president:['Présidence','President'],financial_secretary:['Secrétaire financier','Financial secretary'],investment_director:['Directeur des projets (fonds d’investissement)','Project director (investment funds)']};
export default function AdminCenter({state:s,actor,lang,act,busy}:{state:State;actor:Member;lang:'fr'|'en';act:(a:string,p:any)=>Promise<boolean>;busy:boolean}){
 const t=(f:string,e:string)=>lang==='fr'?f:e,label=(r:Office)=>names[r][lang==='fr'?0:1];
 const name=(id:string)=>s.members.find(m=>m.id===id)?.name||'—',holder=(r:Office)=>s.members.find(m=>m.active&&m.role===r);
 const [team,setTeam]=useState<Holders>(()=>Object.fromEntries(BUREAU.map(r=>[r,holder(r)?.id||''])) as Holders);
 const ready=(m:Member)=>m.active&&!m.accessSuspended&&!!m.email&&(m.accessVerified===true||m.role==='president'&&!!m.accountLinked);
 const people=s.members.filter(m=>m.active),waiting=people.filter(m=>!ready(m)).length,day=(at:string)=>at.slice(0,10);
 const others=people.filter(m=>m.id!==actor.id&&inBureau(m)&&ready(m)).length,changed=BUREAU.some(r=>team[r]!==holder(r)?.id),distinct=new Set(Object.values(team)).size===BUREAU.length&&BUREAU.every(r=>team[r]);
 const list=(h:Holders)=><ul className="bureau-list">{BUREAU.map(r=><li key={r}><small>{label(r)}</small><strong>{name(h[r])}</strong></li>)}</ul>;
 if(!inBureau(actor))return <p className="paragraph muted">{t('Réservé au bureau.','Committee only.')}</p>;
 return <div className="bureau">
  <h3><ShieldCheck size={18}/> {t('Le bureau en fonction','Current committee')}</h3>
  <p>{t('Ces trois personnes sont les seules à gérer l’association dans l’application. Les autres membres voient uniquement leur propre dossier.','Only these three people manage the association in the app. Other members see only their own file.')}</p>
  <ul className="bureau-list">{BUREAU.map(r=>{const m=holder(r);return <li key={r}><small>{label(r)}</small><strong>{m?.name||t('À nommer','To be appointed')}</strong>{m?.accessSuspended&&<em>{t('Accès suspendu','Access suspended')}</em>}</li>;})}</ul>
  {s.renewal?<section className="bureau-renewal">
   <h3>{t('Renouvellement en attente','Renewal pending')}</h3>
   {list(s.renewal.holders)}
   <p>{t('Proposé par ','Proposed by ')}{name(s.renewal.by)} · {day(s.renewal.at)} · {s.renewal.reference}</p>
   {s.renewal.by!==actor.id?<form className="decision-form" onSubmit={async e=>{e.preventDefault();await act('decideBureau',{id:s.renewal!.id,approve:true,confirm:true});}}>
    <label className="check-label"><input type="checkbox" required/>{t('Le vote a eu lieu et ces trois personnes sont bien élues. Les anciens responsables perdent leurs droits tout de suite.','The vote took place and these three people are elected. Former officers lose their rights at once.')}</label>
    <div className="row-actions"><button className="button primary" disabled={busy}>{t('Confirmer le nouveau bureau','Confirm the new committee')}</button><button type="button" className="text-button" disabled={busy} onClick={()=>act('decideBureau',{id:s.renewal!.id,approve:false,confirm:true})}>{t('Refuser','Refuse')}</button></div>
   </form>:<div className="row-actions"><span>{t('Une autre personne du bureau doit confirmer.','Another officer must confirm.')}</span><button className="text-button" disabled={busy} onClick={()=>act('decideBureau',{id:s.renewal!.id,approve:false,confirm:true})}>{t('Annuler ma proposition','Cancel my proposal')}</button></div>}
  </section>:<details className="bureau-renewal"><summary>{t('Renouveler le bureau','Renew the committee')}</summary>
   <form className="decision-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);await act('proposeBureau',{holders:team,reference:f.get('ref'),confirm:f.has('ok')});}}>
    {BUREAU.map(r=><label className="form-field" key={r}><span>{label(r)}</span><select required value={team[r]} onChange={e=>setTeam({...team,[r]:e.target.value})}><option value="">{t('Choisir un membre','Choose a member')}</option>{people.map(m=><option key={m.id} value={m.id} disabled={!ready(m)}>{m.name}{ready(m)?'':t(' · e-mail à vérifier',' · email to verify')}</option>)}</select></label>)}
    {waiting>0&&<p><AlertCircle size={15}/> {t('Pour nommer une personne grisée, vérifiez d’abord son e-mail dans Sécurité des membres.','To appoint a greyed-out person, first verify their email in Member security.')}</p>}
    <label className="form-field"><span>{t('Référence du vote en assemblée','Assembly vote reference')}</span><input name="ref" required minLength={8} maxLength={500}/></label>
    <label className="check-label"><input type="checkbox" name="ok" required/>{t('Ces personnes ont été élues par l’assemblée.','These people were elected by the assembly.')}</label>
    <p>{others?t('Le changement prend effet quand une autre personne du bureau le confirme.','The change takes effect once another officer confirms it.'):t('Personne d’autre au bureau ne peut confirmer : le changement prend effet tout de suite.','No other officer can confirm: the change takes effect at once.')}</p>
    <button className="button primary" disabled={busy||!changed||!distinct}>{others?t('Proposer ce bureau','Propose this committee'):t('Nommer ce bureau','Appoint this committee')}</button>
   </form></details>}
  {!!s.mandates?.length&&<details><summary>{t('Bureaux précédents et actuel','Past and current committees')} · {s.mandates.length}</summary>{[...s.mandates].reverse().map(m=><div key={m.at} className="bureau-mandate"><b>{day(m.at)} · {m.reference}</b>{list(m.holders)}<small>{t('Proposé par ','Proposed by ')}{name(m.by)} · {m.confirmedBy?t('confirmé par ','confirmed by ')+name(m.confirmedBy):t('sans seconde signature','without a second signature')}</small></div>)}</details>}
 </div>;
}
