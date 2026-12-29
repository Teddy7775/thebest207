'use client';
import {ListOrdered,LockKeyhole,ChevronDown} from 'lucide-react';
import type {Cycle,Member} from '@/lib/domain';
import {turns,swapsClosed} from '@/lib/beneficiary-order';

export default function OrderPanel({cycle,members,lang,day,pick}:{cycle:Cycle;day:string;members:Member[];lang:'fr'|'en';pick?:(identifier:string)=>void}){
 const t=(fr:string,en:string)=>lang==='fr'?fr:en,order=turns(cycle),flagged=order.filter(v=>v.review);
 if(!cycle.drawn)return <p className="paragraph muted padded">{t('L’ordre d’appel sera établi au tirage de début de cycle.','The opening draw will set the roll call order.')}</p>;
 return <details className="turn-panel">
  <summary><ListOrdered size={19}/><strong>{t('Ordre des bénéficiaires','Beneficiary order')} · {order.length} {t('rangs','ranks')}</strong>
   <span>{swapsClosed(cycle,day)?<><LockKeyhole size={14}/>{t('Figé à la 3e tontine','Fixed at meeting 3')}</>:t('Permutations possibles','Swaps possible')}</span>
   {!!flagged.length&&<b>{flagged.length} {t('à confirmer','to verify')} *</b>}<ChevronDown size={16}/>
  </summary>
  <p>{t('L’appel et les cotisations regroupent les rangs d’un même membre à son premier passage.','Roll call and collections group multiple ranks at each member’s first turn.')}</p>
  {cycle.orderSheet&&<p>{t('Source : 3e tontine, feuille ','Source: third ordinary meeting, sheet ')}{cycle.orderSheet}. {flagged.length>0&&t('* Écart avec le tirage initial. À vérifier sur le procès-verbal. Cette liste ne valide aucun versement.','* Differs from the initial draw. Check the minutes. This list does not authorize any payment.')}</p>}
  <ol>{order.map(v=>{const m=members.find(m=>m.id===v.memberId);return <li key={v.rank}><span>#{v.rank}{v.review?' *':''}</span>
   {pick&&m?<button type="button" onClick={()=>pick(m.memberCode||m.id)}>{m.name}</button>:<strong>{m?.name||t('Dossier à vérifier','Check profile')}</strong>}<time>{v.date}</time></li>})}</ol>
 </details>;
}
