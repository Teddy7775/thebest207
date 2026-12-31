'use client';
import React,{useState} from 'react';
import {Award,CheckCircle2,Handshake,PenLine,UserCheck,Users,Vote} from 'lucide-react';
import type {Member,Role,State} from '@/lib/domain';
import {managers,may} from '@/lib/permissions';
import {COUNCIL_SIGNATURES,currentInterim,interimSeat,onCouncil,openInterims,person,signatory,type InterimSeat} from '@/lib/interim';
import {CERTIFICATIONS,PUBLISH_FROM,elective,handoverPart,mayCertify,mustVote,officeNames,turnout,voteOpen,type Election,type Handover} from '@/lib/elections';
import {EmergencyBlock,endAfter,tools,useNow,type Props} from './access-panel';

const seatLabels:Record<InterimSeat,[string,string]>={president:['Présidente','President'],director:['Directeur des projets','Project director'],council:['Comité directeur','Steering committee']};
const accountNames:Record<string,[string,string]>={tontine:['Tontine','Tontine'],savings:['Épargne','Savings'],gold:['GOLD','GOLD'],interest_pending:['Intérêts à répartir','Interest to distribute'],association:['Fonctionnement','Operations'],death:['Fonds décès','Death fund'],membership_paid:['Adhésions','Membership fees']};
const day=(iso:string,lang:'fr'|'en')=>new Intl.DateTimeFormat(lang==='fr'?'fr-FR':'en-US',{dateStyle:'long',timeZone:'UTC'}).format(new Date(iso.slice(0,10)+'T12:00Z'));
const self=(s:State,actor:Member)=>person(s,actor.id)||actor;
// One checkbox and one button for every decision that needs a written reason.
function Reasoned({label,hint,button,busy,danger,send}:{label:string;hint:string;button:string;busy:boolean;danger?:boolean;send:(text:string)=>Promise<boolean>}){
 const [value,set]=useState(''),[sure,setSure]=useState(false);
 return <form className="compact-form" onSubmit={async e=>{e.preventDefault();if(await send(value)){set('');setSure(false);}}}>
  <label className="form-field">{label}<input required minLength={8} maxLength={500} value={value} onChange={e=>set(e.target.value)}/></label>
  <label className="check-label"><input type="checkbox" required checked={sure} onChange={e=>setSure(e.target.checked)}/>{hint}</label>
  <button className={'button '+(danger?'secondary':'primary')} disabled={busy||!sure}>{button}</button></form>;
}

