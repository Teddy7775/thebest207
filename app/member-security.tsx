'use client';
import {may,managers} from '@/lib/permissions';
import {signOut} from '@/lib/sign-out';
import React,{useEffect,useRef,useState} from 'react';
import {ShieldCheck,ShieldAlert,LockKeyhole,ArrowRight} from 'lucide-react';
import {canManageIdentity} from '@/lib/access-control';
import {onCouncil} from '@/lib/interim';
import type {Member,State} from '@/lib/domain';

type Language={lang:'fr'|'en'};
const local=(lang:string)=>(fr:string,en:string)=>lang==='fr'?fr:en;
export function SecurityDesk({s,actor,act,busy,go,lang,initial}:Language&{s:State;actor:Member;busy:boolean;act:(a:string,p:any)=>Promise<boolean>;go:(page:string)=>void;initial:string}){
 const t=local(lang),list=s.members.filter(m=>m.active),admin=may(actor,'admin');
 const [selected,pick]=useState(initial),[query,search]=useState(''),[status,filter]=useState('');
 const state=(m:Member)=>m.accessSuspended?'blocked':m.accountLinked?'linked':m.accessVerified&&m.email?'ready':'check';
 const names:Record<string,string>={linked:t('Comptes liés','Linked accounts'),ready:t('Adresses vérifiées','Verified addresses'),check:t('À vérifier','To verify'),blocked:t('Accès suspendus','Suspended')};
 const shown=list.filter(m=>(!status||state(m)===status)&&(m.name+' '+m.memberCode).toLowerCase().includes(query.trim().toLowerCase()));
 const m=shown.find(x=>x.id===selected);
 const shielded=(x:Member)=>managers.includes(x.role)||onCouncil(s,x);
 const canEdit=m&&canManageIdentity(actor,m,may(actor,'members'));
 const recent=s.audit.filter(a=>['secureAccount','admissionDecision','updateMember','decideAdminAccess','verifyIdentity'].includes(a.action)).slice(-8).reverse();
 function decision(target:Member,operation:'verify'|'suspend'|'restore',label:string){
  return <details key={target.id+operation}><summary>{label}</summary>
   <form className="decision-form" onSubmit={async e=>{
    e.preventDefault();const form=e.currentTarget,f=new FormData(form);
    if(await act('secureAccount',{operation,id:target.id,email:f.get('email'),reason:f.get('reason'),confirm:f.has('confirm')})){
     form.reset();form.closest('details')?.removeAttribute('open');
    }
   }}>
   {operation==='verify'?<><p>{t('Confirmez le courriel en personne ou en appelant un numéro déjà connu. Ne vous fiez pas aux seules coordonnées de la demande.','Confirm the email in person or call a number already on record. Do not rely on the application alone.')}</p>
    <label className="form-field">{t('Courriel du compte personnel','Personal account email')}<input type="email" autoComplete="off" name="email" required maxLength={254}/></label></>:<p>{t('Cette opération modifie uniquement l’accès en ligne. Les parts, dettes et écritures sont conservées.','This changes online access only. Shares, debts and entries are preserved.')}</p>}
   <label className="form-field">{t('Motif ou référence de contrôle','Reason or verification reference')}<input required name="reason" minLength={8} maxLength={500}/></label>
   <label className="check-label"><input type="checkbox" required name="confirm"/>{t('Je confirme après vérification : ','I confirm after checking: ')}{target.name} · {target.memberCode}</label>
   <button className="button primary" disabled={busy}>{label}</button></form></details>;
 }
 return <div className="security-desk">
  <div className="cc-row"><b>{t('Registre des accès','Account register')} · {list.length}</b><button className="text-button" onClick={()=>go('admissions')}>{t('Examiner les inscriptions','Review applications')} <ArrowRight size={15}/></button></div>
  <div className="security-metrics">{Object.entries(names).map(([id,label])=><button key={id} aria-pressed={status===id} onClick={()=>{filter(status===id?'':id);pick('');}}><strong>{list.filter(x=>state(x)===id).length}</strong>{label}</button>)}</div>
  <div className="decision-pair"><label className="form-field">{t('Nom ou identifiant','Name or ID')}<input type="search" value={query} onChange={e=>{search(e.target.value);pick('');}}/></label>
  <label className="form-field">{t('Membre','Member')} ({shown.length})<select value={m?.id||''} onChange={e=>pick(e.target.value)}><option value="">{t('Sélectionner','Select')}</option>{shown.map(x=><option key={x.id} value={x.id}>{x.name} · {x.memberCode}</option>)}</select></label></div>
  {m&&<div key={m.id} className="security-record"><b>{m.name} · {m.memberCode}</b><p>{names[state(m)]} · {m.email||t('Courriel non renseigné','No email registered')}</p>
   {canEdit&&!m.accountLinked&&!m.accessSuspended&&decision(m,'verify',t('Vérifier le courriel','Verify email'))}
   {admin&&canEdit&&!shielded(m)&&decision(m,m.accessSuspended?'restore':'suspend',m.accessSuspended?t('Rétablir l’accès','Restore access'):t('Suspendre l’accès','Suspend access'))}
   {admin&&shielded(m)&&m.id!==actor.id&&<p>{t('Le blocage d’un gestionnaire ou d’un fondateur se demande dans « Blocage d’urgence » : trois signatures.','Blocking a manager or a founder is requested under “Emergency block”: three signatures.')}</p>}
   {!canEdit&&<p>{t('Compte protégé ou hors de votre habilitation.','Protected account or outside your permissions.')}</p>}
  </div>}
  {managers.includes(actor.role)&&!!recent.length&&<details><summary>{t('Derniers contrôles d’accès','Recent access checks')}</summary>{recent.map(a=>{
   let info:any={};try{info=JSON.parse(a.detail);}catch{}
   const action=({verify:t('Courriel vérifié','Email verified'),suspend:t('Suspension','Suspension'),restore:t('Rétablissement','Access restored'),admissionDecision:t('Inscription','Registration'),verifyIdentity:t('Identité','Identity'),updateMember:t('Habilitations','Permissions'),decideAdminAccess:t('Mandat','Appointment')} as Record<string,string>)[info.operation||a.action];
   return <p key={a.id}>{a.at.slice(0,10)} · {action} · {s.members.find(x=>x.id===info.id||x.id===info.memberId)?.memberCode||a.id.slice(0,8)} · {s.members.find(x=>x.id===a.actor)?.name}</p>;
  })}</details>}
 </div>;
}

