'use client';
import {may,grantActive,registrars,managers} from '@/lib/permissions';
import {openBlocks} from '@/lib/emergency';
import {openInterims,person,signatory} from '@/lib/interim';
import {CouncilPanel,InterimPanel} from './governance';
import {TemporaryAccess,EmergencyBlock} from './access-panel';
import React,{useState} from 'react';
import {CalendarDays,Clock,ListOrdered,ShieldCheck,ShieldAlert,Landmark,SlidersHorizontal,ChevronRight,UserCheck,Users} from 'lucide-react';
import {activeCycle,monthAdd,payoutAmount,type State,type Member} from '@/lib/domain';
import {proposedCreditPolicy} from '@/lib/credit';
import {orderLocked,ordinary,turns} from '@/lib/beneficiary-order';
import {swapImpact} from '@/lib/coordination';
import {SecurityDesk} from './member-security';
import AdminCenter from './admin-center';

type Props={permissions:(id:string)=>void;dossierId:string;s:State;actor:Member;lang:'fr'|'en';day:string;busy:boolean;section:string;selectSection:(v:string)=>void;go:(page:string)=>void;fmt:(value:number)=>string;act:(a:string,p:any)=>Promise<boolean>};
function Policy({s,lang,act,busy}:Props){
 const t=(f:string,e:string)=>lang==='fr'?f:e,policy=s.creditPolicy||proposedCreditPolicy;
 const moneyInput=(f:FormData,k:string)=>Math.round(Number(f.get(k))*100);
 function field(name:string,label:string,value?:number,help?:string){return <label className="form-field" key={name}><span>{label} (USD)</span><input name={name} type="number" required min="0" max="1000000" step="0.01" defaultValue={value==null?'':value/100}/>{help&&<small>{help}</small>}</label>;}
 return <><b>{policy.adoptedAt?t("Décision en vigueur : ","Current decision: ")+policy.reference:t("Proposition à valider","Awaiting approval")}</b><p className="paragraph">{t('Les paramètres initiaux 80 % GOLD / 50 % tontine sont une proposition à faire adopter. La règle « après bénéfice, GOLD disponible uniquement » reste obligatoire, quel que soit le ratio. Un arriéré, une vérification expirée ou un prêt en cours bloque un nouveau déblocage.','The initial 80% GOLD / 50% tontine parameters are a proposal for adoption. “After payout, available GOLD only” remains mandatory at every ratio. Arrears, expired verification or an existing loan block new disbursement.')}</p><form key={policy.id} className="compact-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void act('setCreditPolicy',{goldPercent:Number(f.get('goldPercent')),tontinePercent:Number(f.get('tontinePercent')),validDays:Number(f.get('validDays')),cashReserve:moneyInput(f,'cashReserve'),reference:f.get('reference'),confirm:f.get('confirm')==='on'});}}><div className="verification-grid">{[['goldPercent',t('Couverture GOLD (%)','GOLD coverage (%)'),policy.goldPercent,0,100],['tontinePercent',t('Couverture tontine avant bénéfice (%)','Tontine coverage before payout (%)'),policy.tontinePercent,0,100],['validDays',t('Validité de la vérification (jours)','Verification validity (days)'),policy.validDays,1,90]].map(([name,label,value,min,max]:any)=><label className="form-field" key={name}><span>{label}</span><input name={name} type="number" min={min} max={max} step="1" required defaultValue={value}/></label>)}{field('cashReserve',t('Réserve minimale à conserver en caisse GOLD','Minimum GOLD cash reserve'),policy.cashReserve)}</div><label className="form-field"><span>{t('Référence de la décision / procès-verbal','Decision / meeting minutes reference')}</span><input name="reference" required maxLength={500} /></label><label className="check-label"><input type="checkbox" name="confirm" required/>{t('Je consigne l’adoption explicite de cette politique par le bureau.','I record the committee’s explicit adoption of this policy.')}</label><button className="button primary" disabled={busy}>{t('Adopter ces paramètres','Adopt these parameters')}</button></form></>;
}