export function CouncilPanel({s,actor,lang,busy,act}:Props){
 const {t}=tools(lang),current=s.council?.current,proposed=s.council?.proposed,edit=may(actor,'mandates');
 const seated=current?.members.map(m=>m.id)||[],[picked,pick]=useState<string[]>(seated),[query,search]=useState('');
 const people=s.members.filter(m=>m.active&&(m.name+' '+m.memberCode).toLowerCase().includes(query.trim().toLowerCase()));
 const name=(id:string)=>person(s,id)?.name||'—';
 return <section className="access-block"><div className="cc-row"><b><Users size={16}/> {t('Comité directeur (pères fondateurs)','Steering committee (founders)')}</b><span className="cc-tag">{seated.length}</span></div>
  <p>{t('Les membres du comité ne sont pas nommés : ce sont les fondateurs du groupe. Le secrétaire financier saisit la liste, la présidente la confirme. Être au comité ne donne aucun droit de modification ; cela permet de signer un blocage, un intérim ou un résultat d’élection.','Committee members are not appointed: they are the founders. The financial secretary enters the list and the president confirms it. Membership gives no right to change data; it allows signing a block, a stand-in or an election result.')}</p>
  {current?<div className="access-line"><div><b>{current.members.map(m=>name(m.id)).join(', ')||t('Aucun membre confirmé','No confirmed member')}</b><small>{t('Confirmé le ','Confirmed on ')}{day(current.at,lang)} · {current.reference}</small></div></div>:<p className="notice">{t('Aucune liste confirmée : le blocage d’urgence et l’intérim par signatures sont impossibles.','No confirmed list: emergency block and signed stand-in are unavailable.')}</p>}
  {current&&seated.length<COUNCIL_SIGNATURES+1&&<p className="notice">{t('Prévoyez au moins quatre fondateurs en plus de la présidente, du directeur et du secrétaire financier : l’intérim exige trois signatures du comité, sans compter la personne choisie.','Plan for at least four founders besides the president, director and financial secretary: a stand-in needs three committee signatures, not counting the person chosen.')}</p>}
  {proposed&&<div className="access-line"><div><b>{t('Liste proposée','Proposed list')}</b>{proposed.members.map(m=><small key={m.id}>{name(m.id)} · {s.members.find(x=>x.id===m.id)?.email}</small>)}<small>{proposed.reference}</small></div><span className="status gold">{t('À confirmer par la présidente','Awaiting the president')}</span>
   {self(s,actor).role==='president'&&<><button className="button primary small" disabled={busy} onClick={()=>{if(window.confirm(t('Vous confirmez que ces personnes sont les fondateurs et que ces adresses sont les leurs ?','Do you confirm these people are the founders and these addresses are theirs?')))act('decideCouncil',{at:proposed.at,approve:true,confirm:true});}}><PenLine size={14}/>{t('Confirmer','Confirm')}</button>
    <button className="button secondary small" disabled={busy} onClick={()=>act('decideCouncil',{at:proposed.at,approve:false,confirm:true})}>{t('Refuser','Reject')}</button></>}</div>}
  {edit&&<details><summary>{t('Saisir ou modifier la liste','Enter or change the list')}</summary>
   <label className="form-field">{t('Rechercher','Search')}<input type="search" value={query} onChange={e=>search(e.target.value)}/></label>
   <div className="access-duties council-list">{people.map(m=><label className="check-label" key={m.id}><input type="checkbox" name={'council-'+m.id} disabled={!m.email} checked={picked.includes(m.id)} onChange={e=>pick(e.target.checked?[...picked,m.id]:picked.filter(v=>v!==m.id))}/><span>{m.name}<small> · {m.email||t('adresse e-mail à renseigner','email address needed')}</small></span></label>)}</div>
   <Reasoned busy={busy||!picked.length} label={t('Référence (statuts, procès-verbal)','Reference (bylaws, minutes)')} hint={picked.length+' '+t('personnes choisies : je transmets cette liste à la présidente.','people chosen: I send this list to the president.')} button={t('Transmettre la liste','Send the list')} send={reference=>act('proposeCouncil',{members:picked,reference,confirm:true})}/></details>}
 </section>;
}

