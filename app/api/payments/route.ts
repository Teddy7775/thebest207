import {signedMember} from '@/lib/admissions';
import {paymentView} from '@/lib/access-control';
import {deliverReceipt,drainReceipts} from '@/lib/payments/delivery';
import { context,json,fail,body,runtime,publicOrigin } from '@/lib/server';
import { check } from '@/lib/domain';
import { paymentConfig,createCheckout } from '@/lib/payments/providers';
import { newPayment,settlePayment } from '@/lib/payments/ledger';
import { mutatePaymentState,reconcilePayment } from '@/lib/payments/service';
export const dynamic='force-dynamic';
export async function GET(){try{const c=await context(),finance=['president','treasurer','auditor','financial_secretary','investment_director'].includes(c.actor.role);return json({config:paymentConfig(runtime()),payments:(c.state.payments||[]).filter(p=>finance||p.memberId===c.actor.id).map(p=>paymentView(p,c.actor))});}catch(e){return fail(e);}}
export async function POST(req:Request){try{
 const input=await body(req),c=await context(),finance=['president','treasurer','financial_secretary'].includes(c.actor.role);
 if(input.action==='process'){check(['president','treasurer','financial_secretary','investment_director','auditor'].includes(c.actor.role),'Accès financier requis.','Finance access required.',403);const cfg=paymentConfig(runtime());const pending=(c.state.payments||[]).filter(p=>p.providerId&&['pending','creating'].includes(p.status)&&cfg[p.provider].configured).slice(0,4);let checked=0;for(const p of pending){try{await reconcilePayment(p.id,true);checked++;}catch{/* keep pending and expose provider check action */}}await drainReceipts(4);return json({checked});}
 if(input.action==='create'){
  check(['stripe','paypal'].includes(input.provider),'Prestataire invalide.','Invalid provider.');const cfg=paymentConfig(runtime()),provider=input.provider as 'stripe'|'paypal';check(cfg[provider].configured&&cfg[provider].kinds.includes(input.kind),'Paiement non activé pour cette catégorie.','Payment not enabled for this category.',503);
  const existing=c.state.payments?.find(p=>p.id===input.id);if(existing)check(existing.createdBy===c.actor.id&&existing.memberId===input.memberId&&existing.amount===input.amount&&existing.kind===input.kind&&existing.provider===provider&&existing.sessionId===(input.sessionId||undefined)&&existing.fineId===(input.fineId||undefined),'Identifiant déjà utilisé pour une autre demande.','Identifier already used for a different request.',409);
  let state=existing?c.state:await mutatePaymentState(s=>{const actor=signedMember(s,c.user);check(actor&&actor.id===c.actor.id,'Accès retiré.','Access revoked.',403);check(!(s.payments||[]).some(p=>p.id===input.id),'Demande concurrente : rechargez.','Concurrent request: reload.',409);const p=newPayment(s,actor,input,provider,cfg.test);s.payments=s.payments||[];s.payments.push(p);return s;});
  let p=state.payments!.find(p=>p.id===input.id)!;if(p.checkoutUrl)return json({payment:paymentView(p,c.actor)});
  const origin=publicOrigin(req),result=await createCheckout(p,runtime(),origin,state.members.find(m=>m.id===p.memberId)?.memberCode||p.memberId);
  state=await mutatePaymentState(s=>{const x=s.payments!.find(q=>q.id===p.id)!;if(!x.providerId){Object.assign(x,result);x.status='pending';x.updatedAt=new Date().toISOString();}return s;});return json({payment:paymentView(state.payments!.find(q=>q.id===p.id)!,c.actor)});
 }
 const payment=c.state.payments?.find(p=>p.id===input.id);check(payment&&(finance||payment.memberId===c.actor.id),'Paiement inaccessible.','Payment inaccessible.',403);
 if(input.action==='receipt'){check(payment.memberId===c.actor.id||finance,'Accès refusé.','Access denied.',403);await deliverReceipt(payment.id);return json({ok:true});}
 if(input.action==='reconcile'){const state=await reconcilePayment(payment.id,true);return json({payment:paymentView(state.payments!.find(p=>p.id===payment.id)!,c.actor)});}
 if(input.action==='settle'){check(finance,'Trésorerie requise.','Treasury required.',403);await reconcilePayment(payment.id);const state=await mutatePaymentState(s=>{const actor=signedMember(s,c.user);check(actor&&actor.id===c.actor.id,'Accès retiré.','Access revoked.',403);return settlePayment(s,actor,payment.id,input.reference);});return json({payment:paymentView(state.payments!.find(p=>p.id===payment.id)!,c.actor)});}
 check(false,'Action inconnue.','Unknown action.');
 }catch(e){return fail(e);}}
