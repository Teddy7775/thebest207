'use client';
import React,{useEffect,useState} from 'react';
import {Clock,PenLine,ShieldAlert} from 'lucide-react';
import type {Member,State} from '@/lib/domain';
import {duties,dutyNames,eligible,managers,may,type Duty,type Grant} from '@/lib/permissions';
import {blockOpen,openBlocks,seatNames,seatOf,seats} from '@/lib/emergency';
import {onCouncil,person} from '@/lib/interim';

export type Props={s:State;actor:Member&{can?:readonly string[]};lang:'fr'|'en';busy:boolean;act:(a:string,p:Record<string,unknown>)=>Promise<boolean>};
export const tools=(lang:'fr'|'en')=>({
 t:(f:string,e:string)=>lang==='fr'?f:e,
 pick:(v:readonly [string,string])=>v[lang==='fr'?0:1],
 when:(iso:string)=>new Intl.DateTimeFormat(lang==='fr'?'fr-FR':'en-US',{dateStyle:'medium',timeStyle:'short'}).format(new Date(iso))
});
const roleNames:Record<string,[string,string]>={president:['Présidente','President'],investment_director:['Directeur des projets','Project director'],financial_secretary:['Secrétaire financier','Financial secretary'],treasurer:['Trésorerie','Treasurer'],secretary:['Secrétariat','Secretary'],censor:['Censeur','Attendance officer'],auditor:['Contrôle des comptes','Auditor'],member:['Membre','Member']};
// Local wall-clock value expected by <input type="datetime-local">.
const local=(d:Date)=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);

export const endAfter=(from:string,hours:number)=>local(new Date((from?Date.parse(from):Date.now())+hours*36e5));
// Current time, refreshed while the panel is open and never behind the latest record shown.
export function useNow(marks:string[]){
 const [now,setNow]=useState(()=>new Date().toISOString());
 useEffect(()=>{const id=setInterval(()=>setNow(new Date().toISOString()),20000);return ()=>clearInterval(id);},[]);
 return marks.reduce((a,b)=>a>b?a:b,now);
}

