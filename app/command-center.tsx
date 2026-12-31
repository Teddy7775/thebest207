'use client';
import {may,financeReaders,planReaders,registrars} from '@/lib/permissions';
import {pendingSignatures} from '@/lib/elections';
import {currentInterim,person} from '@/lib/interim';
import React,{useMemo,useState} from 'react';
import {ArrowRight,ArrowUpRight,CalendarDays,Check,ChevronRight,ClipboardCheck,Clock,Coins,FolderArchive,Landmark,LockKeyhole,MessagesSquare,RefreshCw,Settings,ShieldCheck,Users,Wallet,Plus,BookOpen,HeartHandshake,ListOrdered,FileSearch,CheckCircle2,AlertCircle,LayoutDashboard,UserPlus,FileText,ReceiptText,Search,Vote} from 'lucide-react';
import {activeCycle,cycleParticipants,closingChecks,editableCycle,type State,type Member,monthAdd,type Cycle} from '@/lib/domain';
import {orderLocked,turns} from '@/lib/beneficiary-order';
import {goldHolding} from '@/lib/gold-operations';
import {followUp} from '@/lib/follow-up';
import {CHARTER as R} from '@/lib/charter';
import CommandActions from './command-actions';
import CycleTakeover from './cycle-takeover';
type Props={permissions:(id:string)=>void;dossierId:string;section:string;selectSection:(v:string)=>void;s:State;actor:Member;lang:'fr'|'en';day:string;demo:boolean;busy:boolean;version:number;emailReady:boolean;go:(page:string)=>void;label:(key:string)=>string;fmt:(value:number)=>string;reload:()=>void;startTrial:()=>void;meet:(id:string)=>void;profile:(id:string)=>void;plan:(edit?:Cycle)=>void;act:(action:string,p:any)=>Promise<boolean>;confirm:(title:string,action:string,p:any,detail:string)=>void};
export default function CommandCenter({permissions,dossierId,section,selectSection,s,actor,lang,day,demo,busy,version,emailReady,go,label,fmt,reload,startTrial,meet,profile,plan,act,confirm}:Props){
 const t=(f:string,e:string)=>lang==='fr'?f:e;
 const date=(d:string)=>new Intl.DateTimeFormat(lang==='fr'?'fr-FR':'en-US',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
 const c=activeCycle(s),roster=c?cycleParticipants(s,c):[],total=roster.reduce((n,m)=>n+m.shares,0),role=actor.role;
 const admin=may(actor,'admin'),cycles=may(actor,'cycles'),manage=planReaders.includes(role),read=financeReaders.includes(role),registrar=registrars.includes(role);
 const planData=manage?s.cyclePlan:undefined;
 const sessions=[...(c?.sessions||[])].sort((a,b)=>a.date.localeCompare(b.date)),rounds=sessions.filter(x=>x.type==='ordinary'),ages=sessions.filter(x=>x.type==='age');
 const open=sessions.filter(x=>x.status==='planned'&&(!c?.sheetReference||x.type!=='ordinary'||x.date>c.sheetReference.through)),past=open.filter(x=>x.date<day),next=open.find(x=>x.date>=day),focus=open.find(x=>x.date===day)||past[0]||next,nextAge=ages.find(x=>x.date>=day&&x.status==='planned');
 const done=sessions.length-open.length,progress=sessions.length?Math.round(done*100/sessions.length):0;
 const locked=!!c&&(orderLocked(c)||day>=monthAdd(c.start,2)),review=c?turns(c).filter(v=>v.review):[];
 const checks=c&&read?closingChecks(s,c):null;
 const counts=useMemo(()=>{
  const dues=read?followUp(s,actor,day):[];
  const late=dues.filter(v=>v.status==='overdue'&&v.timing!=='unknown'),unknown=dues.filter(v=>v.status==='overdue'&&v.timing==='unknown');
  return {late,unknown,gold:read?s.members.filter(m=>m.active&&goldHolding(s,m.id,day)===null).length:0};
 },[s,actor.id,read,day]);
 const [filter,setFilter]=useState(''),[query,setQuery]=useState('');
 const modules=[
  ['dashboard',LayoutDashboard,true],['members',Users,manage||read],['admissions',UserPlus,registrar],
  ['calendar',CalendarDays,true],['sessions',ClipboardCheck,true],['followup',Clock,read],['payments',ReceiptText,read],
  ['market',Coins,read],['gold',Landmark,read],['loans',Coins,read],['credit',FileSearch,read],['cash',Wallet,read],['social',HeartHandshake,read],
  ['messages',MessagesSquare,true],['elections',Vote,true],['archives',FolderArchive,read],['sources',BookOpen,read&&!!s.sourceVersion],
  ['admin',ShieldCheck,true],['settings',Settings,manage||read],['portal',LockKeyhole,true],['profile',FileText,true]
 ] as const;
 const queue:{name:string;value:string;link:()=>void;urgent:boolean}[]=[];
 const add=(name:string,n:number,link:()=>void,urgent=false)=>{if(n>0)queue.push({name,value:String(n),link,urgent});};
 if(c?.takeover&&s.sourceVersion&&!c.takeover.validated&&admin&&!demo)add(t('Reprise du classeur à valider','Workbook awaiting validation'),1,()=>document.getElementById('cc-takeover')?.scrollIntoView({behavior:'smooth'}),true);
 add(t('Séances passées non clôturées','Past meetings still open'),past.length,()=>meet(past[0].id),true);
 add(t('Rangs à rapprocher du tirage','Ranks to reconcile'),review.length,()=>go('command:order'),true);
 if(read){
  add(t('Paiements à rapprocher','Payments to reconcile'),checks?.payments||0,()=>go('payments'),true);
  add(t('Échéances documentées en retard','Documented overdue items'),counts.late.length,()=>go('followup'),true);
  if(may(actor,'market'))add(t('Demandes de prêt à examiner','Loan requests for review'),(s.loanIntentions||[]).filter(v=>['submitted','information'].includes(v.status)).length,()=>go('credit'));
  if(may(actor,'market'))add(t('Prêts et reconductions à valider','Loans and renewals for approval'),s.loans.filter(v=>v.status==='pending'||v.renewal?.status==='pending').length,()=>go('loans'));
  if(may(actor,'countersign'))add(t('Sorties d’argent à autoriser','Disbursements to authorize'),s.proposals.filter(q=>q.status==='pending'&&q.createdBy!==actor.id&&q.memberId!==actor.id).length,()=>go('cash'),true);
  else add(t('Sorties en attente d’autorisation','Disbursements awaiting authorization'),checks?.proposals||0,()=>go('cash'));
  add(t('Avoirs GOLD à vérifier','GOLD holdings to verify'),counts.gold,()=>go('market'));
  add(t('Soldes importés à vérifier','Imported balances to verify'),counts.unknown.length,()=>go('followup'));
 }
 const duty=pendingSignatures(s,person(s,actor.id)||actor),overdue=currentInterim(s);
 add(t('Signature attendue : blocage d’urgence','Signature needed: emergency block'),duty.blocks,()=>go('command:emergency'),true);
 add(t('Signature attendue : intérim du secrétaire financier','Signature needed: acting financial secretary'),duty.interims,()=>go('command:interim'),true);
 add(t('Comité directeur à confirmer','Steering committee to confirm'),duty.council,()=>go('command:council'),true);
 add(t('Vote ouvert : à vous de voter','Voting open: cast your vote'),duty.votes,()=>go('elections'),true);
 add(t('Résultats d’élection à certifier','Election results to certify'),duty.results,()=>go('elections'),true);
 add(t('Passation de pouvoir à signer','Handover to sign'),duty.handovers,()=>go('elections'),true);
 if(overdue?.origin==='college'&&overdue.voteBy!<day&&may(actor,'admin','countersign'))add(t('Élection du secrétaire financier en retard','Financial secretary election overdue'),1,()=>go('elections'),true);
 if(may(actor,'mandates')&&!s.council?.current&&!s.council?.proposed)add(t('Comité directeur à saisir','Steering committee to enter'),1,()=>go('command:council'));
 if(registrar)add(t('Inscriptions en attente','Registration requests'),(s.admissions||[]).filter(r=>r.status==='pending').length,()=>go('admissions'));
 if(may(actor,'mandates'))add(t('Demandes d’accès au bureau','Officer access requests'),(s.adminAccessRequests||[]).filter(r=>r.status==='pending').length,()=>go('admin'));
 const status=!c?t('À ouvrir','Not opened'):c.status==='active'?t('En cours','Active'):c.takeover?t('Reprise à valider','Import pending'):c.rulesAccepted?t('Prêt pour le tirage','Ready for draw'):t('En préparation','Draft');
 const sign=()=>confirm(t('Approuver les règles','Approve rules'),'acceptRules',{confirm:true},t('Confirmez les engagements, le calendrier, les 3 AGE et la répartition des intérêts après décision de l’assemblée.','Confirm commitments, calendar, 3 assemblies and interest split following assembly approval.'));
 const draw=()=>confirm(t('Tirage de l’AGE d’ouverture','Opening assembly draw'),'draw',{},t('Le tirage est unique. Vérifiez les parts et les groupes. Les permutations seront bloquées dès la clôture de la 3e tontine et au plus tard après deux mois.','One draw only. Check shares and groups. Swaps lock when meeting three closes or after two months, whichever comes first.'));
 const title=(!c&&!planData)?t('Ouvrir un cycle','Start a cycle'):c?.name||planData?.name;
 const issues=checks?[['sessions',checks.meetings],['loans',checks.loans],['cash',checks.proposals],['payments',checks.payments],['tontine',checks.balance]] as const:[];
 const closedReady=checks&&issues.every(([,value])=>value===0)&&c?.status==='active';
 const ruleList=[
  [t('Part par séance','Per share per round'),fmt(c?.amount??planData?.amount??R.defaultShare)],
  [t('Bénéfice par part','Payout per share'),fmt((c?.amount??planData?.amount??R.defaultShare)*R.rounds)],
  [t('GOLD par membre et par AGE','GOLD per member per AGE'),fmt(s.settings.goldPerAge)],
  [t('Retenue à la source','Withheld on loan'),R.interest+' %'],
  [t('GOLD au prorata / fonctionnement','Pro rata GOLD / operations'),R.investors+' % / '+R.management+' %'],
  [t('Adhésion / fonds décès','Joining / death assistance'),fmt(R.membership)+' / '+fmt(R.death)],
  [t('Absence injustifiée / retard AGE','Unexcused absence / late AGE'),fmt(R.absence)+' / '+fmt(R.late)],
  [t('Fonctionnement / bureau par cycle','Operations / committee per cycle'),fmt(R.operating)+' / '+fmt(R.bureau)]
 ];
 return <div className="cc">
 <div className="cc-title"><div><p className="eyebrow">THEBEST237 / {t('BUREAU','COMMITTEE')}</p><h1>{t('Centre de commande','Command center')}</h1></div>
 <div className="cc-actions">{!demo&&<button className="button secondary" onClick={reload} disabled={busy}><RefreshCw size={16}/>{t('Actualiser','Refresh')}</button>}
 {cycles&&<button className="button primary" disabled={busy} onClick={()=>plan()}><Plus size={17}/>{planData?t('Modifier la préparation','Edit plan'):t('Préparer un cycle','Plan a cycle')}</button>}</div></div>
 <div className="cc-hero">
 <div><div className="cc-eyeline"><i/>{status}</div><h2>{title}</h2>
 {c?<><p>{date(c.start)} — {date(c.end)}</p>
 <div className="cc-track" aria-label={t('Avancement des séances','Meeting progress')} role="progressbar" aria-valuenow={progress} aria-valuemax={100}>{sessions.map(x=><span key={x.id} title={date(x.date)} data-closed={x.status==='closed'} data-age={x.type==='age'}/>)}</div>
 <small>{done} / {sessions.length} {t('séances clôturées','meetings closed')} · {rounds.length} {t('tontines','rounds')} · {ages.length} AGE</small></>:<p>{t('Préparez les dates et les engagements. Le secrétaire financier ouvre ensuite le cycle et enregistre les règles votées.','Plan dates and contributions. The financial secretary then opens the cycle and records the approved rules.')}</p>}
 </div>
 <div className="cc-focus"><p><CalendarDays size={17}/>{focus?(focus.date===day?t('Séance du jour','Today’s meeting'):past.length?t('Première séance à régulariser','Earliest open meeting'):t('Prochaine séance','Next meeting')):t('Prochaine étape','Next step')}</p>
 <strong>{focus?(focus.type==='age'?'AGE':'Tontine '+(rounds.indexOf(focus)+1))+' · '+date(focus.date):c?t('Bilan du cycle','Cycle review'):t('Reconduction','Renewals')}</strong>
 {focus&&<button onClick={()=>meet(focus.id)}>{t('Ouvrir la feuille','Open meeting sheet')}<ArrowRight size={17}/></button>}
 {!focus&&<button onClick={()=>document.getElementById('cc-cycle')?.scrollIntoView({behavior:'smooth'})}>{t('Voir les étapes','Review steps')}<ArrowRight size={16}/></button>}</div>
 </div>
 {c&&<div className="cc-stats">{([
 [Users,t('Participants','Participants'),String(roster.length),total+' '+t('parts engagées','committed shares'),manage||read?'members':'sessions'],
 [Coins,t('Tontine attendue','Expected round'),fmt(c.amount*total),t('Par séance ordinaire','Per ordinary meeting'),'sessions'],
 [Landmark,t('GOLD attendu','Expected GOLD'),fmt(roster.length*s.settings.goldPerAge),t('Par AGE, hors intérêts','Per AGE, before interest'),read?'gold':'calendar'],
 [CalendarDays,t('Grand remboursement','Repayment day'),nextAge?date(nextAge.date):'—',nextAge?t('Prochaine AGE','Next AGE'):t('Aucune AGE à venir','No upcoming AGE'),'calendar']
 ] as const).map(([Icon,k,v,detail,dest])=><button key={k} onClick={()=>go(dest)}><span><Icon size={17}/>{k}</span><strong>{v}</strong><small>{detail}</small></button>)}</div>}
 <CommandActions key={c?.id||'new'} {...{s,actor,lang,day,section,selectSection,busy,act,fmt,go,permissions,dossierId}}/>
 <div className="cc-grid"><div className="cc-stack">
 <section id="cc-cycle" className="panel cc-block">
 <div className="cc-row"><h2>{t('Pilotage du cycle','Cycle management')}</h2><button className="text-button" onClick={()=>go('calendar')}>{t('Calendrier','Calendar')}<ChevronRight size={15}/></button></div>
 {c&&<>
 <div className="cc-stage"><Users/><div><b>{t('Engagements et calendrier','Commitments and dates')}</b><small>{roster.length} {t('membres','members')} · {total} {t('parts','shares')} · {fmt(c.amount)} / {t('part','share')}</small></div>{cycles&&editableCycle(s,c)?<button className="text-button" onClick={()=>plan(c)}>{t('Modifier','Edit')}</button>:<CheckCircle2/>}</div>
 <div className="cc-stage"><ShieldCheck/><div><b>{t('Validation des règles','Rule approval')}</b><small>{c.rulesAccepted?t('Validées','Approved'):c.takeover?t('Vérifier la reprise du classeur','Verify workbook import'):t('À valider après décision de l’assemblée','To approve after the assembly’s decision')}</small></div>
 {c.rulesAccepted?<CheckCircle2/>:cycles&&!c.takeover?<button className="button secondary small" onClick={sign}>{t('Valider','Approve')}</button>:<Clock/>}</div>
 <div className="cc-stage"><ListOrdered/><div><b>{t('Ordre des bénéficiaires','Beneficiary order')}</b><small>{c.drawn?(locked?t('Ordre verrouillé','Order locked'):t('Permutations encore possibles','Swaps still possible')):t('Tirage unique à partir du ','One draw from ')+date(c.start)}</small></div>
 {!c.drawn&&cycles?<button className="button primary small" disabled={!c.rulesAccepted||day<c.start||busy} onClick={draw}>{t('Tirage','Draw')}</button>:<button className="text-button" onClick={()=>go('calendar')}>{t('Rangs','Ranks')}<ChevronRight size={14}/></button>}</div>
 <div className="cc-stage"><CalendarDays/><div><b>{t('Assemblées et remboursements','Assemblies and repayments')}</b><div className="cc-chips">{ages.map((x,i)=><button key={x.id} onClick={()=>meet(x.id)}>{x.status==='closed'&&<Check size={12}/>}AGE {i+1} · {date(x.date)}</button>)}</div></div></div>
 </>}
 {manage&&<div className="cc-next">
 <div className="cc-row"><b>{t('Prochain cycle','Next cycle')}</b><button className="text-button" disabled={busy||!cycles} onClick={()=>plan()}>{planData?t('Réviser','Edit'):t('Préparer','Plan')}<ArrowRight size={15}/></button></div>
 {planData?<><h3>{planData.name}</h3><p>{date(planData.start)} — {date(planData.end)} · {planData.participants.length} {t('membres','members')} · {fmt(planData.amount)} / {t('part','share')}</p>
 <small>{planData.reference} · {date(planData.updatedAt.slice(0,10))}</small>
 {c?<p>{t('Ouverture possible après clôture du cycle en cours.','Open after closing the current cycle.')}</p>:cycles?<button className="button primary" disabled={busy} onClick={()=>confirm(t('Ouvrir le cycle préparé','Open prepared cycle'),'openCyclePlan',{planId:planData.id},planData.name+' · '+planData.participants.length+' '+t('membres. Les règles devront être validées avant le tirage.','members. Approve the rules before drawing.'))}>{t('Ouvrir le cycle','Open cycle')}</button>:<p>{t('Ouverture réservée au secrétaire financier.','Only the financial secretary can open this cycle.')}</p>}</>:<p>{t('Préparez la reconduction sans modifier les engagements actuels.','Plan renewals without changing current commitments.')}</p>}
 </div>}
 </section>
 {c?.takeover&&!!s.sourceVersion&&!demo&&admin&&<div id="cc-takeover"><CycleTakeover state={s} lang={lang} act={act} startTrial={startTrial} busy={busy}/></div>}
 <section className="panel cc-block">
 <div className="cc-row"><h2>{t('Accès aux rubriques','Workspace directory')}</h2><span className="cc-tag">{label(role)}</span></div>
 <label className="search"><Search size={16}/><input placeholder={t('Rechercher une rubrique…','Find a section…')} value={filter} onChange={e=>setFilter(e.target.value)}/></label>
 <div className="cc-links">{modules.filter(([k,,allowed])=>allowed&&label(k).toLowerCase().includes(filter.trim().toLowerCase())).map(([key,Icon])=><button key={key} onClick={()=>key==='profile'?profile(actor.memberCode||actor.id):go(key)}><Icon size={18}/>{label(key)}<ArrowUpRight size={14}/></button>)}</div>
 </section>
 </div><div className="cc-stack">
 <section className="panel cc-block">
 <div className="cc-row"><h2>{t('À traiter','Action queue')}</h2><span className="cc-tag">{queue.length} {t('rubriques','areas')}</span></div>
 {queue.length===0?<p>{t('Aucune action en attente pour votre rôle.','Nothing pending for your role.')}</p>:queue.map(v=><button className="cc-task" key={v.name} onClick={v.link}><span data-urgent={v.urgent}>{v.value}</span>{v.name}<ChevronRight size={16}/></button>)}
 {read&&<><label className="search"><Search size={16}/><input value={query} placeholder={t('Dossier : nom ou identifiant','Profile: name or ID')} onChange={e=>setQuery(e.target.value)}/></label>
 {!!query.trim()&&s.members.filter(m=>(m.name+' '+m.memberCode).toLowerCase().includes(query.toLowerCase().trim())).slice(0,6).map(m=><button key={m.id} className="cc-task" onClick={()=>profile(m.memberCode||m.id)}>{m.name} · {m.memberCode}<ChevronRight size={14}/></button>)}</>}
 </section>
 <section className="panel cc-block"><div className="cc-row"><h2>{t('Règles de référence','Financial rules')}</h2><LockKeyhole size={16}/></div>
 <dl>{ruleList.map(([key,v])=><div key={key}><dt>{key}</dt><dd>{v}</dd></div>)}</dl>
 {read&&<button className="text-button" onClick={()=>go(admin?'command:credit':'credit')}>{s.creditPolicy?.adoptedAt?t('Politique de crédit validée','Approved credit policy'):t('Politique de crédit à valider','Review credit policy')}<ChevronRight size={15}/></button>}
 </section>
 {checks&&<section id="cc-closing" className="panel cc-block"><h2>{t('Contrôles de clôture','Closing checks')}</h2>
 <p>{t('Séances ouvertes, prêts en cours, décaissements et paiements à régulariser.','Open meetings, outstanding loans, disbursements and unsettled payments.')}</p>
 {issues.map(([id,n])=><button className="cc-task" key={id} onClick={()=>go(id==='tontine'?'cash':id)}>{n?<AlertCircle size={16}/>:<CheckCircle2 size={16}/>} {id==='tontine'?t('Solde tontine','Tontine balance'):label(id)}<b>{id==='tontine'?fmt(n):n}</b></button>)}
 {admin&&<button className="button secondary full" disabled={!closedReady||busy} onClick={()=>confirm(t('Clôturer et archiver','Close and archive'),'closeCycle',{},t('Cette action est définitive. Les rapports seront archivés et le prochain cycle restera en préparation.','This is final. Reports will be archived. The next cycle will stay in planning.'))}><FolderArchive size={16}/>{t('Clôturer et archiver','Close and archive')}</button>}</section>}
 <section className="panel cc-block"><h2>{t('Registre commun','Shared register')}</h2><p>{demo?t('Simulation','Simulation'):t('Révision enregistrée','Saved revision')+' '+version} · {s.archiveIndex.length} {t('cycles archivés','archived cycles')}</p>
 {manage&&<p>{emailReady?t('Envoi d’e-mails configuré','Email configured'):t('Messagerie interne · e-mail à configurer','In-app messages · email setup needed')}</p>}
 {read&&s.audit.length>0&&<details className="cc-details"><summary>{t('Dernières modifications','Recent changes')}</summary>
 {s.audit.slice(-5).reverse().map(a=><div className="cc-audit" key={a.id}><b>{({confirmRank:t('Rang confirmé','Rank confirmed'),swap:t('Permutation','Swap'),resizeCycle:t('Durée modifiée','Duration changed'),setCreditPolicy:t('Politique de crédit','Credit policy'),saveCyclePlan:t('Préparation','Planning'),editDraftCycle:t('Correction du cycle','Cycle correction'),openCyclePlan:t('Ouverture','Opening'),draw:t('Tirage','Draw'),closeCycle:t('Clôture','Closing'),acceptRules:t('Règles approuvées','Rules approved'),receipt:t('Encaissement','Receipt'),message:t('Message','Message'),meetingBatch:t('Feuille de séance','Meeting sheet'),closeSession:t('Clôture de séance','Meeting closed')} as Record<string,string>)[a.action]||label(a.action)}</b><small>{s.members.find(m=>m.id===a.actor)?.name||t('Compte personnel','Personal account')} · {new Date(a.at).toLocaleString(lang==='fr'?'fr-FR':'en-US',{timeZone:s.settings.timezone})}</small></div>)}</details>}
 </section>
 </div></div>
 </div>;
}
