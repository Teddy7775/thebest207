'use client';
import React from 'react';
import {interestFor} from '@/lib/charter';
import type {Loan} from '@/lib/domain';
type Lang='fr'|'en';
export type InterestMode='withheld'|'added';
export const loanMode=(l:Pick<Loan,'interestMode'>):InterestMode=>l.interestMode==='withheld'?'withheld':'added';
export function modeOptions(lang:Lang){
 const fr=lang==='fr';
 return [{value:'withheld',label:fr?'Intérêts retenus au départ':'Interest withheld upfront'},{value:'added',label:fr?'Intérêts ajoutés à la fin':'Interest added at the end'}];
}
// The three figures a borrower must see before agreeing: received, interest, owed.
export default function LoanTerms({principal,mode,due,lang}:{principal:number;mode:InterestMode;due?:string|null;lang:Lang}){
 const fr=lang==='fr',t=(f:string,e:string)=>fr?f:e;
 if(!Number.isSafeInteger(principal)||principal<=0)return null;
 const fmt=(n:number)=>new Intl.NumberFormat(fr?'fr-FR':'en-US',{style:'currency',currency:'USD'}).format(n/100),v=interestFor(principal,mode);
 const day=due?new Date(due+'T12:00:00Z').toLocaleDateString(fr?'fr-FR':'en-US',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}):'';
 return <div className="loan-preview" role="status"><span>{day?t('À rembourser au plus tard le ','To repay by ')+day:t('À rembourser à la prochaine AGE','To repay at the next AGE')}</span><strong>{fmt(principal+v.interest)}</strong>
 <small>{t('Le membre reçoit','Member receives')} : {fmt(v.netDisbursed)}</small>
 <small>{mode==='withheld'?t('5 % déjà retenus au départ','5% already withheld upfront'):t('5 % compris dans le montant à rembourser','5% included in the amount to repay')} : {fmt(v.withheldInterest+v.interest)}</small></div>;
}
