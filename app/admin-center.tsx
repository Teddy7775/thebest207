'use client';
import React,{useState} from 'react';
import {ShieldCheck,AlertCircle} from 'lucide-react';
import type {State,Member} from '@/lib/domain';
import type {Holders} from '@/lib/managers';
import {MAIN,MAX_ADDED,isMain,type Office} from '@/lib/roles';

const names:Record<Office,[string,string]>={president:['Présidence','President'],financial_secretary:['Secrétaire financier','Financial secretary'],investment_director:['Directeur des projets (fonds d’investissement)','Project director (investment funds)']};
export default function AdminCenter({state:s,actor,lang,act,busy}:{state:State;actor:Member;lang:'fr'|'en';act:(a:string,p:any)=>Promise<boolean>;busy:boolean}){
 const t=(f:string,e:string)=>lang==='fr'?f:e,label=(r:Office)=>names[r][lang==='fr'?0:1];
 const name=(id:string)=>s.members.find(m=>m.id===id)?.name||'—',holder=(r:Office)=>s.members.find(m=>m.active&&m.role===r);
 const extra=s.members.filter(m=>m.active&&m.role==='manager'),addedLabel=t('Gestionnaire supplémentaire','Additional manager');
 const [team,setTeam]=useState<Holders>(()=>Object.fromEntries(MAIN.map(r=>[r,holder(r)?.id||''])) as Holders);
 const [added,setAdded]=useState<string[]>(()=>Array.from({length:MAX_ADDED},(_,i)=>extra[i]?.id||''));
 const ready=(m:Member)=>m.managerReady??(m.active&&!m.accessSuspended&&!!m.email);
 const people=s.members.filter(m=>m.active),waiting=people.filter(m=>!ready(m)).length,day=(at:string)=>at.slice(0,10);
 const others=people.filter(m=>m.id!==actor.id&&isMain(m)&&ready(m)).length;
 const more=added.filter(Boolean),chosen=[...Object.values(team),...more];
 const changed=MAIN.some(r=>team[r]!==holder(r)?.id)||more.length!==extra.length||more.some(id=>!extra.some(m=>m.id===id));
 const valid=MAIN.every(r=>team[r])&&new Set(chosen).size===chosen.length;
 const list=(h:Holders,plus:string[]=[])=><ul className="manager-list">{MAIN.map(r=><li key={r}><small>{label(r)}</small><strong>{name(h[r])}</strong></li>)}{plus.map(id=><li key={id}><small>{addedLabel}</small><strong>{name(id)}</strong></li>)}</ul>;
 const pick=(title:string,value:string,set:(v:string)=>void,optional=false)=><label className="form-field" key={title}><span>{title}</span><select required={!optional} value={value} onChange={e=>set(e.target.value)}><option value="">{optional?t('Aucun','None'):t('Choisir un membre','Choose a member')}</option>{people.map(m=><option key={m.id} value={m.id} disabled={!ready(m)}>{m.name}{ready(m)?'':t(' · accès à vérifier',' · access to verify')}</option>)}</select></label>;
 const main=isMain(actor);
 return <div className="managers">
  <h3><ShieldCheck size={18}/> {t('Gestionnaires de l’application','App managers')}</h3>
  <p>{t('Seules ces personnes voient toutes les données et peuvent les modifier. Siéger au bureau exécutif ou au comité directeur de l’association ne donne aucun accès ici.','Only these people see all records and can change them. Sitting on the association’s executive bureau or steering committee gives no access here.')}</p>
  <ul className="manager-list">{MAIN.map(r=>{const m=holder(r);return <li key={r}><small>{label(r)}</small><strong>{m?.name||t('À nommer','To be appointed')}</strong>{m?.accessSuspended&&<em>{t('Accès suspendu','Access suspended')}</em>}</li>;})}{extra.map(m=><li key={m.id}><small>{addedLabel}</small><strong>{m.name}</strong>{m.accessSuspended&&<em>{t('Accès suspendu','Access suspended')}</em>}</li>)}</ul>
  {main&&(s.renewal?<section className="manager-change">
   <h3>{t('Changement en attente','Change pending')}</h3>
   {list(s.renewal.holders,s.renewal.added)}
   <p>{t('Proposé par ','Proposed by ')}{name(s.renewal.by)} · {day(s.renewal.at)} · {s.renewal.reference}</p>
   {s.renewal.by!==actor.id?<form className="decision-form" onSubmit={async e=>{e.preventDefault();await act('decideManagers',{id:s.renewal!.id,approve:true,confirm:true});}}>
    <label className="check-label"><input type="checkbox" required/>{t('Cette décision a bien été prise. Les personnes retirées perdent leurs accès de gestion tout de suite.','This decision was taken. People removed lose management access at once.')}</label>
    <div className="row-actions"><button className="button primary" disabled={busy}>{t('Confirmer le changement','Confirm the change')}</button><button type="button" className="text-button" disabled={busy} onClick={()=>act('decideManagers',{id:s.renewal!.id,approve:false,confirm:true})}>{t('Refuser','Refuse')}</button></div>
   </form>:<div className="row-actions"><span>{t('Un autre gestionnaire principal doit confirmer.','Another main manager must confirm.')}</span><button className="text-button" disabled={busy} onClick={()=>act('decideManagers',{id:s.renewal!.id,approve:false,confirm:true})}>{t('Annuler ma proposition','Cancel my proposal')}</button></div>}
  </section>:<details className="manager-change"><summary>{t('Changer ou ajouter des gestionnaires','Change or add managers')}</summary>
   <form className="decision-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);await act('proposeManagers',{holders:team,added:more,reference:f.get('ref'),confirm:f.has('ok')});}}>
    {MAIN.map(r=>pick(label(r),team[r],v=>setTeam({...team,[r]:v})))}
    {added.map((id,i)=>pick(addedLabel+' '+(i+1)+t(' (facultatif)',' (optional)'),id,v=>setAdded(added.map((x,j)=>j===i?v:x)),true))}
    <p>{t('Un gestionnaire supplémentaire voit les données, saisit, corrige et prépare les demandes. Il n’approuve ni sortie de fonds, ni prêt, ni saisie, et ne change pas les accès.','An additional manager sees records, enters, corrects and prepares requests. They do not approve disbursements, loans or seizures, and do not change access.')}</p>
    {waiting>0&&<p><AlertCircle size={15}/> {t('Pour nommer une personne grisée, vérifiez d’abord son e-mail dans Sécurité des membres.','To appoint a greyed-out person, first verify their email in Member security.')}</p>}
    <label className="form-field"><span>{t('Référence de la décision (procès-verbal, date)','Decision reference (minutes, date)')}</span><input name="ref" required minLength={8} maxLength={500}/></label>
    <label className="check-label"><input type="checkbox" name="ok" required/>{t('Cette décision a été prise par l’association.','The association took this decision.')}</label>
    <p>{others?t('Le changement prend effet quand un autre gestionnaire principal le confirme.','The change takes effect once another main manager confirms it.'):t('Aucun autre gestionnaire principal ne peut confirmer : le changement prend effet tout de suite.','No other main manager can confirm: the change takes effect at once.')}</p>
    <button className="button primary" disabled={busy||!changed||!valid}>{others?t('Proposer le changement','Propose the change'):t('Appliquer le changement','Apply the change')}</button>
   </form></details>)}
  {!!s.mandates?.length&&<details><summary>{t('Historique des gestionnaires','Manager history')} · {s.mandates.length}</summary>{[...s.mandates].reverse().map(m=><div key={m.at} className="manager-past"><b>{day(m.at)} · {m.reference}</b>{list(m.holders,m.added)}<small>{t('Proposé par ','Proposed by ')}{name(m.by)} · {m.confirmedBy?t('confirmé par ','confirmed by ')+name(m.confirmedBy):t('sans seconde signature','without a second signature')}</small></div>)}</details>}
 </div>;
}