export function TemporaryAccess({s,actor,lang,busy,act}:Props){
 const {t,pick,when}=tools(lang),admin=may(actor,'mandates'),now=useNow((s.grants||[]).map(g=>g.at));
 const people=s.members.filter(m=>m.active&&!m.accessSuspended&&m.role!=='member'&&m.id!==actor.id);
 const [memberId,setMember]=useState(''),[chosen,choose]=useState<Duty[]>([]),[from,setFrom]=useState(''),[until,setUntil]=useState(''),[reason,setReason]=useState(''),[sure,setSure]=useState(false);
 const target=people.find(m=>m.id===memberId),name=(id?:string)=>s.members.find(m=>m.id===id)?.name||'—';
 const list=(s.grants||[]).slice().reverse(),ended=(g:Grant)=>!!g.revokedAt||g.until<=now;
 return <section className="access-block"><div className="cc-row"><b><Clock size={16}/> {t('Accès temporaires','Temporary access')}</b><span className="cc-tag">{list.filter(g=>!ended(g)).length}</span></div>
  <p>{admin?t('Vous autorisez une personne à modifier un domaine précis, jusqu’à une heure précise. L’accès s’arrête seul et vous pouvez le retirer avant. Il ne permet jamais de valider sa propre opération.','You allow one person to change a specific area until a specific time. Access ends on its own and you can withdraw it earlier. It never lets anyone approve their own operation.'):t('Le secrétaire financier peut vous confier un domaine pour une durée définie.','The financial secretary can entrust you with an area for a set time.')}</p>
  {list.slice(0,12).map(g=><div className="access-line" key={g.id}><div><b>{name(g.memberId)}</b><small>{g.duties.map(d=>pick(dutyNames[d])).join(' · ')}</small><small>{when(g.from)} → {when(g.revokedAt||g.until)} · {g.reason}</small></div>
   <span className={'status '+(ended(g)?'neutral':g.from>now?'gold':'green')}>{g.revokedAt?t('Retiré','Withdrawn'):ended(g)?t('Terminé','Ended'):g.from>now?t('À venir','Upcoming'):t('En cours','Active')}</span>
   {!ended(g)&&(admin||g.memberId===actor.id)&&<button className="button secondary small" disabled={busy} onClick={()=>act('revokeAccess',{id:g.id})}>{admin?t('Retirer','Withdraw'):t('Rendre','Give back')}</button>}</div>)}
  {!list.length&&<p className="muted">{t('Aucun accès temporaire.','No temporary access.')}</p>}
  {admin&&(people.length?<form className="compact-form" onSubmit={async e=>{e.preventDefault();if(await act('grantAccess',{memberId,duties:chosen,from:from?new Date(from).toISOString():undefined,until:new Date(until).toISOString(),reason,confirm:sure})){setMember('');choose([]);setFrom('');setUntil('');setReason('');setSure(false);}}}>
   <label className="form-field">{t('Personne','Person')}<select name="grant-member" required value={memberId} onChange={e=>{setMember(e.target.value);choose([]);}}><option value="">{t('Choisir','Select')}</option>{people.map(m=><option key={m.id} value={m.id}>{m.name} · {pick(roleNames[m.role])}</option>)}</select></label>
   {target&&<fieldset className="access-duties"><legend>{t('Domaines modifiables','Areas they may change')}</legend>{duties.map(d=>{const standing=d==='market'&&target.role==='investment_director',open=eligible[d].includes(target.role)&&!standing;return <label className="check-label" key={d}><input type="checkbox" name={'grant-'+d} disabled={!open} checked={chosen.includes(d)} onChange={e=>choose(e.target.checked?[...chosen,d]:chosen.filter(v=>v!==d))}/><span>{pick(dutyNames[d])}{!open&&<small> · {standing?t('déjà permanent','already permanent'):t('sa fonction ne lit pas ces données','their role cannot read this data')}</small>}</span></label>;})}</fieldset>}
   <label className="form-field">{t('Début (vide : maintenant)','Start (empty: now)')}<input type="datetime-local" name="grant-from" value={from} onChange={e=>setFrom(e.target.value)}/></label>
   <label className="form-field">{t('Fin','End')}<input type="datetime-local" name="grant-until" required value={until} onChange={e=>setUntil(e.target.value)}/></label>
   <div className="row-actions">{([[4,t('4 heures','4 hours')],[24,t('1 jour','1 day')],[168,t('1 semaine','1 week')]] as const).map(([h,l])=><button type="button" className="button secondary small" key={h} onClick={()=>setUntil(endAfter(from,h))}>{l}</button>)}</div>
   <label className="form-field">{t('Motif','Reason')}<input name="grant-reason" required minLength={8} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <label className="check-label"><input type="checkbox" name="grant-sure" required checked={sure} onChange={e=>setSure(e.target.checked)}/>{t('Je confirme la personne, les domaines et l’heure de fin.','I confirm the person, the areas and the end time.')}</label>
   <button className="button primary" disabled={busy||!chosen.length||!sure}>{t('Accorder l’accès','Grant access')}</button></form>:<p className="notice">{t('Aucun autre responsable n’a encore de fonction.','No other officer has a role yet.')}</p>)}
 </section>;
}

