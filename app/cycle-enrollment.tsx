'use client';
import React,{useMemo,useState} from 'react';
import {ArrowLeft,ArrowRight,Check,CalendarDays,Search,Save,AlertCircle} from 'lucide-react';
import {type State,type Cycle,type CycleInput,activeCycle,cycleParticipants,dateAdd,monthAdd,dateValid,validateCycle,payoutAmount} from '@/lib/domain';
import {CHARTER} from '@/lib/charter';

type Props={state:State;editing?:Cycle;day:string;lang:'fr'|'en';save:(action:string,p:any)=>Promise<boolean>;busy:boolean;cancel:()=>void};
function firstSaturday(d:string){return dateAdd(d,(6-new Date(d+'T12:00:00Z').getUTCDay()+7)%7);}
function cycleName(d:string,end:string){return 'Cycle '+d.slice(0,4)+(d.slice(0,4)!==end.slice(0,4)?'–'+end.slice(0,4):'');}
function defaultDates(start:string){
 // Intervening Saturdays preserve all twenty collection dates within ten months.
 return {start,end:dateAdd(monthAdd(start,CHARTER.months),-1),ageDates:[start,dateAdd(start,91),dateAdd(start,189)]};
}
function seed(s:State,day:string,c?:Cycle):CycleInput{
 const previous=activeCycle(s)||s.cycles.at(-1);
 if(c)return {...c,ageDates:c.sessions.filter(x=>x.type==='age').map(x=>x.date),participants:cycleParticipants(s,c).map(m=>({memberId:m.id,shares:m.shares,groups:m.groups}))};
 if(s.cyclePlan)return s.cyclePlan;
 const dates=defaultDates(firstSaturday(previous&&previous.end>=day?dateAdd(previous.end,1):day));
 return {...dates,name:cycleName(dates.start,dates.end),amount:previous?.amount||CHARTER.defaultShare,
 participants:cycleParticipants(s,previous).filter(m=>m.active).map(m=>({memberId:m.id,shares:m.shares,groups:m.groups}))};
}
export default function CycleEnrollment({state:s,editing,day,lang,save,busy,cancel}:Props){
 const t=(f:string,e:string)=>lang==='fr'?f:e,fmt=(n:number)=>new Intl.NumberFormat(lang==='fr'?'fr-FR':'en-US',{currency:'USD',style:'currency',minimumFractionDigits:n%100?2:0}).format(n/100);
 const [initial]=useState(()=>seed(s,day,editing)),[step,set]=useState(0),[search,query]=useState(''),[reference,ref]=useState(''),[accepted,accept]=useState(false);
 const [name,setName]=useState(initial.name),[amount,price]=useState(String(initial.amount/100)),[dates,setDates]=useState({start:initial.start,end:initial.end,ageDates:initial.ageDates});
 const [rows,update]=useState(()=>s.members.filter(m=>m.active).map(m=>{
  const existing=initial.participants.find(v=>v.memberId===m.id),shares=existing?.shares??m.shares,groups=existing?.groups??m.groups;
  return {memberId:m.id,selected:!!existing,shares:String(shares),groups:Array.from({length:Math.ceil(shares)},(_,i)=>groups[i]||6).join(','),name:m.name,code:m.memberCode||m.id};
 }));
 const [baseline]=useState({id:s.cyclePlan?.id,updated:editing?.id});
 const change=(id:string,fields:Partial<(typeof rows)[number]>)=>update(prev=>prev.map(m=>m.memberId===id?{...m,...fields}:m));
 const cents=/^\d+(?:\.\d{1,2})?$/.test(amount)?Math.round(Number(amount)*100):0;
 const participants=useMemo(()=>rows.filter(m=>m.selected).map(m=>({memberId:m.memberId,shares:Number(m.shares),groups:m.groups.split(',').map(Number)})),[rows]);
 const total=participants.reduce((n,m)=>n+m.shares,0),perRound=cents*total;
 const review=useMemo(()=>{
  try{return {...validateCycle(s,{name,...dates,amount:cents,participants},editing?.id),error:''};}
  catch(e:any){const parts=e.message.split(' | ');return {error:parts[lang==='fr'?0:1]||parts[0],sessions:[],input:null};}
 },[s,name,dates,cents,participants,editing?.id,lang]);
 function move(i:number){set(i);accept(false);window.scrollTo({top:0});}
 function changeStart(start:string){
  if(!dateValid(start)){setDates({...dates,start,ageDates:[start,...dates.ageDates.slice(1)]});return;}
  const next=defaultDates(start);
  if(name===initial.name||name.startsWith('Cycle ')&&name===cycleName(dates.start,dates.end))setName(cycleName(start,next.end));
  setDates(next);
 }
 const labels=[t('Calendrier','Calendar'),t('Reconduction','Renewals'),t('Vérification','Review')];
 const eligible=review.input&&reference.trim().length>=4&&accepted&&!busy;
 const filtered=rows.filter(m=>(m.name+' '+m.code).toLowerCase().includes(search.trim().toLowerCase()));
 return <section className="cc planner">
 <button type="button" className="text-button" disabled={busy} onClick={cancel}><ArrowLeft size={16}/>{t('Retour au centre','Back to center')}</button>
 <div className="cc-title"><div><p className="eyebrow">{t('PRÉPARATION DU CYCLE','CYCLE SETUP')}</p><h1>{editing?t('Modifier le cycle avant tirage','Edit cycle before draw'):t('Préparer le prochain cycle','Prepare next cycle')}</h1></div></div>
 <div className="cc-tabs">{labels.map((v,i)=><button key={i} aria-pressed={step===i} onClick={()=>move(i)}><span>{i+1}</span>{v}</button>)}</div>
 <div className="cc-grid">
 <section className="panel cc-block">
 {step===0&&<>
 <h2>{t('Dates et montant de référence','Dates and share amount')}</h2>
 <p>{t('Le premier samedi ouvre le cycle. Les AGE proposées se placent entre deux tontines pour préserver les 20 séances.','The first Saturday opens the cycle. Suggested assemblies fall between ordinary meetings to preserve all 20 rounds.')}</p>
 <div className="cc-inputs">
 <label>{t('Nom du cycle','Cycle name')}<input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label>
 <label>{t('Une part par séance (USD)','One share per meeting (USD)')}<input value={amount} type="number" step=".01" min=".01" max="1000000" onChange={e=>price(e.target.value)}/></label>
 <label>{t('Début · AGE 1','Start · AGE 1')}<input value={dates.start} type="date" onChange={e=>changeStart(e.target.value)}/></label>
 <label>{t('Fin du cycle','End of cycle')}<input value={dates.end} type="date" min={dates.start} onChange={e=>setDates({...dates,end:e.target.value})}/></label>
 {[1,2].map(i=><label key={i}>AGE {i+1} · {t('grand remboursement','repayment')}<input type="date" min={dates.ageDates[i-1]} max={dates.end} value={dates.ageDates[i]} onChange={e=>setDates({...dates,ageDates:dates.ageDates.map((d,j)=>i===j?e.target.value:d)})}/></label>)}
 </div>
 <p>{t('Changer la date de début recalcule les dates proposées. Ajustez ensuite la fin et les deux AGE.','Changing the start resets the suggested dates. Adjust the end and both assemblies afterwards.')}</p>
 </>}
 {step===1&&<>
 <h2>{t('Engagements des membres','Member commitments')}</h2>
 <p>{t('Les participants du cycle précédent sont présélectionnés. Une personne avec 1,5 part a deux groupes de tirage. Indiquez un groupe de 1 à 9 par nom, séparé par une virgule.','Previous participants are preselected. A person with 1.5 shares has two draw groups. Enter a group from 1 to 9 per share, separated by commas.')}</p>
 <div className="cc-row"><label className="search"><Search size={16}/><input placeholder={t('Nom ou identifiant','Name or ID')} value={search} onChange={e=>query(e.target.value)}/></label><button className="text-button" onClick={()=>update(rows.map(x=>({...x,selected:true})))}>{t('Tous les actifs','All active')}</button></div>
 <div className="cc-roster">{filtered.map(m=><div key={m.memberId}>
 <label className="cc-person"><input type="checkbox" checked={m.selected} onChange={e=>change(m.memberId,{selected:e.target.checked})}/><span>{m.name}<small>{m.code}</small></span></label>
 <label>{t('Parts','Shares')}<input disabled={!m.selected} type="number" value={m.shares} step=".01" min=".01" max="20" onChange={e=>{const val=e.target.value,n=Math.ceil(Number(val));change(m.memberId,{shares:val,...(n>0&&n<=20?{groups:Array.from({length:n},(_,i)=>m.groups.split(',')[i]||6).join(',')}:{})});}}/></label>
 <label>{t('Groupes','Groups')}<input disabled={!m.selected} value={m.groups} maxLength={60} onChange={e=>change(m.memberId,{groups:e.target.value})}/></label>
 <small>{m.selected?fmt(Number(m.shares)*cents)+' × 20 = '+fmt(payoutAmount(cents,Number(m.shares))):'—'}</small>
 </div>)}</div>
 {!filtered.length&&<p>{t('Aucun membre actif correspondant.','No matching active member.')}</p>}
 </>}
 {step===2&&<>
 <h2>{t('Contrôle avant enregistrement','Review before saving')}</h2>
 <p>{name} · {dates.start} → {dates.end}</p>
 {review.input&&<><details open className="cc-details"><summary>{t('Calendrier proposé','Proposed calendar')} · {review.sessions.length}</summary>
 <div className="cc-dates">{review.sessions.map(x=><span key={x.date} data-age={x.type==='age'}>{x.date} · {x.type==='age'?'AGE':'Tontine'}</span>)}</div></details>
 <details className="cc-details"><summary>{t('Participants et engagements par séance','Participants and commitments per meeting')}</summary>
 {participants.map(p=><div key={p.memberId} className="cc-row"><span>{rows.find(m=>m.memberId===p.memberId)?.name} · {p.shares}</span><b>{fmt(cents*p.shares)}</b></div>)}</details></>}
 <label>{t('Référence de décision ou note de préparation','Decision reference or planning note')}<input value={reference} maxLength={500} onChange={e=>ref(e.target.value)} placeholder={t('4 caractères minimum','At least 4 characters')}/></label>
 <label className="cc-check"><input type="checkbox" checked={accepted} onChange={e=>accept(e.target.checked)}/>{editing?t('Je confirme les corrections et la nouvelle validation des règles avant tirage.','I confirm corrections and the need to reapprove rules before the draw.'):t('Je confirme la préparation. L’ouverture et le tirage restent des étapes distinctes.','I confirm this plan. Opening and drawing remain separate steps.')}</label>
 </>}
 {review.error&&<div className="cc-warning" role="alert"><AlertCircle size={17}/>{review.error}</div>}
 <div className="cc-actions">
 {step>0&&<button disabled={busy} className="button secondary" onClick={()=>move(step-1)}><ArrowLeft size={15}/>{t('Précédent','Back')}</button>}
 {step<2?<button className="button primary" onClick={()=>move(step+1)}>{labels[step+1]}<ArrowRight size={16}/></button>:<button className="button primary" disabled={!eligible} onClick={async()=>{if(!eligible)return;if(await save(editing?'editDraftCycle':'saveCyclePlan',{...review.input,reference,planId:baseline.id,id:baseline.updated}))cancel();}}><Save size={16}/>{t('Enregistrer','Save')}</button>}
 </div></section>
 <aside><section className="cc-block panel cc-estimate"><CalendarDays size={22}/><h2>{t('Prévisions du cycle','Cycle forecast')}</h2>
 <p>{participants.length} {t('membres','members')} · {total} {t('parts','shares')}</p>
 <dl>{[[t('Par tontine','Each round'),fmt(perRound)],[t('Sur 20 séances','Over 20 rounds'),fmt(perRound*CHARTER.rounds)],[t('Par AGE · GOLD','Each AGE · GOLD'),fmt(participants.length*s.settings.goldPerAge)],[t('Sur 3 AGE · GOLD','Over 3 AGE · GOLD'),fmt(participants.length*s.settings.goldPerAge*CHARTER.assemblies)]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
 <p>{t('Montants attendus, hors encaissements réels et intérêts.','Expected amounts, excluding actual receipts and interest.')}</p>
 {review.input&&<span className="cc-valid"><Check size={16}/>{t('20 tontines et 3 AGE','20 meetings and 3 AGE')}</span>}
 </section></aside>
 </div></section>;
}
