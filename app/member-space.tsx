'use client';
import React,{useState} from 'react';
import {CalendarDays,ArrowRight,ChevronRight,ShieldCheck,Wallet,Newspaper,Globe,LockKeyhole,LogOut,FileText,RefreshCw,House,MessagesSquare,Vote} from 'lucide-react';
import {EntrySafety} from './member-security';
import AdmissionPanel from './admission-panel';
import {signOut} from '@/lib/sign-out';
import {activeCycle,businessDay,type State} from '@/lib/domain';
import {pendingSignatures} from '@/lib/elections';
import {person} from '@/lib/interim';
import {turns,ordinary,orderLocked} from '@/lib/beneficiary-order';
type Lang='fr'|'en';
type Common={lang:Lang;toggle:()=>void;reload:()=>void};
type InSpace={lang:Lang;state:State;id:string;go:(p:string)=>void};
const words=(lang:Lang)=>(f:string,e:string)=>lang==='fr'?f:e;
const dateText=(day:string,lang:Lang)=>new Intl.DateTimeFormat(lang==='fr'?'fr-FR':'en-US',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
const brand=<img alt="TheBest237" src="/thebest-logo.png" width={70} height={48}/>;
const footer=<footer className="space-footer"><b>THEBEST237</b> · Together We thrive</footer>;

export function Join({lang,toggle,reload,signedOut,preview,error,loading,explore}:{signedOut:boolean;preview:boolean;error:string;loading:boolean;explore:()=>void}&Common){
 const t=words(lang);
 return <main className="join-space">
 <header>{brand}<div><button className="language" onClick={toggle}><Globe size={16}/>{lang.toUpperCase()}</button>
 {!signedOut&&!loading&&<button className="icon-button" title={t('Déconnexion','Sign out')} aria-label={t('Déconnexion','Sign out')} onClick={()=>signOut('/inscription')}><LogOut size={18}/></button>}</div></header>
 <div className="join-window">
 <aside>
 <div className="join-emblem"><ShieldCheck size={22}/>THEBEST237</div>
 <h2>{t('Votre place dans la communauté.','Your place in the community.')}</h2>
 <p>{t('Retrouvez votre dossier, vos cotisations et vos dates de passage au même endroit.','Find your profile, contributions and scheduled turns in one place.')}</p>
 <ul><li><FileText/>{t('Dossier et demandes de prêt','Profile and loan requests')}</li><li><CalendarDays/>{t('Calendrier et rangs','Calendar and ranks')}</li><li><Newspaper/>{t('Actualités et annonces','News and announcements')}</li></ul>
 </aside>
 <div className="join-body">
 {preview&&<div className="join-preview"><b>{t('Aperçu du bureau · envoi désactivé','Committee preview · submission disabled')}</b><a href="/">{t('Retour','Back')} →</a></div>}
 {error&&<div role="alert" className="notice error">{error} <button className="text-button" onClick={reload}>{t('Réessayer','Retry')}</button></div>}
 <EntrySafety lang={lang}/>{loading?<p role="status">{t('Ouverture de votre espace…','Opening your account…')}</p>:signedOut?<section className="join-form"><h1>{t('Connexion ou inscription','Sign in or register')}</h1>
 <p>{t('Recevez un code de connexion sur votre adresse e-mail personnelle. À votre première visite, indiquez votre identifiant THEBEST237. Le bureau vérifiera votre demande.','Receive a sign-in code at your personal email address. On your first visit, enter your THEBEST237 ID for the committee to verify.')}</p>
 <a className="button primary" href="/connexion?return_to=/inscription"><LockKeyhole size={16}/>{t('Continuer par e-mail','Continue with email')}</a>
 <button className="text-button" onClick={explore}>{t('Explorer la démonstration','Explore the demo')}<ArrowRight size={15}/></button></section>:!error&&<AdmissionPanel lang={lang} demo={false} preview={preview} onUpdated={reload}/>}
 </div></div>{footer}</main>;
}

export function MemberShell({privacy,lang,toggle,reload,state,id,go,page,children}:Common&InSpace&{privacy:React.ReactNode;page:string;children:React.ReactNode}){
 const t=words(lang),unread=state.notices.filter(n=>n.to.includes(id)&&!n.readBy.includes(id)).length;
 const me=person(state,id),duty=me?Object.values(pendingSignatures(state,me)).reduce((a,b)=>a+b,0):0;
 const links=[['portal',House,t('Accueil','Home')],['profile',FileText,t('Mon dossier','My profile')],['calendar',CalendarDays,t('Calendrier','Calendar')],['messages',MessagesSquare,t('Actualités','News')+(unread?' ('+unread+')':'')],['payments',Wallet,t('Paiements','Payments')],['elections',Vote,t('Élections','Elections')+(duty?' ('+duty+')':'')]] as const;
 return <div className="member-space"><header><div>{brand}<b>THEBEST237</b></div>
 <div>{privacy}<button className="icon-button" onClick={reload} aria-label={t('Actualiser','Refresh')}><RefreshCw size={17}/></button>
 <button className="language" onClick={toggle}><Globe size={16}/>{lang.toUpperCase()}</button>
 <button className="icon-button" title={t('Se déconnecter','Sign out')} aria-label={t('Se déconnecter','Sign out')} onClick={()=>signOut()}><LogOut size={18}/></button></div></header>
 <nav>{links.map(([key,Icon,name])=><button key={key} onClick={()=>go(key)} aria-current={page===key?'page':undefined}><Icon size={17}/>{name}</button>)}</nav>
 <main className="content">{children}</main>{footer}</div>;
}

export function MemberAgenda({state,id,lang,go,full=false}:InSpace&{full?:boolean}){
 const t=words(lang),c=activeCycle(state),[filter,set]=useState('all'),day=businessDay(new Date().toISOString(),state.settings.timezone);
 const own=c?turns(c).filter(v=>v.memberId===id):[],all=[...(c?.sessions||[])].sort((a,b)=>a.date.localeCompare(b.date));
 const next=all.find(x=>x.status==='planned'&&x.date>=day),rounds=c?ordinary(c):[];
 const list=all.filter(x=>filter==='all'||(filter==='upcoming'&&x.date>=day&&x.status==='planned')||(filter==='age'&&x.type==='age')||(filter==='mine'&&own.some(v=>v.date===x.date)));
 if(!full)return <section className="member-agenda panel padded">
  <div className="portal-links"><button className="button primary" onClick={()=>{const el=document.getElementById('loan-form');el?.scrollIntoView({block:'start',behavior:'smooth'});el?.querySelector('input')?.focus({preventScroll:true});}}><FileText size={17}/>{t('Demander un prêt','Request a loan')}</button>
  <button className="button secondary" onClick={()=>go('payments')}><Wallet size={17}/>{t('Payer','Pay')}</button>
  <button className="button secondary" onClick={()=>go('messages')}><Newspaper size={17}/>{t('Actualités et annonces','News and announcements')}</button></div>
  <button className="agenda-next" onClick={()=>go('calendar')}><CalendarDays size={24}/><span>{t('Prochaine réunion','Next meeting')} · {c?.name}<strong>{next?(next.type==='age'?'AGE':'Tontine')+' · '+dateText(next.date,lang):t('Voir le calendrier','View calendar')}</strong></span><ChevronRight size={19}/></button>
  <h3>{t('Mes passages','My turns')}</h3><div className="my-ranks">{own.map(v=><span key={v.rank}>#{v.rank} · {dateText(v.date,lang)}{v.review&&<b> · {t('À confirmer','To verify')}</b>}</span>)}</div>
  {!own.length&&<p className="muted">{t('Aucun rang attribué dans le cycle en cours.','No rank assigned for this cycle.')}</p>}
 </section>;
 return <><div className="page-heading"><div><p className="eyebrow">THEBEST237 / {c?.name}</p><h1>{t('Calendrier du cycle','Cycle calendar')}</h1><p>{rounds.length} {t('tontines','ordinary meetings')} · {all.length-rounds.length} AGE {c&&orderLocked(c)&&t(' · Ordre figé après la troisième tontine',' · Order fixed after meeting three')}</p></div></div>
 <div className="member-switch">{[['all',t('Tout','All')],['upcoming',t('À venir','Upcoming')],['mine',t('Mes passages','My turns')],['age','AGE']].map(([key,name])=><button key={key} onClick={()=>set(key)} aria-pressed={filter===key}>{name}</button>)}</div>
 <section className="panel padded">{list.map(x=><div key={x.id} className="cycle-event" data-next={x.id===next?.id}><CalendarDays size={20}/><div><strong>{dateText(x.date,lang)}</strong>
 <p>{x.type==='age'?t('AGE · GOLD et grand remboursement','AGE · GOLD and repayment'):'Tontine '+(rounds.findIndex(y=>y.id===x.id)+1)}{x.id===next?.id?t(' · Prochaine réunion',' · Next meeting'):''}</p></div>
 {own.filter(v=>v.date===x.date).map(v=><b key={v.rank}>{t('Mon rang','My rank')} #{v.rank}{v.review?t(' · À confirmer',' · To verify'):''}</b>)}<span className="status">{x.status==='closed'?t('Clôturée','Closed'):x.date<day?t('Non clôturée','Not closed'):t('Prévue','Scheduled')}</span></div>)}
 {!list.length&&<p>{t('Aucune séance pour cette sélection.','No meetings for this selection.')}</p>}</section></>;
}

export function MemberNews({state,id,lang,read}:{state:State;id:string;lang:Lang;read:(id:string)=>void}){
 const t=words(lang),[filter,set]=useState('all'),day=businessDay(new Date().toISOString(),state.settings.timezone);
 const labels:Record<string,string>={all:t('Tout','All'),news:t('Actualités','News'),announcement:t('Annonces','Announcements'),personal:t('Mes messages','My messages')};
 const entries=state.notices.filter(n=>n.to.includes(id)&&['published','sent'].includes(n.status)&&n.scheduledFor<=day&&(filter==='all'||filter===(n.category||'personal'))).sort((a,b)=>b.scheduledFor.localeCompare(a.scheduledFor)||b.at.localeCompare(a.at));
 return <><div className="page-heading"><h1>{t('Vie de la communauté','Community updates')}</h1></div>
 <div className="member-switch">{Object.entries(labels).map(([key,label])=><button key={key} aria-pressed={key===filter} onClick={()=>set(key)}>{label}</button>)}</div>
 {entries.map(n=><article className="panel padded member-news" key={n.id}><p className="eyebrow">{labels[n.category||'personal']} · {dateText(n.scheduledFor,lang)}</p><h2>{n.subject}</h2><p>{n.body}</p>
 {!n.readBy.includes(id)&&<button className="text-button" onClick={()=>read(n.id)}>{t('Marquer comme lu','Mark as read')}</button>}</article>)}
 {!entries.length&&<p className="panel padded">{t('Aucune publication pour le moment.','No updates yet.')}</p>}</>;
}