export function InterimPanel({s,actor,lang,busy,act}:Props){
 const {t,pick,when}=tools(lang),now=useNow((s.interims||[]).map(i=>i.at)),me=self(s,actor),grant=may(actor,'mandates');
 const [memberId,setMember]=useState(''),[from,setFrom]=useState(''),[until,setUntil]=useState(''),[voteBy,setVote]=useState('');
 const active=currentInterim(s,now),planned=(s.interims||[]).some(i=>i.status==='active'&&(!i.until||i.until>now)),requests=openInterims(s,now),directory=(s.directory||s.members).filter(m=>m.active&&!m.accessSuspended&&m.id!==actor.id&&m.role!=='financial_secretary');
 const people=grant?directory.filter(m=>m.role!=='member'||onCouncil(s,m)):directory.filter(m=>!managers.includes(m.role));
 const canAsk=!grant&&['president','investment_director'].includes(me.role)||!grant&&me.role!=='financial_secretary'&&onCouncil(s,me);
 const options=people.map(m=><option key={m.id} value={m.id} disabled={m.accountLinked===false}>{m.name} · {onCouncil(s,m)&&m.role==='member'?t('Comité directeur','Steering committee'):pick(officeNames[m.role])}{m.accountLinked!==false?'':' · '+t('compte non relié','no linked account')}</option>);
 return <section className="access-block"><div className="cc-row"><b><UserCheck size={16}/> {t('Intérim du secrétaire financier','Acting financial secretary')}</b><span className="cc-tag">{active?t('En cours','Active'):t('Aucun','None')}</span></div>
  <p>{t('La personne choisie reçoit la lecture et la modification complètes du secrétaire financier. Elle ne peut ni changer les fonctions, ni confier un accès, ni autoriser une sortie d’argent qu’elle a préparée.','The person chosen receives the full reading and editing rights of the financial secretary. They cannot change roles, lend access or authorize a disbursement they prepared.')}</p>
  {(s.interims||[]).slice().reverse().slice(0,8).map(i=>{const live=active?.id===i.id,open=requests.some(r=>r.id===i.id),seat=open?interimSeat(s,me,i.memberId):undefined,count=(x:InterimSeat)=>i.signatures.filter(v=>v.seat===x);
   const free=!!seat&&!i.signatures.some(v=>v.memberId===actor.id)&&count(seat).length<(seat==='council'?COUNCIL_SIGNATURES:1);
   return <div className="access-line" key={i.id}><div><b>{i.name}</b><small>{i.origin==='delegation'?t('Confié par le secrétaire financier','Entrusted by the financial secretary')+' · '+when(i.from)+' → '+when(i.endedAt||i.until!):t('Décidé par cinq signatures · vote prévu le ','Decided by five signatures · election planned on ')+day(i.voteBy!,lang)}</small><small>{i.reason}</small>
    {i.origin==='college'&&i.signatures.length>0&&<small>{(['president','director','council'] as const).map(x=>(count(x).length>=(x==='council'?COUNCIL_SIGNATURES:1)?'✓ ':'○ ')+pick(seatLabels[x])+(x==='council'?' '+count(x).length+'/3':'')+(count(x).length?' ('+count(x).map(v=>v.name).join(', ')+')':'')).join(' · ')}</small>}
    {open&&<small>{t('Expire le ','Expires ')}{when(i.expires!)}</small>}</div>
    <span className={'status '+(live?'green':open?'gold':'neutral')}>{live?t('En cours','Active'):open?i.signatures.length+' / 5':i.status==='withdrawn'?t('Retiré','Withdrawn'):i.status==='open'?t('Expiré','Expired'):i.status==='active'&&i.from>now?t('À venir','Upcoming'):t('Terminé','Ended')}</span>
    {open&&free&&<button className="button primary small" disabled={busy} onClick={()=>{if(window.confirm(t('Confier l’intérim à ','Entrust the office to ')+i.name+' ?'))act('signInterim',{id:i.id,confirm:true});}}><PenLine size={14}/>{t('Signer','Sign')}</button>}
    {open&&i.by===actor.id&&<button className="button secondary small" disabled={busy} onClick={()=>act('withdrawInterim',{id:i.id,confirm:true})}>{t('Retirer la demande','Withdraw request')}</button>}
    {i.status==='active'&&(!i.until||i.until>now)&&(i.memberId===actor.id||grant&&i.origin==='delegation')&&<button className="button secondary small" disabled={busy} onClick={()=>{if(window.confirm(t('Mettre fin à cet intérim ?','End this stand-in?')))act('endInterim',{id:i.id,confirm:true});}}>{i.memberId===actor.id?t('Rendre l’intérim','Give it back'):t('Mettre fin','End')}</button>}</div>;})}
  {active?.origin==='college'&&active.voteBy!<now.slice(0,10)&&<p className="notice">{t('La date prévue du vote est dépassée. L’intérim continue tant que la passation n’est pas signée.','The planned election date has passed. The stand-in continues until the handover is signed.')}</p>}
  {grant&&!planned&&<details><summary>{t('Confier l’intérim','Entrust the office')}</summary><div className="compact-form">
   <label className="form-field">{t('Personne','Person')}<select name="interim-member" value={memberId} onChange={e=>setMember(e.target.value)}><option value="">{t('Choisir','Select')}</option>{options}</select></label>
   <label className="form-field">{t('Début (vide : maintenant)','Start (empty: now)')}<input type="datetime-local" name="interim-from" value={from} onChange={e=>setFrom(e.target.value)}/></label>
   <label className="form-field">{t('Fin (92 jours au plus)','End (92 days at most)')}<input type="datetime-local" name="interim-until" value={until} onChange={e=>setUntil(e.target.value)}/></label>
   <div className="row-actions">{([[7,t('1 semaine','1 week')],[14,t('2 semaines','2 weeks')],[30,t('30 jours','30 days')]] as const).map(([d,l])=><button type="button" className="button secondary small" key={d} onClick={()=>setUntil(endAfter(from,d*24))}>{l}</button>)}</div>
   <Reasoned busy={busy||!memberId||!until} label={t('Motif','Reason')} hint={t('Je confie toutes mes opérations à cette personne jusqu’à cette date.','I entrust all my operations to this person until that date.')} button={t('Confier l’intérim','Entrust the office')} send={reason=>act('grantInterim',{memberId,from:from?new Date(from).toISOString():undefined,until:new Date(until).toISOString(),reason,confirm:true})}/></div></details>}
  {canAsk&&!requests.length&&active?.origin!=='college'&&<details><summary>{t('Secrétaire financier indisponible : demander un intérim','Financial secretary unavailable: request a stand-in')}</summary><div className="compact-form">
   <p className="meeting-help">{t('Cinq signatures : la présidente, le directeur des projets et trois autres membres du comité directeur, en 72 heures. À la cinquième, le secrétaire financier ne peut plus rien modifier et la personne choisie agit jusqu’à la passation avec son successeur élu.','Five signatures: the president, the project director and three other steering committee members, within 72 hours. At the fifth, the financial secretary can no longer change anything and the person chosen acts until the handover to the elected successor.')}</p>
   <label className="form-field">{t('Personne proposée','Proposed person')}<select name="college-member" value={memberId} onChange={e=>setMember(e.target.value)}><option value="">{t('Choisir','Select')}</option>{options}</select></label>
   <label className="form-field">{t('Date prévue du vote','Planned election date')}<input type="date" name="college-vote" value={voteBy} onChange={e=>setVote(e.target.value)}/></label>
   <Reasoned busy={busy||!memberId||!voteBy} label={t('Motif','Reason')} hint={t('Je signe cette demande en mon nom.','I sign this request in my own name.')} button={t('Ouvrir la demande','Open the request')} send={reason=>act('requestInterim',{memberId,voteBy,reason,confirm:true})}/></div></details>}
 </section>;
}

