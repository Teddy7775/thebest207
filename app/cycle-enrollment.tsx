'use client';
import React,{useMemo,useState} from 'react';
import {ArrowLeft,ArrowRight,ArrowUp,Check,CalendarDays,Plus,Search,Save,Trash2,AlertCircle} from 'lucide-react';
import {type State,type Cycle,type CycleInput,activeCycle,cycleParticipants,dateAdd,dateValid,validateCycle,payoutAmount} from '@/lib/domain';
import {CHARTER} from '@/lib/charter';
import {categoryLabel,article28,article28Categories,deviations,followsArticle28,refile,standingFor,parseNames,placeNames,renumber,resize,suggestDates,ticketCount,MAX_CATEGORIES,type Category,type Row,type Standing} from '@/lib/enrollment';

type Props={state:State;editing?:Cycle;day:string;lang:'fr'|'en';save:(action:string,p:any)=>Promise<boolean>;busy:boolean;cancel:()=>void};
function firstSaturday(d:string){return dateAdd(d,(6-new Date(d+'T12:00:00Z').getUTCDay()+7)%7);}
function cycleName(d:string,end:string){return 'Cycle '+d.slice(0,4)+(d.slice(0,4)!==end.slice(0,4)?'–'+end.slice(0,4):'');}
function seed(s:State,day:string,c?:Cycle):CycleInput{
 const previous=activeCycle(s)||s.cycles.at(-1);
 if(c)return {...c,ageDates:c.sessions.filter(x=>x.type==='age').map(x=>x.date),participants:cycleParticipants(s,c).map(m=>({memberId:m.id,shares:m.shares,groups:m.groups}))};
 if(s.cyclePlan)return s.cyclePlan;
 const dates=suggestDates(firstSaturday(previous&&previous.end>=day?dateAdd(previous.end,1):day));
 return {...dates,name:cycleName(dates.start,dates.end),amount:previous?.amount||CHARTER.defaultShare,
 participants:cycleParticipants(s,previous).filter(m=>m.active).map(m=>({memberId:m.id,shares:m.shares,groups:m.groups}))};
}
export default function CycleEnrollment({state:s,editing,day,lang,save,busy,cancel}:Props){
 const t=(f:string,e:string)=>lang==='fr'?f:e,fmt=(n:number)=>new Intl.NumberFormat(lang==='fr'?'fr-FR':'en-US',{currency:'USD',style:'currency',minimumFractionDigits:n%100?2:0}).format(n/100);
 const [initial]=useState(()=>seed(s,day,editing)),[step,set]=useState(0),[search,query]=useState(''),[reference,ref]=useState(''),[accepted,accept]=useState(false);
 const [name,setName]=useState(initial.name),[amount,price]=useState(String(initial.amount/100)),[dates,setDates]=useState({start:initial.start,end:initial.end,ageDates:initial.ageDates});
 const [previous]=useState(()=>[...s.cycles].filter(c=>c.id!==editing?.id&&c.start<initial.start).sort((a,b)=>b.start.localeCompare(a.start))[0]);
 const [categories,setCategories]=useState<Category[]>(()=>initial.categories||(!editing&&!s.cyclePlan?previous?.categories:undefined)||article28Categories());
 const follows=followsArticle28(categories);
 // A saved plan keeps its filing. A new cycle starts from article 28, or from
 // the committee's own categories when it has some.
 const [rows,update]=useState<Row[]>(()=>s.members.filter(m=>m.active).map(m=>{
  const saved=!!editing||!!s.cyclePlan,existing=initial.participants.find(v=>v.memberId===m.id),shares=existing?.shares??m.shares,groups=existing&&(saved||previous?.categories&&!follows)?existing.groups:[];
  const row:Row={memberId:m.id,selected:!!existing,shares:String(shares),groups:Array.from({length:Math.ceil(shares)},(_,i)=>groups[i]&&groups[i]<=categories.length?groups[i]:0),name:m.name,code:m.memberCode||m.id,standing:initial.standings?.[m.id]||standingFor(s,m.id,previous)};
  return follows&&!(saved&&existing)?refile(row):row;
 }));
 const [only,setOnly]=useState(''),[bulk,setBulk]=useState('1'),[list,setList]=useState(''),[into,setInto]=useState(follows?'0':'1'),[since,setSince]=useState<Standing['seniority']>('senior'),[mode,setMode]=useState<'place'|'extra'>('place');
 const [baseline]=useState({id:s.cyclePlan?.id,updated:editing?.id});
 const change=(id:string,fields:Partial<Row>)=>update(prev=>prev.map(m=>m.memberId===id?{...m,...fields}:m));
 const cents=/^\d+(?:\.\d{1,2})?$/.test(amount)?Math.round(Number(amount)*100):0;
 const participants=useMemo(()=>rows.filter(m=>m.selected).map(m=>({memberId:m.memberId,shares:Number(m.shares),groups:m.groups})),[rows]);
 const standings=useMemo(()=>Object.fromEntries(rows.filter(m=>m.selected).map(m=>[m.memberId,m.standing])),[rows]);
 const unknown=follows?rows.filter(m=>m.selected&&!m.standing.seniority&&!m.standing.failed).length:0,apart=follows?deviations(rows):[];
 const stand=(m:Row,v:Partial<Standing>)=>refile({...m,standing:{...m.standing,...v}},true);
 const newMembers=useMemo(()=>rows.filter(m=>m.selected&&m.fresh).map(m=>m.fresh!),[rows]);
 const names=participants.flatMap(p=>p.groups),missing=names.filter(g=>!g).length,label=(g:number)=>categoryLabel(categories,g,lang);
 const roster=useMemo<State>(()=>({...s,members:[...s.members,...newMembers.map(v=>({id:v.key,name:v.name,email:v.email,role:'member' as const,shares:1,groups:[1],active:true,completedCycles:0,joined:day,docs:false,consent:false}))]}),[s,newMembers,day]);
 const total=participants.reduce((n,m)=>n+m.shares,0),perRound=cents*total;
 const review=useMemo(()=>{
  try{return {...validateCycle(roster,{name,...dates,amount:cents,participants,categories,standings},editing?.id,!editing),error:''};}
  catch(e:any){const parts=e.message.split(' | ');return {error:parts[lang==='fr'?0:1]||parts[0],sessions:[],input:null};}
 },[roster,name,dates,cents,participants,categories,standings,editing,lang]);
 function move(i:number){set(i);accept(false);window.scrollTo({top:0});}
 function changeStart(start:string){
  if(!dateValid(start)){setDates({...dates,start,ageDates:[start,...dates.ageDates.slice(1)]});return;}
  const next=suggestDates(start);
  if(name===initial.name||name.startsWith('Cycle ')&&name===cycleName(dates.start,dates.end))setName(cycleName(start,next.end));
  setDates(next);
 }
 const labels=[t('Calendrier','Calendar'),t('Catégories','Categories'),t('Participants','Participants'),t('Vérification','Review')];
 const eligible=review.input&&reference.trim().length>=4&&accepted&&!busy;
 const filtered=rows.filter(m=>(m.name+' '+m.code).toLowerCase().includes(search.trim().toLowerCase())&&(!only||(only==='out'?!m.selected:m.selected&&m.groups.includes(Number(only)))));
 const target=!follows&&into==='0'?'1':into;
 const pasted=useMemo(()=>list.trim()?placeNames(rows,parseNames(list),Number(target),mode,s.members.filter(m=>!m.active).map(m=>m.name),()=>'new-'+crypto.randomUUID()):null,[list,rows,target,mode,s.members]);
 const place=()=>{update(follows?pasted!.rows.map(m=>refile(m)):pasted!.rows);setList('');};
 const restore=()=>{const list=article28Categories();setCategories(list);update(rows.map(m=>refile(m,true)));setInto('0');};
 const setCategory=(i:number,fields:Partial<Category>)=>setCategories(categories.map((c,n)=>n===i?{...c,...fields}:c));
 function raise(i:number){setCategories(categories.map((c,n)=>n===i-1?categories[i]:n===i?categories[i-1]:c));update(renumber(rows,g=>g===i?i+1:g===i+1?i:g));}
 function drop(i:number){setCategories(categories.filter((_,n)=>n!==i));update(renumber(rows,g=>g===i+1?0:g>i+1?g-1:g));setInto('1');setBulk('1');setOnly('');}
 const ages=([['senior',t('Ancien membre','Senior member')],['one',t('Nouveau, un tour fait','New, one cycle done')],['new',t('Nouveau membre','New member')]] as const).map(([v,k])=><option key={v} value={v}>{k}</option>);
 const options=categories.map((_,i)=><option key={i} value={i+1}>{label(i+1)}</option>);
 const reasons={already:t('déjà dans cette catégorie','already in this category'),several:t('a plusieurs noms, à régler dans la liste','has several names, set in the list'),limit:t('20 noms au maximum','20 names at most'),inactive:t('membre inactif, à réactiver dans Membres','inactive member, reactivate in Members')};
 return <section className="cc planner">
 <button type="button" className="text-button" disabled={busy} onClick={cancel}><ArrowLeft size={16}/>{t('Retour au centre','Back to center')}</button>
 <div className="cc-title"><div><p className="eyebrow">{t('PRÉPARATION DU CYCLE','CYCLE SETUP')}</p><h1>{editing?t('Modifier le cycle avant tirage','Edit cycle before draw'):t('Préparer le prochain cycle','Prepare next cycle')}</h1></div></div>
 <div className="cc-tabs">{labels.map((v,i)=><button key={i} aria-pressed={step===i} onClick={()=>move(i)}><span>{i+1}</span>{v}</button>)}</div>
 <div className="cc-grid">
 <section className="panel cc-block">
 {step===0&&<>
 <h2>{t('Dates et montant de référence','Dates and share amount')}</h2>
 <p>{t('Le premier samedi ouvre le cycle. Une séance a lieu tous les 14 jours. Chaque AGE prend la place d’une tontine : ce jour-là, grand remboursement et collecte GOLD.','The first Saturday opens the cycle. There is a meeting every 14 days. Each AGE takes the place of a tontine: loans are repaid and GOLD is collected that day.')}</p>
 <div className="cc-inputs">
 <label>{t('Nom du cycle','Cycle name')}<input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label>
 <label>{t('Cotisation par nom et par tontine (USD)','Contribution per name and per meeting (USD)')}<input value={amount} type="number" step=".01" min=".01" max="1000000" onChange={e=>price(e.target.value)}/></label>
 <label>{t('Début · AGE 1','Start · AGE 1')}<input value={dates.start} type="date" onChange={e=>changeStart(e.target.value)}/></label>
 <label>{t('Fin du cycle','End of cycle')}<input value={dates.end} type="date" min={dates.start} onChange={e=>setDates({...dates,end:e.target.value})}/></label>
 {[1,2].map(i=><label key={i}>AGE {i+1} · {t('grand remboursement','repayment')}<input type="date" min={dates.ageDates[i-1]} max={dates.end} value={dates.ageDates[i]} onChange={e=>setDates({...dates,ageDates:dates.ageDates.map((d,j)=>i===j?e.target.value:d)})}/></label>)}
 </div>
 <p>{t('Changer la date de début recalcule les dates proposées. Ajustez ensuite la fin et les deux AGE.','Changing the start resets the suggested dates. Adjust the end and both assemblies afterwards.')}</p>
 </>}
 {step===1&&<>
 <h2>{t('Catégories du tirage','Draw categories')}</h2>
 <p>{t('Le tirage sort tous les noms de la catégorie 1, puis ceux de la catégorie 2, et ainsi de suite. Une catégorie vide est simplement passée.','The draw takes every name in category 1, then category 2, and so on. An empty category is skipped.')}</p>
 {follows?<p>{t('Ces neuf catégories suivent l’article 28. L’application y classe chaque nom selon l’ancienneté, la présence et les échecs.','These nine categories follow article 28. The app files each name by seniority, attendance and failures.')}</p>:<div className="cc-missing"><b>{t('Catégories modifiées : chaque nom se classe à la main.','Custom categories: each name is filed by hand.')}</b><button type="button" className="button secondary" onClick={restore}>{t('Revenir à l’article 28 et tout reclasser','Return to article 28 and refile everything')}</button></div>}
 <div className="cc-categories">{categories.map((c,i)=>{const n=names.filter(g=>g===i+1).length;return <fieldset key={i}><legend>{t('Catégorie ','Category ')}{i+1} <small>{n} {n>1?t('noms','names'):t('nom','name')}</small></legend>
 <label>{t('Intitulé','Title')}<input value={c.name} maxLength={60} onChange={e=>setCategory(i,{name:e.target.value})}/></label>
 <label>{t('Qui en fait partie (règlement intérieur)','Who belongs here (internal rules)')}<input value={c.rule} maxLength={300} onChange={e=>setCategory(i,{rule:e.target.value})}/></label>
 <span><button type="button" className="icon-button" disabled={!i} onClick={()=>raise(i)} aria-label={t('Tirer plus tôt : catégorie ','Draw earlier: category ')+(i+1)}><ArrowUp size={17}/></button><button type="button" className="icon-button" disabled={categories.length===1} onClick={()=>drop(i)} aria-label={t('Retirer la catégorie ','Remove category ')+(i+1)}><Trash2 size={17}/></button></span></fieldset>;})}</div>
 {categories.length<MAX_CATEGORIES&&<button type="button" className="button secondary" onClick={()=>setCategories([...categories,{name:'',rule:''}])}><Plus size={16}/>{t('Ajouter une catégorie','Add a category')}</button>}
 </>}
 {step===2&&<>
 <h2>{t('Participants au tirage','Draw participants')}</h2>
 <p>{follows?t('Cochez les participants et indiquez leur nombre de noms, leur ancienneté et leur présence. La catégorie se remplit seule ; vous pouvez la changer.','Tick participants, then set their number of names, seniority and attendance. The category fills itself in; you can change it.'):t('Cochez les participants, indiquez leur nombre de noms, puis la catégorie de chaque nom.','Tick participants, set their number of names, then a category for each name.')}</p>
 <details className="cc-add" open={!rows.some(m=>m.selected)}><summary><Plus size={16}/>{t('Ajouter des noms à une catégorie','Add names to a category')}</summary>
 <label>{t('Une personne par ligne. Téléphone et e-mail facultatifs, séparés par une virgule. Vous pouvez coller depuis Excel.','One person per line. Phone and email optional, separated by commas. You can paste from Excel.')}<textarea rows={5} value={list} onChange={e=>setList(e.target.value)} placeholder={t('Awa Exemple, 202 555 0100, awa@example.com','Awa Example, 202 555 0100, awa@example.com')}/></label>
 <div className="cc-inputs"><label>{t('Catégorie','Category')}<select value={target} onChange={e=>setInto(e.target.value)}>{follows&&<option value="0">{t('Automatique, selon l’article 28','Automatic, following article 28')}</option>}{options}</select></label>
 <label>{t('Si la personne est déjà inscrite','If the person already takes part')}<select value={mode} onChange={e=>setMode(e.target.value as 'place'|'extra')}><option value="place">{t('Classer son nom dans cette catégorie','File their name in this category')}</option><option value="extra">{t('Lui ajouter un nom de plus','Give them one more name')}</option></select></label></div>
 {pasted&&<ul className="cc-preview" role="status">{([[pasted.created,t('Nouveaux membres créés','New members created')],[pasted.added,t('Inscrits dans la catégorie','Added to the category')],[pasted.moved,t('Changent de catégorie','Change category')],[pasted.extra,t('Reçoivent un nom de plus','Get one more name')]] as const).filter(([v])=>v.length).map(([v,k])=><li key={k}><b>{v.length} · {k}</b> {v.join(', ')}</li>)}{pasted.skipped.map((v,i)=><li key={'s'+i} data-skip><b>{v.name}</b> {reasons[v.reason]}</li>)}</ul>}
 <button type="button" className="button primary" disabled={!pasted||!(pasted.created.length+pasted.added.length+pasted.moved.length+pasted.extra.length)} onClick={place}>{t('Ajouter à la liste','Add to the list')}</button></details>
 {unknown>0&&<div className="cc-missing"><b>{unknown} {unknown>1?t('personnes sans ancienneté','people without a seniority'):t('personne sans ancienneté','person without a seniority')}</b><select aria-label={t('Ancienneté à donner','Seniority to give')} value={since} onChange={e=>setSince(e.target.value as Standing['seniority'])}>{ages}</select><button type="button" className="button secondary" onClick={()=>update(rows.map(m=>m.selected&&!m.standing.seniority&&!m.standing.failed?refile({...m,standing:{...m.standing,seniority:since}}):m))}>{t('Appliquer à toutes','Apply to all')}</button></div>}
 {missing>0&&!unknown&&<div className="cc-missing"><b>{missing} {missing>1?t('noms sans catégorie','names without a category'):t('nom sans catégorie','name without a category')}</b><select aria-label={t('Catégorie à donner','Category to give')} value={bulk} onChange={e=>setBulk(e.target.value)}>{options}</select><button type="button" className="button secondary" onClick={()=>update(rows.map(m=>m.selected?{...m,groups:m.groups.map(g=>g||Number(bulk))}:m))}>{t('Tous les classer ici','File them all here')}</button></div>}
 <div className="cc-row cc-filter"><label className="search"><Search size={16}/><input placeholder={t('Nom ou identifiant','Name or ID')} value={search} onChange={e=>query(e.target.value)}/></label><select aria-label={t('Afficher','Show')} value={only} onChange={e=>setOnly(e.target.value)}><option value="">{t('Tous les membres','All members')}</option><option value="0">{t('Sans catégorie','No category')}</option>{options}<option value="out">{t('Non participants','Not taking part')}</option></select></div>
 <div className="cc-row"><button type="button" className="text-button" onClick={()=>update(rows.map(x=>({...x,selected:true})))}>{t('Tout cocher','Tick all')}</button><button type="button" className="text-button" onClick={()=>update(rows.map(x=>({...x,selected:false})))}>{t('Tout décocher','Untick all')}</button></div>
 <div className="cc-roster">{filtered.map(m=><div key={m.memberId}>
 <label className="cc-person"><input type="checkbox" checked={m.selected} onChange={e=>change(m.memberId,{selected:e.target.checked})}/><span>{m.name}<small>{m.fresh?t('Nouveau membre','New member')+[m.fresh.phone,m.fresh.email].filter(Boolean).map(v=>' · '+v).join(''):m.code}</small></span></label>
 {m.selected&&<><label>{t('Noms','Names')}<input type="number" value={m.shares} step=".5" min=".5" max="20" onChange={e=>change(m.memberId,follows?refile(resize(m,e.target.value)):resize(m,e.target.value))}/></label>
 {follows&&<div className="cc-standing"><label>{t('Ancienneté','Seniority')}<select value={m.standing.seniority} onChange={e=>change(m.memberId,stand(m,{seniority:e.target.value as Standing['seniority']}))}><option value="">{t('À préciser','To be set')}</option>{ages}</select></label>
 <label className="cc-check"><input type="checkbox" checked={!m.standing.absent} onChange={e=>change(m.memberId,stand(m,{absent:!e.target.checked}))}/>{t('Présent au tirage','At the draw')}</label>
 <label className="cc-check"><input type="checkbox" checked={m.standing.failed} onChange={e=>change(m.memberId,stand(m,{failed:e.target.checked}))}/>{t('2 échecs ou plus','2 failures or more')}</label></div>}
 <div className="cc-tickets">{m.groups.slice(0,ticketCount(m.shares)).map((g,i)=><label key={i} data-empty={!g}>{m.groups.length>1?t('Nom ','Name ')+(i+1)+(i+1>Number(m.shares)?' ('+t('partiel','partial')+')':''):t('Catégorie','Category')}<select value={g} onChange={e=>change(m.memberId,{groups:m.groups.map((v,n)=>n===i?Number(e.target.value):v)})}><option value={0}>{follows&&m.standing.seniority&&!article28(m.standing,i+1)?t('Non prévu : à décider','Not covered: decide'):t('À choisir','Choose')}</option>{options}</select></label>)}</div>
 <small>{fmt(Number(m.shares)*cents)} {t('par tontine','per meeting')} · {fmt(payoutAmount(cents,Number(m.shares)))} {t('à recevoir','to receive')}</small></>}
 {m.fresh&&<button type="button" className="text-button" onClick={()=>update(rows.filter(x=>x.memberId!==m.memberId))}>{t('Retirer','Remove')}</button>}
 </div>)}</div>
 {!filtered.length&&<p>{t('Aucun membre ne correspond.','No matching member.')}</p>}
 </>}
 {step===3&&<>
 <h2>{t('Contrôle avant enregistrement','Review before saving')}</h2>
 <p>{name} · {dates.start} → {dates.end}</p>
 {review.input&&<><details open className="cc-details"><summary>{t('Calendrier proposé','Proposed calendar')} · {review.sessions.length}</summary>
 <div className="cc-dates">{review.sessions.map(x=><span key={x.date} data-age={x.type==='age'}>{x.date} · {x.type==='age'?'AGE · '+t('sans tontine','no tontine'):'Tontine'}</span>)}</div></details>
 <details open className="cc-details"><summary>{t('Noms par catégorie','Names by category')} · {names.length}</summary>
 {[0,...categories.map((_,i)=>i+1)].map(g=>({g,list:participants.flatMap(p=>p.groups.filter(v=>v===g).map(()=>rows.find(m=>m.memberId===p.memberId)!.name))})).filter(v=>v.list.length).map(v=><div key={v.g} className="cc-listing" data-empty={!v.g}><b>{label(v.g)} · {v.list.length}</b><span>{v.list.sort((a,b)=>a.localeCompare(b)).join(', ')}</span></div>)}</details></>}
 {apart.length>0&&<div className="cc-warning" role="status"><AlertCircle size={17}/><span>{t('Classement différent de l’article 28, à confirmer par le bureau : ','Filed differently from article 28, for the committee to confirm: ')}{apart.map(v=>v.name+' ('+t('nom ','name ')+v.nth+' : '+t('catégorie ','category ')+v.group+t(' au lieu de ',' instead of ')+v.expected+')').join(', ')}</span></div>}
 {follows&&<p>{t('Avant d’ouvrir le tirage, mettez à jour les absents du jour et les personnes qui ont échoué deux fois ou plus au dernier cycle. Seuls les échecs enregistrés dans l’application sont cochés d’avance.','Before opening the draw, update who is absent that day and who failed twice or more in the last cycle. Only failures recorded in the app are ticked in advance.')}</p>}
 <label>{t('Référence de décision ou note de préparation','Decision reference or planning note')}<input value={reference} maxLength={500} onChange={e=>ref(e.target.value)} placeholder={t('4 caractères minimum','At least 4 characters')}/></label>
 <label className="cc-check"><input type="checkbox" checked={accepted} onChange={e=>accept(e.target.checked)}/>{editing?t('Je confirme les corrections et la nouvelle validation des règles avant tirage.','I confirm corrections and the need to reapprove rules before the draw.'):t('Je confirme la préparation. L’ouverture et le tirage restent des étapes distinctes.','I confirm this plan. Opening and drawing remain separate steps.')}</label>
 </>}
 {step===3&&missing>0&&!review.error&&<div className="cc-warning" role="status"><AlertCircle size={17}/>{missing} {missing>1?t('noms','names'):t('nom','name')} {t('sans catégorie. Vous pouvez enregistrer la préparation et finir plus tard, mais pas ouvrir le cycle.','without a category. You can save this plan and finish later, but not open the cycle.')}</div>}
 {review.error&&<div className="cc-warning" role="alert"><AlertCircle size={17}/>{review.error}</div>}
 <div className="cc-actions">
 {step>0&&<button disabled={busy} className="button secondary" onClick={()=>move(step-1)}><ArrowLeft size={15}/>{t('Précédent','Back')}</button>}
 {step<3?<button className="button primary" onClick={()=>move(step+1)}>{labels[step+1]}<ArrowRight size={16}/></button>:<button className="button primary" disabled={!eligible} onClick={async()=>{if(!eligible)return;if(await save(editing?'editDraftCycle':'saveCyclePlan',{...review.input,newMembers,reference,planId:baseline.id,id:baseline.updated}))cancel();}}><Save size={16}/>{t('Enregistrer','Save')}</button>}
 </div></section>
 <aside><section className="cc-block panel cc-estimate"><CalendarDays size={22}/><h2>{t('Prévisions du cycle','Cycle forecast')}</h2>
 <p>{participants.length} {t('membres','members')} · {total} {t('noms','names')}</p>
 <dl>{[[t('Par tontine','Each round'),fmt(perRound)],[t('Sur 20 séances','Over 20 rounds'),fmt(perRound*CHARTER.rounds)],[t('Par AGE · GOLD','Each AGE · GOLD'),fmt(participants.length*s.settings.goldPerAge)],[t('Sur 3 AGE · GOLD','Over 3 AGE · GOLD'),fmt(participants.length*s.settings.goldPerAge*CHARTER.assemblies)]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
 <p>{t('Montants attendus, hors encaissements réels et intérêts.','Expected amounts, excluding actual receipts and interest.')}</p>
 {review.input&&<span className="cc-valid"><Check size={16}/>{t('20 tontines et 3 AGE','20 meetings and 3 AGE')}</span>}
 </section></aside>
 </div></section>;
}