export function EmergencyBlock({s,actor,lang,busy,act}:Props){
 const {t,pick,when}=tools(lang),now=useNow((s.blocks||[]).map(b=>b.at)),me=person(s,actor.id)||actor;
 const [memberId,setMember]=useState(''),[reason,setReason]=useState(''),[sure,setSure]=useState(false);
 const name=(id:string)=>person(s,id)?.name||'—';
 const list=(s.blocks||[]).slice().reverse(),pending=openBlocks(s,now);
 const targets=(s.directory||s.members).filter(m=>m.active&&(m.role!=='member'||onCouncil(s,m)||s.interims?.some(i=>i.status==='active'&&i.memberId===m.id))&&seatOf(s,me,m.id)&&!pending.some(b=>b.targetId===m.id)).sort((a,b)=>Number(managers.includes(b.role))-Number(managers.includes(a.role)));
 const target=targets.find(m=>m.id===memberId),kind=target?.accessSuspended?'unblock':'block';
 return <section className="access-block"><div className="cc-row"><b><ShieldAlert size={16}/> {t('Blocage d’urgence d’un compte','Emergency account block')}</b><span className="cc-tag">{pending.length}</span></div>
  <p>{t('Trois personnes différentes signent, chacune avec son propre compte : la présidente, le directeur des projets et un membre du comité directeur. À la troisième signature, le compte est déconnecté et ne peut plus rien faire. Aucune donnée n’est modifiée. Le rétablissement exige aussi trois signatures.','Three different people sign, each with their own account: the president, the project director and one steering committee member. At the third signature the account is signed out and can do nothing. No record is changed. Restoring access also requires three signatures.')}</p>
  {list.slice(0,8).map(b=>{const open=blockOpen(b,now),mine=b.signatures.some(v=>v.memberId===actor.id),seat=seatOf(s,me,b.targetId),free=!!seat&&!b.signatures.some(v=>v.seat===seat);return <div className="access-line" key={b.id}><div><b>{b.kind==='block'?t('Bloquer','Block'):t('Rétablir','Restore')} : {name(b.targetId)}</b><small>{b.reason}</small>
   <small>{seats.map(x=>{const v=b.signatures.find(v=>v.seat===x);return (v?'✓ ':'○ ')+pick(seatNames[x])+(v?' ('+name(v.memberId)+')':'');}).join(' · ')}</small>{open&&<small>{t('Expire le ','Expires ')}{when(b.until)}</small>}</div>
   <span className={'status '+(b.status==='done'?'green':open?'gold':'neutral')}>{b.status==='done'?t('Appliqué','Applied'):b.status==='withdrawn'?t('Retiré','Withdrawn'):open?b.signatures.length+' / 3':t('Expiré','Expired')}</span>
   {open&&free&&!mine&&<button className="button primary small" disabled={busy} onClick={()=>{if(window.confirm((b.kind==='block'?t('Signer le blocage de ','Sign the block of '):t('Signer le rétablissement de ','Sign the restoration of '))+name(b.targetId)+' ?'))act('signBlock',{id:b.id,confirm:true});}}><PenLine size={14}/>{t('Signer','Sign')}</button>}
   {open&&b.by===actor.id&&<button className="button secondary small" disabled={busy} onClick={()=>act('withdrawBlock',{id:b.id,confirm:true})}>{t('Retirer la demande','Withdraw request')}</button>}</div>;})}
  {targets.length>0&&<details><summary>{t('Ouvrir une demande','Open a request')}</summary><form className="compact-form" onSubmit={async e=>{e.preventDefault();if(await act('requestBlock',{memberId,kind,reason,confirm:sure})){setMember('');setReason('');setSure(false);}}}>
   <label className="form-field">{t('Compte concerné','Account concerned')}<select name="block-member" required value={memberId} onChange={e=>setMember(e.target.value)}><option value="">{t('Choisir','Select')}</option>{targets.map(m=><option key={m.id} value={m.id}>{m.name} · {pick(roleNames[m.role])}{m.accessSuspended?' · '+t('bloqué','blocked'):''}</option>)}</select></label>
   <label className="form-field">{t('Motif','Reason')}<input name="block-reason" required minLength={8} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <label className="check-label"><input type="checkbox" name="block-sure" required checked={sure} onChange={e=>setSure(e.target.checked)}/>{t('Je signe cette demande en mon nom.','I sign this request in my own name.')}</label>
   <p className="meeting-help">{t('Prévenez les deux autres signataires par téléphone. La personne visée ne voit pas la demande tant qu’elle n’est pas appliquée. Sans trois signatures en 72 heures, elle expire.','Call the two other signatories. The person concerned does not see the request until it applies. Without three signatures within 72 hours, it expires.')}</p>
   <button className="button primary" disabled={busy||!target||!sure}>{kind==='unblock'?t('Demander le rétablissement','Request restoration'):t('Demander le blocage','Request the block')}</button></form></details>}
 </section>;
}