type Draft={role:Role;candidates:string[]}[];
function PlanForm({s,lang,busy,act,election}:Props&{election?:Election}){
 const {t,pick}=tools(lang),[date,setDate]=useState(election?.date||''),[place,setPlace]=useState(election?.place||'');
 const [offices,set]=useState<Draft>(election?.offices.map(o=>({role:o.role,candidates:o.candidates.map(c=>c.id)}))||[]);
 const people=s.members.filter(m=>m.active&&!m.accessSuspended),change=(role:Role,candidates:string[])=>set(offices.map(o=>o.role===role?{role,candidates}:o));
 return <form className="compact-form" onSubmit={async e=>{e.preventDefault();await act('planElection',{id:election?.id,date,place,offices,confirm:true});}}>
  <label className="form-field">{t('Date du vote','Election date')}<input type="date" name="election-date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
  <label className="form-field">{t('Assemblée ou lieu','Assembly or place')}<input name="election-place" required maxLength={120} value={place} onChange={e=>setPlace(e.target.value)}/></label>
  <fieldset className="access-duties"><legend>{t('Fonctions à élire et candidats','Offices and candidates')}</legend>{elective.map(role=>{const o=offices.find(o=>o.role===role);return <div className="office" key={role}>
   <label className="check-label"><input type="checkbox" name={'office-'+role} checked={!!o} onChange={e=>set(e.target.checked?[...offices,{role,candidates:[]}]:offices.filter(x=>x.role!==role))}/><span>{pick(officeNames[role])}</span></label>
   {o&&<><div className="chips">{o.candidates.map(id=><button type="button" className="button secondary small" key={id} aria-label={t('Retirer ','Remove ')+person(s,id)?.name} onClick={()=>change(role,o.candidates.filter(v=>v!==id))}>{person(s,id)?.name} ×</button>)}</div>
    <select name={'candidate-'+role} aria-label={t('Ajouter un candidat : ','Add candidate: ')+pick(officeNames[role])} value="" onChange={e=>e.target.value&&change(role,[...o.candidates,e.target.value])}><option value="">{t('Ajouter un candidat','Add candidate')}</option>{people.filter(m=>!o.candidates.includes(m.id)).map(m=><option key={m.id} value={m.id}>{m.name} · {m.memberCode}</option>)}</select></>}</div>;})}</fieldset>
  <button className="button primary" disabled={busy||!offices.length}>{election?t('Enregistrer','Save'):t('Programmer l’élection','Schedule the election')}</button></form>;
}
function ResultForm({lang,busy,act,election}:Props&{election:Election}){
 const {t,pick}=tools(lang),count=election.vote&&turnout(election.vote);
 return <form className="compact-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);
  await act('recordResults',{id:election.id,voters:Number(f.get('voters')),reference:f.get('reference'),votes:Object.fromEntries(election.offices.map(o=>[o.role,Object.fromEntries(o.candidates.map(c=>[c.id,Number(f.get(o.role+':'+c.id))]))])),confirm:f.has('sure')});}}>
  {count?<p className="notice">{t('Saisissez seulement les bulletins papier : ','Enter paper ballots only: ')}{count.paper} {t('votants en assemblée. Les','assembly voters. The')} {count.app} {t('votes de l’application s’ajoutent automatiquement et ne s’affichent qu’après cet enregistrement.','app votes are added automatically and appear only after you save.')}</p>:<label className="form-field">{t('Nombre de votants','Number of voters')}<input type="number" name="voters" required min={1} max={1000} defaultValue={election.voters}/></label>}
  {election.offices.map(o=><fieldset className="access-duties" key={o.role}><legend>{pick(officeNames[o.role])}</legend>{o.candidates.map(c=><label className="form-field vote" key={c.id}>{c.name}<input type="number" name={o.role+':'+c.id} required min={0} max={count?count.paper:1000} defaultValue={count?o.paper?.[c.id]??(count.paper?undefined:0):o.votes?.[c.id]} aria-label={t('Voix pour ','Votes for ')+c.name+' · '+pick(officeNames[o.role])}/></label>)}{!o.candidates.length&&<p className="muted">{t('Aucun candidat.','No candidate.')}</p>}</fieldset>)}
  <label className="form-field">{t('Référence du procès-verbal','Minutes reference')}<input name="reference" required minLength={8} maxLength={500} defaultValue={election.reference}/></label>
  <label className="check-label"><input type="checkbox" name="sure" required/>{t('Les voix saisies sont celles du dépouillement.','The votes entered are those counted.')}</label>
  <button className="button primary" disabled={busy}>{t('Enregistrer les résultats','Record results')}</button></form>;
}
const electionStates:Record<Election['status'],[string,string,string]>={planned:['Programmée','Scheduled','gold'],voting:['Vote en cours','Voting','green'],results:['À certifier','To certify','gold'],certified:['Certifiée','Certified','green'],cancelled:['Annulée','Cancelled','neutral']};