export function EntrySafety({lang}:Language){
 const t=local(lang);
 return <div className="entry-safety"><ShieldCheck size={20}/><div><b>{t('Espace privé','Private space')}</b><p>{t('Votre numéro THEBEST237 identifie votre dossier. Il ne permet pas de se connecter. Le bureau ne vous demandera jamais votre mot de passe ni un code de connexion.','Your THEBEST237 ID identifies your record. It does not sign you in. The committee will never ask for your password or sign-in code.')}</p></div></div>;
}

export function BlockedAccess({lang}:Language){
 const t=local(lang);
 return <div className="join-form"><ShieldAlert size={32}/><h1>{t('Accès indisponible','Access unavailable')}</h1><p>{t('Contactez la présidence par votre canal habituel pour vérifier votre accès. Ne créez pas une seconde adhésion.','Contact the president through your usual channel to check access. Do not create a second membership.')}</p><a className="button secondary" href="/" target="_top">{t('Vérifier à nouveau','Check again')}</a></div>;
}

// Local privacy screen only. Authentication and sign-out belong to the host.
export function usePrivacyScreen(enabled:boolean,lang:string){
 const [hidden,hide]=useState(false),last=useRef(0);
 useEffect(()=>{
  if(!enabled){hide(false);return;}
  if(hidden)return;
  last.current=Date.now();
  const due=()=>Date.now()-last.current>=10*60*1000;
  const input=()=>{if(due())hide(true);else last.current=Date.now();};
  const check=()=>{if(due())hide(true);};
  const events=['pointerdown','keydown','wheel','touchstart'];
  events.forEach(n=>window.addEventListener(n,input,{passive:true,capture:true}));
  document.addEventListener('visibilitychange',check);
  const timer=setInterval(check,5000);
  return ()=>{clearInterval(timer);events.forEach(n=>window.removeEventListener(n,input,true));document.removeEventListener('visibilitychange',check);};
 },[enabled,hidden]);
 useEffect(()=>{
  if(!enabled||!hidden)return;
  const curtain=document.createElement('dialog');
  curtain.className='privacy-dialog';
  const t=local(lang);
  const title=document.createElement('h2');title.textContent=t('Écran masqué','Privacy screen');
  const text=document.createElement('p');text.textContent=t('THEBEST237 · Sur un appareil partagé, déconnectez-vous avant de partir.','THEBEST237 · Sign out before leaving a shared device.');
  const resume=document.createElement('button');resume.className='button primary';resume.textContent=t('Réafficher mon espace','Show my workspace');
  resume.onclick=()=>hide(false);
  const exit=document.createElement('button');exit.onclick=()=>signOut();exit.textContent=t('Se déconnecter','Sign out');exit.className='button secondary';
  for(const el of [title,text,resume,exit])curtain.appendChild(el);document.body.appendChild(curtain);
  curtain.oncancel=e=>e.preventDefault();curtain.showModal();
  return ()=>{curtain.close();curtain.remove();};
 },[hidden,enabled,lang]);
 const label=lang==='fr'?'Masquer mon écran · Automatique après 10 min':'Hide my screen · Automatic after 10 min';
 return enabled&&<button type="button" aria-label={label} title={label} className="icon-button privacy-action" onClick={()=>hide(true)}><LockKeyhole size={17}/></button>;
}