export default function CommandActions(props:Props){
 const {s,actor,lang,day,section,selectSection,go,busy,act,fmt}=props;
 const t=(f:string,e:string)=>lang==='fr'?f:e;
 const signs=signatory(s,person(s,actor.id)||actor);
 const c=activeCycle(s),admin=may(actor,'admin'),cycles=may(actor,'cycles');
 const date=(iso:string)=>new Intl.DateTimeFormat(lang==='fr'?'fr-FR':'en-US',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(iso+'T12:00Z'));
 const rounds=c?ordinary(c):[],planned=rounds.filter(x=>x.status==='planned');
 const [left,A]=useState(''),[right,B]=useState(''),[end,setEnd]=useState(c?.end||'');
 const [memberId,pickMember]=useState(props.dossierId);
 const a=planned.find(x=>x.id===left),b=planned.find(x=>x.id===right);
 const expired=!!c&&day>=monthAdd(c.start,2),locked=!!c&&(expired||orderLocked(c)||!!c.callOrder||!!c.takeover);
 const review=c?turns(c).filter(r=>r.review):[];
 const impact=c&&a&&b?swapImpact(c,a.id,b.id):null;
 const name=(id:string)=>s.members.find(m=>m.id===id)?.name||id;
 const list=(x:typeof planned[number])=>x.beneficiaries.map(m=>name(m.memberId)+' · '+fmt(payoutAmount(c!.amount,m.weight))).join(' / ')||t('Aucun versement','No payout');
 const tabs=[
  ['security',ShieldCheck,t('Sécurité des membres','Member security'),registrars.includes(actor.role),s.admissions?.filter(a=>a.status==='pending').length],
  ['order',ListOrdered,t('Ordre de passage','Turn order'),!!c,review.length],
  ['dates',CalendarDays,t('Durée du cycle','Cycle duration'),!!c,0],
  ['credit',Landmark,t('Politique de crédit','Credit policy'),admin,0],
  ['grants',Clock,t('Accès temporaires','Temporary access'),actor.role!=='member',(s.grants||[]).filter(g=>grantActive(s,g,new Date().toISOString())).length],
  ['emergency',ShieldAlert,t('Blocage d’urgence','Emergency block'),signs,openBlocks(s).length],
  ['interim',UserCheck,t('Intérim','Stand-in'),signs,openInterims(s).length],
  ['council',Users,t('Comité directeur','Steering committee'),managers.includes(actor.role),s.council?.proposed?1:0],
  ['access',ShieldCheck,t('Habilitations','Permissions'),true,admin?s.adminAccessRequests?.filter(x=>x.status==='pending').length:0]
 ] as const;
 const active=tabs.find(v=>v[0]===section&&v[3]);
 const last=c?.sessions.map(x=>x.date).sort().at(-1);
 function validate(action:string,data:Record<string,unknown>,disabled=false){
  return <form className="decision-form" key={JSON.stringify(data)} onSubmit={async e=>{
   e.preventDefault();const form=e.currentTarget,f=new FormData(form);
   const value=String(f.get('ref')).trim();
   if(await act(action,{...data,[action==='confirmRank'?'reference':'reason']:value,confirm:f.has('approve')})){
    form.reset();A('');B('');
   }
  }}>
   <label className="form-field"><span>{action==='confirmRank'?t('Référence du procès-verbal','Minutes reference'):t('Motif et référence de la décision','Reason and decision reference')}</span>
   <input name="ref" required minLength={8} maxLength={500}/></label>
   <label className="check-label"><input type="checkbox" required name="approve"/>{action==='confirmRank'?t('Le procès-verbal confirme ce rang, ce membre et cette date.','The minutes confirm this rank, member and date.'):t('Je confirme la décision et ses effets.','I confirm this decision and its effects.')}</label>
   <button className="button primary" disabled={busy||disabled}>{action==='confirmRank'?t('Confirmer ce rang','Confirm rank'):t('Appliquer la décision','Apply decision')}</button>
  </form>;
 }
 return <section className="panel cc-block decisions" id="cc-controls">
  <div className="cc-row"><h2><SlidersHorizontal size={18}/> {t('Décisions du bureau','Committee decisions')}</h2>
   <button className="text-button" onClick={()=>go('command:cycle')}>{t('Ouverture et tirage','Opening and draw')}<ChevronRight size={14}/></button></div>
  <div className="decision-tabs">{tabs.map(([id,Icon,label,show,count])=>show&&<button key={id} aria-expanded={id===section} onClick={()=>selectSection(section===id?'':id)}><Icon size={17}/>{label}{!!count&&<b>{count}</b>}</button>)}</div>
  {active&&<div className="decision-body" data-protect="" key={section}>
   {section==='security'&&registrars.includes(actor.role)&&<SecurityDesk {...{s,actor,lang,act,busy,go}} initial={props.dossierId}/>}
   {section==='access'&&admin&&<div className="cc-row"><label className="form-field"><span>{t('Droits et garanties individuels','Individual permissions and documents')}</span>
    <select value={memberId} onChange={e=>pickMember(e.target.value)}><option value="">{t('Choisir un membre','Choose member')}</option>{s.members.filter(m=>m.active).map(m=><option key={m.id} value={m.id}>{m.name} · {m.memberCode||m.id}</option>)}</select></label>
    <button className="button secondary" disabled={busy||!s.members.some(m=>m.active&&m.id===memberId)} onClick={()=>props.permissions(memberId)}>{t('Examiner les droits','Review permissions')}</button>
   </div>}
   {section==='access'&&<AdminCenter state={s} {...{actor,lang,act,busy}}/>}
   {section==='grants'&&actor.role!=='member'&&<TemporaryAccess {...{s,actor,lang,act,busy}}/>}
   {section==='emergency'&&signs&&<EmergencyBlock {...{s,actor,lang,act,busy}}/>}
   {section==='interim'&&signs&&<InterimPanel {...{s,actor,lang,act,busy}}/>}
   {section==='council'&&managers.includes(actor.role)&&<CouncilPanel {...{s,actor,lang,act,busy}}/>}
   {section==='credit'&&admin&&<><p>{t('Impact : capacité d’emprunt, contrôle des demandes et réserve GOLD. Les prêts déjà comptabilisés sont conservés.','Affects borrowing capacity, application checks and the GOLD reserve. Booked loans are preserved.')}</p><Policy {...props}/></>}
   {section==='dates'&&c&&<>
    <b>{date(c.start)} → {date(c.end)}</b>
    <p>{t('La nouvelle date de fin doit inclure toutes les séances et précéder le prochain cycle. Les dates de collecte, les AGE et les échéances de prêt restent fixes.','The new end must include all meetings and precede the next cycle. Collection dates, assemblies and loan deadlines stay fixed.')}</p>
    {expired||!cycles?<p>{expired?t('Délai de deux mois écoulé.','Two-month window closed.'):t('Modification réservée au secrétaire financier.','Financial secretary only.')}</p>:<>
     <label className="form-field"><span>{t('Nouvelle fin du cycle','New cycle end')}</span><input type="date" min={last} max={monthAdd(c.start,36)} value={end} onChange={e=>setEnd(e.target.value)}/></label>
     {end&&end!==c.end&&(last&&end<last||end>monthAdd(c.start,36)||s.cyclePlan&&end>=s.cyclePlan.start?<p role="alert">{t('Date incompatible avec le calendrier.','Date conflicts with schedule.')}</p>:<><b>{date(c.end)} → {date(end)}</b>{validate('resizeCycle',{end})}</>)}
    </>}
   </>}
   {section==='order'&&c&&<>
    <div className="cc-row"><b>{locked?t('Ordre verrouillé','Order locked'):t('Avant la clôture de la 3ᵉ tontine et avant le ','Before meeting 3 closes and before ')+date(monthAdd(c.start,2))}</b><button className="text-button" onClick={()=>go('calendar')}>{t('Voir les rangs','View ranks')} →</button></div>
    {!!review.length&&<>
     <p>{t('Écarts avec le tirage : vérifier chaque ligne sur le procès-verbal. Une confirmation retire le signalement dans les dossiers et les feuilles, sans modifier les rangs ni les écritures.','Draw discrepancies: check each line against the minutes. Confirmation removes flags in records and sheets without changing ranks or entries.')}</p>
     {review.map(r=><details key={r.rank}><summary>#{r.rank} · {name(r.memberId)} · {date(r.date)}</summary>{cycles&&c.takeover&&orderLocked(c)?validate('confirmRank',{rank:r.rank,date:r.date,memberId:r.memberId,cycleId:c.id}):t('Confirmation par le secrétaire financier après verrouillage.','Financial secretary may confirm after lock.')}</details>)}
    </>}
    {!c.drawn?<button className="text-button" onClick={()=>go('command:cycle')}>{t('Préparer le tirage','Prepare draw')} →</button>:!locked&&cycles&&<>
     <p>{t('Permuter deux séances entières. Les demi-parts restent groupées. Le calendrier, l’appel, les fiches et les rappels en attente suivent les nouvelles dates.','Swap two whole meetings. Half shares stay together. Calendar, roll call, profiles and pending reminders follow the new dates.')}</p>
     <div className="decision-pair">{[left,right].map((v,i)=><label className="form-field" key={i}><span>{t('Séance ','Meeting ')+(i?'B':'A')}</span><select value={v} onChange={e=>(i?B:A)(e.target.value)}><option value="">{t('Choisir une séance','Choose meeting')}</option>{planned.map(x=><option key={x.id} disabled={x.id===(i?left:right)} value={x.id}>{date(x.date)} · {list(x)}</option>)}</select></label>)}</div>
     {a&&b&&<><div className="decision-pair">{[a,b].map(x=><div className="decision-impact" key={x.id}><b>{date(x.date)}</b><small>{list(x)}</small>→ {list(x===a?b:a)}</div>)}</div>
     {!!impact?.shortfall&&<p role="alert">{t('En validant, vous acceptez un report négatif estimé à ','Approval accepts a projected negative carry of ')}{fmt(impact.shortfall)} · {date(impact.date)}</p>}
     {validate('swap',{a:a.id,b:b.id,acceptNegative:!!impact?.shortfall},false)}</>}
    </>}
   </>}
  </div>}
 </section>;
}