const CODE='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(10)),n=>CODE[n%32]).join('');
const kept=(id:string)=>{try{return sessionStorage.getItem('thebest237-ballot-'+id)||'';}catch{return '';}};
function BallotForm({e,lang,busy,act}:Props&{e:Election}){
 const {t,pick}=tools(lang),[code]=useState(newCode);
 return <form className="compact-form ballot" onSubmit={async ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);
  // Kept before sending: the page is redrawn as soon as the vote is saved.
  try{sessionStorage.setItem('thebest237-ballot-'+e.id,code);}catch{}
  await act('castVote',{id:e.id,code,choices:Object.fromEntries(e.offices.map(o=>[o.role,String(f.get('vote-'+o.role)??'x')])),confirm:f.has('sure')});}}>
  {e.offices.map(o=><fieldset className="access-duties" key={o.role}><legend>{pick(officeNames[o.role])}</legend>{[...o.candidates,{id:'',name:t('Vote blanc','Blank vote')}].map(c=><label className="check-label" key={c.id}><input type="radio" name={'vote-'+o.role} value={c.id} required/><span>{c.name}</span></label>)}</fieldset>)}
  <label className="check-label"><input type="checkbox" name="sure" required/>{t('Je vote librement, en mon nom. Ce vote est définitif.','I vote freely, in my own name. This vote is final.')}</label>
  <button className="button primary" disabled={busy}>{t('Voter','Vote')}</button>
  <p className="meeting-help">{t('L’application enregistre que vous avez voté, sans relier votre nom à votre choix.','The app records that you voted, without linking your name to your choice.')}</p></form>;
}
function VoteDesk(props:Props&{e:Election}){
 const {s,e,actor,lang,busy,act}=props,{t,when}=tools(lang),now=useNow([e.vote!.openedAt]),v=e.vote!,open=voteOpen(e,now),count=turnout(v),me=self(s,actor),certifier=mayCertify(s,me,e),desk=e.status==='voting'&&(may(actor,'admin')||certifier);
 const [query,search]=useState(''),own=v.roll[actor.id],code=kept(e.id),name=(id:string)=>person(s,id)?.name||'—';
 const rows=Object.keys(v.roll).filter(id=>name(id).toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>name(a).localeCompare(name(b)));
 return <div className="vote-desk">
  <p>{open?t('Vote dans l’application ouvert jusqu’au ','App voting open until ')+when(v.closesAt):t('Vote dans l’application clos.','App voting closed.')} · {count.app+count.paper} / {count.total} {t('ont voté','have voted')} ({count.app} {t('application','app')}, {count.paper} {t('assemblée','assembly')})</p>
  {own==='app'&&<p className="notice">{t('Votre vote est enregistré.','Your vote is recorded.')} {code&&<>{t('Code de votre bulletin, à noter et à garder pour vous : ','Your ballot code, note it and keep it private: ')}<b className="ballot-code">{code}</b></>}</p>}
  {own==='paper'&&<p className="notice">{t('Vous avez voté en assemblée.','You voted at the assembly.')}</p>}
  {mustVote(e,actor.id,now)&&<BallotForm {...props}/>}
  {desk&&<details><summary>{t('Émargement en assemblée','Assembly voter roll')}</summary><p className="meeting-help">{t('Cochez la personne avant de lui remettre un bulletin papier. Si elle a déjà voté dans l’application, elle ne peut pas voter une seconde fois.','Tick the person before giving them a paper ballot. If they already voted in the app, they cannot vote again.')}</p>
   <label className="form-field">{t('Rechercher un votant','Find a voter')}<input type="search" value={query} onChange={ev=>search(ev.target.value)}/></label>
   <div className="access-duties council-list">{rows.map(id=><label className="check-label" key={id}><input type="checkbox" name={'paper-'+id} disabled={busy||v.roll[id]==='app'} checked={v.roll[id]!==''} onChange={ev=>act('markPaper',{id:e.id,memberId:id,voted:ev.target.checked,confirm:true})}/><span>{name(id)}{v.roll[id]&&<small> · {v.roll[id]==='app'?t('a voté dans l’application','voted in the app'):t('bulletin papier remis','paper ballot given')}</small>}</span></label>)}</div></details>}
  {open&&certifier&&<button className="button secondary" disabled={busy} onClick={()=>{if(window.confirm(t('Clore maintenant le vote dans l’application ? Il ne pourra pas être rouvert.','Close app voting now? It cannot be reopened.')))act('closeVote',{id:e.id,confirm:true});}}>{t('Clore le vote avant l’heure','Close voting early')}</button>}
  {['results','certified'].includes(e.status)&&(v.ballots.length>0?<details><summary>{t('Bulletins de l’application','App ballots')}</summary><p className="meeting-help">{t('Retrouvez votre code et vérifiez que votre choix est bien compté.','Find your code and check that your choice was counted.')}</p><div className="access-duties council-list">{v.ballots.map(b=><small key={b.code}><b className="ballot-code">{b.code}</b> · {e.offices.map(o=>o.candidates.find(c=>c.id===b.choices[o.role])?.name||t('Blanc','Blank')).join(' · ')}</small>)}</div></details>:e.status==='certified'&&count.app>0&&<p className="muted">{t('Moins de ','Fewer than ')}{PUBLISH_FROM} {t('votes dans l’application : les bulletins ne sont pas publiés, pour garder le secret.','app votes: ballots are not published, to keep them secret.')}</p>)}
 </div>;
}
function OpenVote({e,lang,busy,act}:Props&{e:Election}){
 const {t}=tools(lang),[closes,set]=useState(e.date+'T20:00'),[sure,setSure]=useState(false);
 return <details><summary>{t('Ouvrir aussi le vote dans l’application','Also open voting in the app')}</summary><form className="compact-form" onSubmit={async ev=>{ev.preventDefault();await act('openVote',{id:e.id,closesAt:new Date(closes).toISOString(),confirm:sure});}}>
  <p className="meeting-help">{t('Tous les membres actifs pourront voter une seule fois, dans l’application ou sur papier. La liste des votants et les candidats sont alors figés.','Every active member can vote once, in the app or on paper. The voter roll and candidates are then fixed.')}</p>
  <label className="form-field">{t('Clôture du vote dans l’application','App voting closes')}<input type="datetime-local" name="vote-closes" required value={closes} onChange={ev=>set(ev.target.value)}/></label>
  <label className="check-label"><input type="checkbox" name="vote-sure" required checked={sure} onChange={ev=>setSure(ev.target.checked)}/>{t('Les candidats sont définitifs.','The candidates are final.')}</label>
  <button className="button primary" disabled={busy||!sure}>{t('Ouvrir le vote','Open voting')}</button></form></details>;
}
function ElectionCard(props:Props&{e:Election;today:string}){
 const {s,e,today,actor,lang,busy,act}=props,{t,pick}=tools(lang),edit=may(actor,'admin'),me=self(s,actor),now=useNow([e.at]),open=voteOpen(e,now),state=e.status==='voting'&&!open?['Dépouillement','Counting','gold']:electionStates[e.status];
 const cancels=e.status==='planned'?edit:['voting','results'].includes(e.status)&&mayCertify(s,me,e);
 const certify=e.status==='results'&&mayCertify(s,me,e)&&!e.certifications.some(v=>v.memberId===actor.id);
 return <article className="panel padded access-block" data-election={e.status}><div className="cc-row"><h2>{day(e.date,lang)} · {e.place}</h2><span className={'status '+state[2]}>{pick([state[0],state[1]])}</span></div>
  {e.remark&&<p className="notice">{e.remark}</p>}
  {e.offices.map(o=><div className="access-line" key={o.role}><div><b>{pick(officeNames[o.role])}</b>{o.candidates.slice().sort((a,b)=>(o.votes?.[b.id]||0)-(o.votes?.[a.id]||0)).map(c=><small key={c.id} className={c.id===o.winnerId?'elected':''}>{c.id===o.winnerId?'✓ ':''}{c.name}{o.votes?' · '+o.votes[c.id]+' '+t('voix','votes')+(o.paper?' ('+o.paper[c.id]+' '+t('papier','paper')+')':''):''}</small>)}{!o.candidates.length&&<small>{t('Candidats à venir','Candidates to come')}</small>}</div></div>)}
  {e.vote&&e.status!=='cancelled'&&<VoteDesk {...props}/>}
  {e.voters&&<small className="muted">{e.voters} {t('votants','voters')} · {e.reference}</small>}
  {['results','certified'].includes(e.status)&&<p>{t('Certification : ','Certification: ')}{e.certifications.length} / {CERTIFICATIONS}{e.certifications.length?' ('+e.certifications.map(v=>v.name).join(', ')+')':''}</p>}
  {certify&&<><p className="meeting-help">{t('Comparez avec le procès-verbal signé avant de certifier.','Compare with the signed minutes before certifying.')}</p><button className="button primary" disabled={busy} onClick={()=>{if(window.confirm(t('Certifier ces résultats en votre nom ?','Certify these results in your own name?')))act('certifyElection',{id:e.id,recordedAt:e.recordedAt,confirm:true});}}><PenLine size={15}/>{t('Certifier les résultats','Certify the results')}</button>
   <details><summary>{t('Les résultats sont inexacts','The results are wrong')}</summary><Reasoned busy={busy} danger label={t('Ce qu’il faut corriger','What must be corrected')} hint={t('Je renvoie la saisie pour correction.','I return the entry for correction.')} button={t('Renvoyer','Return')} send={reason=>act('rejectResults',{id:e.id,recordedAt:e.recordedAt,reason,confirm:true})}/></details></>}
  {edit&&e.status==='planned'&&<details><summary>{t('Modifier la date ou les candidats','Change date or candidates')}</summary><PlanForm key={JSON.stringify(e.offices)+e.date} {...props} election={e}/></details>}
  {edit&&e.status==='planned'&&e.offices.every(o=>o.candidates.length)&&<OpenVote key={'open'+e.date} {...props}/>}
  {edit&&!open&&['planned','voting','results'].includes(e.status)&&(e.date<=today?<details><summary>{e.status==='results'?t('Corriger les résultats','Correct the results'):t('Saisir les résultats','Enter the results')}</summary><ResultForm key={e.recordedAt||'new'} {...props} election={e}/></details>:<p className="muted">{t('Les résultats se saisissent à partir du jour du vote.','Results can be entered from election day.')}</p>)}
  {cancels&&<details><summary>{t('Annuler cette élection','Cancel this election')}</summary><Reasoned busy={busy} danger label={t('Motif','Reason')} hint={t('Je confirme l’annulation.','I confirm the cancellation.')} button={t('Annuler l’élection','Cancel the election')} send={reason=>act('cancelElection',{id:e.id,reason,confirm:true})}/></details>}
 </article>;
}
function HandoverCard({s,h,actor,lang,busy,act}:Props&{h:Handover}){
 const {t,pick,when}=tools(lang),part=handoverPart(s,self(s,actor),h),money=(n:number)=>new Intl.NumberFormat(lang==='fr'?'fr-FR':'en-US',{style:'currency',currency:'USD'}).format(n/100);
 const parts={outgoing:t('Sortant','Outgoing'),incoming:t('Entrant','Incoming'),absence:t('Absence constatée','Absence recorded')};
 const label=t('Ce qui est remis : caisse, relevés, accès bancaires, documents, dossiers en cours','What is handed over: cash, statements, bank access, documents, pending matters');
 return <article className="panel padded access-block" data-handover={h.status}><div className="cc-row"><h2>{pick(officeNames[h.role])}</h2><span className={'status '+(h.status==='done'?'green':h.status==='open'?'gold':'neutral')}>{h.status==='done'?t('Effectuée','Completed'):h.status==='open'?t('En attente','Pending'):t('Remplacée par une autre élection','Replaced by another election')}</span></div>
  <p><b>{h.outgoing?.name||t('Fonction vacante','Vacant office')}</b> → <b>{h.incoming.name}</b></p>
  {h.signatures.map(v=><div className="access-line" key={v.memberId}><div><b>✓ {parts[v.as]}{v.as==='outgoing'&&v.memberId!==h.outgoing?.id?t(' (par l’intérimaire)',' (by the stand-in)'):''} · {v.name}</b><small>{when(v.at)}</small>{v.note&&<small>{v.note}</small>}</div></div>)}
  {h.balances&&<div className="access-line"><div><b>{t('Soldes enregistrés à la passation','Balances recorded at handover')}</b><small>{Object.entries(h.balances).filter(([,n])=>n).map(([k,n])=>pick(accountNames[k])+' : '+money(n)).join(' · ')||money(0)}</small></div></div>}
  {(part==='incoming'||part==='outgoing')&&<Reasoned busy={busy} label={label} hint={part==='incoming'?t('J’ai reçu et vérifié ces éléments. J’accepte la fonction.','I received and checked these items. I accept the office.'):t('J’ai remis ces éléments à mon successeur.','I handed these items to my successor.')} button={t('Signer la passation','Sign the handover')} send={note=>act('signHandover',{id:h.id,note,confirm:true})}/>}
  {part==='absence'&&<details><summary>{t('Le sortant ne peut pas ou ne veut pas signer','The outgoing officer cannot or will not sign')}</summary><p className="meeting-help">{t('Deux personnes doivent le constater pour remplacer sa signature.','Two people must record it to replace their signature.')}</p><Reasoned busy={busy} danger label={t('Constat','Observation')} hint={t('Je constate cette absence en mon nom.','I record this absence in my own name.')} button={t('Signer le constat','Sign the record')} send={note=>act('signHandover',{id:h.id,note,absence:true,confirm:true})}/></details>}
  {h.status==='open'&&!part&&<p className="muted">{t('La fonction change dès que les signatures sont réunies.','The office changes once the signatures are complete.')}</p>}
 </article>;
}
export function ElectionsPage(props:Props&{today:string;personal?:boolean}){
 const {s,actor,lang,personal}=props,{t}=tools(lang),me=self(s,actor),list=(s.elections||[]).slice().reverse(),handovers=(s.handovers||[]).slice().reverse();
 const running=list.some(e=>['planned','voting','results'].includes(e.status)),edit=may(actor,'admin');
 return <div className="governance"><div className="page-heading"><div><p className="eyebrow">THEBEST237</p><h1>{t('Élections et passation','Elections and handover')}</h1><p>{t('On vote en assemblée, dans l’application, ou les deux à la fois. Chaque membre vote une seule fois.','Vote at the assembly, in the app, or both at once. Each member votes only once.')}</p></div><Vote size={30}/></div>
  <ol className="steps">{[t('Programmer et inscrire les candidats','Schedule and list candidates'),t('Voter, puis saisir les bulletins papier','Vote, then enter the paper ballots'),t('Deux non-candidats certifient','Two non-candidates certify'),t('Sortant et entrant signent la passation','Outgoing and incoming sign the handover')].map(v=><li key={v}><CheckCircle2 size={16}/>{v}</li>)}</ol>
  {personal&&signatory(s,me)&&<section className="panel padded decision-body"><h2>{t('Mes signatures au comité directeur','My steering committee signatures')}</h2><InterimPanel {...props}/><EmergencyBlock {...props}/></section>}
  {edit&&!running&&<section className="panel padded decision-body"><details><summary>{t('Programmer une élection','Schedule an election')}</summary><PlanForm key={list.length} {...props}/></details></section>}
  {handovers.length>0&&<><h2 className="section-title"><Handshake size={19}/> {t('Passations de pouvoir','Handovers')}</h2>{handovers.map(h=><HandoverCard key={h.id} {...props} h={h}/>)}</>}
  <h2 className="section-title"><Award size={19}/> {t('Élections et résultats','Elections and results')}</h2>
  {list.map(e=><ElectionCard key={e.id} {...props} e={e}/>)}
  {!list.length&&<p className="panel padded muted">{t('Aucune élection enregistrée.','No election recorded.')}</p>}
 </div>;
}
