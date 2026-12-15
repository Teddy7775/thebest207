'use client';
import {useEffect,useRef} from 'react';
import {Bell,ArrowRight} from 'lucide-react';
import {pendingAlert} from '@/lib/payments/receipts';
import type {State,Member} from '@/lib/domain';
export default function PaymentAlerts({state,actor,lang,demo,go,reload}:{state:State;actor:Member;lang:'fr'|'en';demo:boolean;go:()=>void;reload:()=>Promise<void>}){const started=useRef(false),finance=['president','treasurer','financial_secretary','investment_director','auditor'].includes(actor?.role),t=(f:string,e:string)=>lang==='fr'?f:e;
 useEffect(()=>{if(demo||!finance||started.current)return;started.current=true;fetch('/api/payments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'process'})}).then(r=>r.ok?reload():undefined).catch(()=>{});},[demo,finance]);
 const alerts=(state.payments||[]).filter(p=>pendingAlert(p,actor?.id));if(!finance||!alerts.length)return null;
 return <div className="notice payment-alert" role="status"><Bell size={22}/><div><strong>{alerts.length} {t('transaction(s) à examiner','transaction(s) to review')}</strong><p>{t('Paiements confirmés, essais ou changements de statut. Consultez leur affectation et l’état des reçus.','Confirmed payments, tests or status changes. Review their allocation and receipt status.')}</p></div><button className="button secondary" onClick={go}>{t('Ouvrir les transactions','Open transactions')}<ArrowRight size={15}/></button></div>;
}
