import {readState,runtime} from '../server';
import {mutatePaymentState} from './service';
// Claim before sending. A stable payload and provider idempotency key protect concurrent/repeated webhook delivery.
export async function deliverReceipt(id:string){
 const env=runtime();let claimed=false;
 const state=await mutatePaymentState(s=>{claimed=false;const p=s.payments?.find(p=>p.id===id),r=p?.receipt;if(!p||p.test||!p.credited||!r||['accepted','review'].includes(r.status))return s;
  if(!env.RESEND_API_KEY||!env.EMAIL_FROM){r.status='waiting_configuration';return s;}
  const m=s.members.find(m=>m.id===p.memberId);if(!m?.email||!m.active||m.accessSuspended||(!m.userId&&m.accessVerified!==true)){r.status='waiting_address';return s;}
  const now=Date.now();if(r.leaseUntil&&Date.parse(r.leaseUntil)>now)return s;
  if(r.firstAttempt&&now-Date.parse(r.firstAttempt)>23*3600000){r.status='review';r.error='Vérifier l’envoi auprès du prestataire avant une nouvelle tentative. / Check provider delivery before retrying.';return s;}
  r.firstAttempt=r.firstAttempt||new Date(now).toISOString();r.leaseUntil=new Date(now+60000).toISOString();r.to=r.to||m.email;r.from=r.from||env.EMAIL_FROM;r.attempts++;r.status='sending';claimed=true;return s;
 });if(!claimed)return;
 const receipt=state.payments!.find(p=>p.id===id)!.receipt!;let accepted=false,providerId:string|undefined,error:string|undefined;
 try{const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'payment-receipt-'+id},body:JSON.stringify({from:receipt.from,to:[receipt.to],subject:receipt.subject,text:receipt.text}),signal:AbortSignal.timeout(15000)});const data:any=await response.json();accepted=response.ok&&typeof data.id==='string';providerId=accepted?data.id:undefined;error=accepted?undefined:'Envoi refusé par le service e-mail. / Email provider rejected delivery.';}catch{error='Confirmation d’envoi indisponible : nouvelle tentative protégée. / Delivery confirmation unavailable: protected retry.';}
 await mutatePaymentState(s=>{const r=s.payments?.find(p=>p.id===id)?.receipt;if(r&&r.status!=='accepted'){r.status=accepted?'accepted':'failed';r.providerId=providerId;r.error=error;r.leaseUntil=undefined;}return s;});
}
export async function drainReceipts(limit=5){const data=await readState();const pending=(data?.state.payments||[]).filter(p=>!p.test&&p.receipt&&!['accepted','review'].includes(p.receipt.status)).slice(0,limit);for(const p of pending)await deliverReceipt(p.id);return pending.length;}
