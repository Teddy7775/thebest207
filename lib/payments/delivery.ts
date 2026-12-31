import {readState,runtime} from '../server';
import {mailConfigured,sendMail} from '../mail';
import {mutatePaymentState} from './service';
// Claim before sending, so concurrent webhooks cannot send twice. SMTP cannot deduplicate:
// when acceptance is unknown the receipt goes to manual review instead of being resent.
export async function deliverReceipt(id:string){
 const env=runtime();let claimed=false;
 const state=await mutatePaymentState(s=>{claimed=false;const p=s.payments?.find(p=>p.id===id),r=p?.receipt;if(!p||p.test||!p.credited||!r||['accepted','review'].includes(r.status))return s;
  if(!mailConfigured(env)){r.status='waiting_configuration';return s;}
  const m=s.members.find(m=>m.id===p.memberId);if(!m?.email||!m.active||m.accessSuspended||(!m.userId&&m.accessVerified!==true)){r.status='waiting_address';return s;}
  const now=Date.now();if(r.leaseUntil&&Date.parse(r.leaseUntil)>now)return s;
  if(r.firstAttempt&&now-Date.parse(r.firstAttempt)>23*3600000){r.status='review';r.error='Vérifier l’envoi auprès du prestataire avant une nouvelle tentative. / Check provider delivery before retrying.';return s;}
  r.firstAttempt=r.firstAttempt||new Date(now).toISOString();r.leaseUntil=new Date(now+60000).toISOString();r.to=r.to||m.email;r.from=r.from||env.EMAIL_FROM;r.attempts++;r.status='sending';claimed=true;return s;
 });if(!claimed)return;
 const receipt=state.payments!.find(p=>p.id===id)!.receipt!;
 const sent=await sendMail(env,{from:receipt.from,to:receipt.to!,subject:receipt.subject,text:receipt.text,key:'payment-receipt-'+id});
 const error=sent.accepted?undefined:sent.uncertain?'Confirmation d’envoi indisponible : vérifiez la boîte d’envoi avant de renvoyer. / Delivery confirmation unavailable: check the sending mailbox before resending.':'Envoi refusé par le service e-mail. / Email service rejected delivery.';
 await mutatePaymentState(s=>{const r=s.payments?.find(p=>p.id===id)?.receipt;if(r&&r.status!=='accepted'){r.status=sent.accepted?'accepted':sent.uncertain?'review':'failed';r.providerId=sent.id;r.error=error;r.leaseUntil=undefined;}return s;});
}
export async function drainReceipts(limit=5){const data=await readState();const pending=(data?.state.payments||[]).filter(p=>!p.test&&p.receipt&&!['accepted','review'].includes(p.receipt.status)).slice(0,limit);for(const p of pending)await deliverReceipt(p.id);return pending.length;}
